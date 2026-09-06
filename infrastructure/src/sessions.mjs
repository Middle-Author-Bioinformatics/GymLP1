import {
  deleteItem,
  isDate,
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
 * GET  /clients/{clientId}/sessions?from=&to= — newest first
 * POST /sessions                              — create
 * POST /sessions/{sessionId}/update           — patch
 */
export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';
  const path = event.rawPath ?? '';

  try {
    if (method === 'GET') {
      const clientId = safeName(event.pathParameters?.clientId ?? '');
      if (!clientId) return respond(400, { message: 'clientId is required' });
      const { from, to } = event.queryStringParameters ?? {};
      if ((from && !isDate(from)) || (to && !isDate(to))) {
        return respond(400, { message: 'from and to must be YYYY-MM-DD' });
      }
      const items = await queryByPrefix(`CLIENT#${clientId}`, 'SESSION#', {
        from,
        to,
        ascending: false, // the app always opens on the most recent work
      });
      return respond(200, items.map(strip));
    }

    const body = parseBody(event);

    if (path.endsWith('/update')) return update(event, body);

    const clientId = safeName(body.clientId ?? '');
    if (!clientId || !isDate(body.date)) {
      return respond(400, { message: 'clientId and a YYYY-MM-DD date are required' });
    }
    const id = safeName(body.id || newId('ses'));
    const session = {
      entity: 'session',
      ...body,
      // Keys last: a body carrying its own PK/SK must not be able to write
      // into someone else's partition.
      ...keys.session(clientId, body.date, id),
      id,
      clientId,
      status: body.status ?? 'upcoming',
      loadFactor: typeof body.loadFactor === 'number' ? body.loadFactor : 1,
      exercises: body.exercises ?? [],
      updatedAt: new Date().toISOString(),
    };
    await putItem(session);
    return respond(201, strip(session));
  } catch (err) {
    console.error('sessions handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};

/**
 * The session SK embeds the date, so a patch has to find the row before it can
 * write it. The contract's path carries only the session id, so `clientId` has
 * to come from the body (or `?clientId=`) — a table-wide scan for one id is not
 * a trade worth making.
 */
async function update(event, body) {
  const sessionId = safeName(event.pathParameters?.sessionId ?? '');
  const clientId = safeName(body.clientId ?? event.queryStringParameters?.clientId ?? '');
  if (!sessionId) return respond(400, { message: 'Missing session id' });
  if (!clientId) return respond(400, { message: 'clientId is required to locate the session' });

  const items = await queryByPrefix(`CLIENT#${clientId}`, 'SESSION#');
  const existing = items.find((item) => item.SK.endsWith(`#${sessionId}`));
  if (!existing) return respond(404, { message: 'Session not found' });

  const date = isDate(body.date) ? body.date : existing.date;
  const updated = {
    ...existing,
    ...body,
    ...keys.session(clientId, date, sessionId),
    id: sessionId,
    clientId,
    date,
    updatedAt: new Date().toISOString(),
  };

  await putItem(updated);
  // A rescheduled session changes its SK, so the old row has to go or the
  // client's history shows the same workout twice.
  if (existing.SK !== updated.SK) await deleteItem({ PK: existing.PK, SK: existing.SK });

  return respond(200, strip(updated));
}
