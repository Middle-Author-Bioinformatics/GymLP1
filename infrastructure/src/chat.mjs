import {
  intParam,
  keys,
  newId,
  parseBody,
  putItem,
  queryByPrefix,
  respond,
  safeName,
  strip,
} from './lib/ddb.mjs';

/**
 * POST /chat                       — append one message from client | ai | coach | system
 * GET  /clients/{clientId}/chat    — ?limit=200, oldest first
 * POST /chat/{messageId}/flag      — coach marks an AI answer inaccurate
 * POST /chat/{clientId}/join       — coach steps into the thread
 *
 * The AI is not a private channel. Every turn — the client's question and the
 * model's answer — is persisted under the client's partition, which is what lets
 * the coach read the whole thread, flag a wrong answer, and take over. An AI
 * coach that nobody can audit is a liability; this table is the audit trail.
 *
 * Generation happens client-side (or in whatever service calls this route); this
 * function only stores what it is told. It never calls a model, so a bad answer
 * is recorded verbatim rather than paraphrased.
 */

const AUTHORS = ['client', 'ai', 'coach', 'system'];

export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';
  const path = event.rawPath ?? '';

  try {
    if (method === 'GET') return history(event);
    if (path.endsWith('/flag')) return flag(event);
    if (path.endsWith('/join')) return join(event);
    return append(event);
  } catch (err) {
    console.error('chat handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};

/** GET /clients/{clientId}/chat — oldest first, because that is reading order. */
async function history(event) {
  const clientId = safeName(event.pathParameters?.clientId ?? '');
  if (!clientId) return respond(400, { message: 'clientId is required' });

  const limit = intParam(event.queryStringParameters?.limit, 200, 500);
  const items = await queryByPrefix(`CLIENT#${clientId}`, 'CHAT#', { limit, ascending: true });
  return respond(200, items.map(publicView));
}

/** POST /chat */
async function append(event) {
  const body = parseBody(event);
  const clientId = safeName(body.clientId ?? '');

  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (!AUTHORS.includes(body.author)) {
    return respond(400, { message: `author must be one of ${AUTHORS.join(', ')}` });
  }
  if (typeof body.text !== 'string' || !body.text.trim()) {
    return respond(400, { message: 'text is required' });
  }

  const stored = await write({
    clientId,
    author: body.author,
    text: body.text,
    // Citations the AI used, so the coach can check the answer against them
    // instead of guessing where it came from.
    sources: normaliseSources(body.sources),
  });

  return respond(201, publicView(stored));
}

/**
 * POST /chat/{messageId}/flag
 *
 * The SK embeds the timestamp, so flagging needs it. The client already holds
 * the message it is looking at, so it may pass `sk` in the body for a direct
 * write; when it does not, this falls back to a bounded query of the last 500
 * chat rows in that one partition and matches on the id suffix. Bounded, one
 * partition, never a table scan — but a message older than 500 turns cannot be
 * found without its `sk`.
 */
async function flag(event) {
  const messageId = safeName(event.pathParameters?.messageId ?? '');
  const body = parseBody(event);
  const clientId = safeName(body.clientId ?? event.queryStringParameters?.clientId ?? '');

  if (!messageId) return respond(400, { message: 'Missing message id' });
  if (!clientId) return respond(400, { message: 'clientId is required to locate the message' });

  const existing = await locate(clientId, messageId, body.sk);
  if (!existing) return respond(404, { message: 'Message not found' });
  if (existing.author !== 'ai') {
    return respond(409, { message: 'Only an AI message can be flagged as inaccurate' });
  }

  const updated = {
    ...existing,
    flagged: true,
    flagReason: typeof body.reason === 'string' ? body.reason.slice(0, 1000) : undefined,
    flaggedAt: new Date().toISOString(),
  };

  // Same PK/SK, so this is an overwrite of the one row: the flag lives on the
  // message it belongs to and the thread keeps its order.
  await putItem(updated);
  return respond(200, publicView(updated));
}

/**
 * POST /chat/{clientId}/join — the coach takes the conversation over.
 *
 * The join is recorded as a `system` message rather than a flag on the thread,
 * so the transcript itself shows when a human arrived. The client's UI can
 * render it inline with no extra field to poll.
 */
async function join(event) {
  const clientId = safeName(event.pathParameters?.clientId ?? '');
  const body = parseBody(event);
  const coachName = typeof body.coachName === 'string' ? body.coachName.trim() : '';

  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (!coachName) return respond(400, { message: 'coachName is required' });

  const stored = await write({
    clientId,
    author: 'system',
    text: `${coachName.slice(0, 80)} joined the conversation`,
    coachName: coachName.slice(0, 80),
    event: 'coach-joined',
  });

  return respond(200, { coachJoined: true, message: publicView(stored) });
}

/* ------------------------------------------------------------------ *
 * Internals
 * ------------------------------------------------------------------ */

/** One append path for every author, so the item shape cannot drift per route. */
async function write({ clientId, author, text, sources, coachName, event }) {
  const createdAt = new Date().toISOString();
  const id = newId('cmsg');

  const item = {
    ...keys.chat(clientId, createdAt, id),
    entity: 'chat',
    id,
    clientId,
    author,
    text: String(text).slice(0, 10_000),
    sources,
    coachName,
    event,
    flagged: false,
    createdAt,
  };

  await putItem(item);
  return item;
}

/** `sk` when the caller has it, otherwise a bounded query of this partition. */
async function locate(clientId, messageId, sk) {
  if (typeof sk === 'string' && sk.startsWith('CHAT#')) {
    const items = await queryByPrefix(`CLIENT#${clientId}`, sk, { limit: 1 });
    return items[0] ?? null;
  }
  const items = await queryByPrefix(`CLIENT#${clientId}`, 'CHAT#', { limit: 500, ascending: false });
  return items.find((item) => item.SK.endsWith(`#${messageId}`)) ?? null;
}

/** Sources are display-only; cap the list and keep the two fields the UI shows. */
function normaliseSources(sources) {
  if (!Array.isArray(sources)) return undefined;
  return sources.slice(0, 10).map((source) =>
    typeof source === 'string'
      ? { title: source.slice(0, 200) }
      : {
          title: String(source?.title ?? '').slice(0, 200),
          url: source?.url ? String(source.url).slice(0, 500) : undefined,
        },
  );
}

/**
 * The SK is the only way to flag an old message, so unlike every other entity
 * here the stored key goes out with the message. It leaks nothing the caller did
 * not already supply — the partition is the client id it just asked for.
 */
function publicView(item) {
  return { ...strip(item), sk: item.SK };
}
