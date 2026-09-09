import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';

export const TABLE = process.env.TABLE_NAME;
export const TRAINER_ID = process.env.TRAINER_ID || 'demo-trainer';

// removeUndefinedValues: the client sends optional fields as undefined rather
// than omitting them, and the raw marshaller throws on those.
export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

const ORIGIN = process.env.ALLOWED_ORIGIN || '*';

export function respond(statusCode, body) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': ORIGIN,
      'access-control-allow-headers': 'content-type,authorization',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

export function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------ *
 * Keys — the only place that knows the single-table layout
 * ------------------------------------------------------------------ */

export const keys = {
  client: (clientId) => ({ PK: `CLIENT#${clientId}`, SK: 'PROFILE' }),
  session: (clientId, date, sessionId) => ({
    PK: `CLIENT#${clientId}`,
    SK: `SESSION#${date}#${sessionId}`,
  }),
  readiness: (clientId, date) => ({ PK: `CLIENT#${clientId}`, SK: `READINESS#${date}` }),
  checkin: (clientId, date) => ({ PK: `CLIENT#${clientId}`, SK: `CHECKIN#${date}` }),
  measurement: (clientId, date) => ({ PK: `CLIENT#${clientId}`, SK: `MEASUREMENT#${date}` }),
  message: (clientId, iso) => ({ PK: `CLIENT#${clientId}`, SK: `MESSAGE#${iso}` }),
  chat: (clientId, iso, msgId) => ({
    PK: `CLIENT#${clientId}`,
    SK: `CHAT#${iso}#${msgId}`,
  }),
  video: (clientId, iso, videoId) => ({
    PK: `CLIENT#${clientId}`,
    SK: `VIDEO#${iso}#${videoId}`,
  }),
};

/**
 * GSI1 attributes for the coach's cross-client form-check review queue.
 * Videos are the only non-profile item that writes to GSI1, so the index stays
 * roster + open reviews and nothing else.
 */
export function reviewIndex(status, iso, videoId) {
  return { GSI1PK: `REVIEW#${status}`, GSI1SK: `${iso}#${videoId}` };
}

/** Storage keys are an implementation detail; the client model never sees them. */
export function strip(item) {
  if (!item) return item;
  const { PK, SK, GSI1PK, GSI1SK, ...rest } = item;
  return rest;
}

/* ------------------------------------------------------------------ *
 * Access helpers
 * ------------------------------------------------------------------ */

export async function getItem(key) {
  const res = await ddb.send(new GetCommand({ TableName: TABLE, Key: key }));
  return res.Item ?? null;
}

export async function putItem(item) {
  await ddb.send(new PutCommand({ TableName: TABLE, Item: item }));
  return item;
}

export async function deleteItem(key) {
  await ddb.send(new DeleteCommand({ TableName: TABLE, Key: key }));
}

/**
 * One client's items of one kind, in SK order.
 *
 * `from`/`to` are compared against the SK, which embeds the ISO date — that is
 * the whole reason the dates are zero-padded strings and not numbers.
 */
export async function queryByPrefix(pk, prefix, { from, to, limit = 500, ascending = true } = {}) {
  const params = {
    TableName: TABLE,
    Limit: limit,
    ScanIndexForward: ascending,
    KeyConditionExpression: '#pk = :pk AND begins_with(#sk, :prefix)',
    ExpressionAttributeNames: { '#pk': 'PK', '#sk': 'SK' },
    ExpressionAttributeValues: { ':pk': pk, ':prefix': prefix },
  };

  if (from || to) {
    // `\uffff` is the highest code point, so it makes an inclusive upper bound
    // over any suffix the SK carries after the date.
    params.KeyConditionExpression = '#pk = :pk AND #sk BETWEEN :lo AND :hi';
    params.ExpressionAttributeValues = {
      ':pk': pk,
      ':lo': `${prefix}${from ?? ''}`,
      ':hi': `${prefix}${to ?? ''}\uffff`,
    };
  }

  const res = await ddb.send(new QueryCommand(params));
  return res.Items ?? [];
}

/** Roster list. GSI1 carries profile items only, so this never touches history. */
export async function queryRoster(trainerId = TRAINER_ID, limit = 500) {
  const res = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: 'GSI1',
      Limit: limit,
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `TRAINER#${trainerId}` },
    }),
  );
  return res.Items ?? [];
}

/**
 * One GSI1 partition in GSI1SK order — the review queue across every client.
 *
 * The queue is a scan-shaped need ("everything pending, newest first") that GSI1
 * turns back into a single query: the status lives in the partition key, so a
 * reviewed video leaves the `REVIEW#pending` partition the moment its GSI1PK is
 * rewritten and the queue never grows with history.
 */
export async function queryIndex(gsi1pk, { limit = 100, ascending = false } = {}) {
  const res = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: 'GSI1',
      Limit: limit,
      ScanIndexForward: ascending,
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': gsi1pk },
    }),
  );
  return res.Items ?? [];
}

/* ------------------------------------------------------------------ *
 * Request helpers
 * ------------------------------------------------------------------ */

/**
 * JWT claims when the Cognito authorizer is enforced, `{}` when it is not.
 * Every caller must tolerate the empty case — the demo sends no token.
 */
export function claims(event) {
  return event.requestContext?.authorizer?.jwt?.claims ?? {};
}

/** Roster owner: the signed-in trainer if there is one, else the stack default. */
export function trainerIdFor(event) {
  return claims(event).sub ?? TRAINER_ID;
}

/** Ids are user-influenced and end up in keys; keep them boring. */
export function safeName(name = 'item') {
  return String(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'item';
}

export function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

/** `days` ago as YYYY-MM-DD, used to bound history queries. */
export function daysAgo(days) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** Query-string number with a sane fallback; callers pass user input straight in. */
export function intParam(value, fallback, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, max);
}

export function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
