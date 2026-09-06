import { randomUUID } from 'node:crypto';
import {
  intParam,
  keys,
  newId,
  parseBody,
  putItem,
  queryByPrefix,
  queryIndex,
  respond,
  reviewIndex,
  safeName,
  strip,
  today,
} from './lib/ddb.mjs';
import { presignGet, presignPut } from './lib/s3.mjs';

/**
 * Form-check video: the client films a set, it goes browser-to-S3, the coach
 * watches it and leaves a rating plus cues.
 *
 * POST /videos/presign            — short-lived PUT URL
 * POST /videos                    — record the submission, status 'pending'
 * GET  /videos                    — ?status=pending&limit=100, review queue via GSI1
 * GET  /clients/{clientId}/videos — one client's submissions, newest first
 * POST /videos/{videoId}/review   — coach's verdict; status flips to 'reviewed'
 * POST /videos/{videoId}/playback — presigned GET, 15 minutes
 *
 * WHY THE REVIEW IS STRUCTURED: a reviewed video is a labelled example —
 * (clip, exercise, load/reps context) → (rating, cues). That is the training set
 * for a form-critique model later on, which is why the rating is a closed
 * vocabulary and the cues are a list of short strings rather than one free-text
 * blob. Nothing here trains anything today; it just stops the labels from being
 * unusable when something does.
 */

const ALLOWED = ['video/mp4', 'video/quicktime', 'video/webm'];
const MAX_BYTES = 200 * 1024 * 1024; // 200 MB — a minute or two of phone video
const RATINGS = ['good', 'fix', 'stop'];
const STATUSES = ['pending', 'reviewed'];

export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';
  const path = event.rawPath ?? '';

  try {
    if (method === 'GET') {
      return event.pathParameters?.clientId ? clientVideos(event) : reviewQueue(event);
    }
    if (path.endsWith('/presign')) return presign(event);
    if (path.endsWith('/review')) return review(event);
    if (path.endsWith('/playback')) return playback(event);
    return record(event);
  } catch (err) {
    console.error('videos handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};

/**
 * POST /videos/presign
 *
 * Video is the one payload in this app that could never go through Lambda: the
 * 6 MB request limit is smaller than a single set filmed on a phone. The size is
 * checked here so a doomed 400 MB upload fails in a round trip instead of after
 * four minutes on hotel wifi — but it is a declared size, not a measured one
 * (see the limits note in the README).
 */
async function presign(event) {
  const {
    clientId: rawClientId,
    exerciseId: rawExerciseId,
    filename = 'set.mp4',
    contentType = 'video/mp4',
    sizeBytes,
  } = parseBody(event);

  const clientId = safeName(rawClientId ?? '');
  const exerciseId = safeName(rawExerciseId ?? '');

  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (!exerciseId) return respond(400, { message: 'exerciseId is required' });
  if (!ALLOWED.includes(contentType)) {
    return respond(415, { message: `Unsupported type ${contentType}` });
  }
  const declared = Number(sizeBytes);
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    return respond(413, { message: 'Video must be 200 MB or smaller' });
  }

  const videoId = newId('vid');
  // videos/<clientId>/<date>/<videoId>-<uuid>-<filename> — the videoId ties the
  // object to its DynamoDB row, the uuid keeps two takes of the same file name
  // on the same day apart.
  const key = `videos/${clientId}/${today()}/${videoId}-${randomUUID()}-${safeName(filename)}`;

  try {
    return respond(200, { videoId, key, uploadUrl: await presignPut(key, contentType) });
  } catch (err) {
    console.error('video presign failed', err);
    return respond(500, { message: 'Could not create upload URL' });
  }
}

/**
 * POST /videos — called after the PUT succeeds.
 *
 * Two steps on purpose: presigning cannot know whether the upload finished, so
 * the row only appears once the browser says the bytes landed. An abandoned
 * upload leaves an orphan object that the lifecycle rule expires, not a video in
 * the coach's queue that will not play.
 */
async function record(event) {
  const body = parseBody(event);
  const clientId = safeName(body.clientId ?? '');
  const videoId = safeName(body.videoId || newId('vid'));
  const exerciseId = safeName(body.exerciseId ?? '');

  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (!exerciseId) return respond(400, { message: 'exerciseId is required' });
  if (typeof body.key !== 'string' || !body.key.startsWith(`videos/${clientId}/`)) {
    // The key comes back from the client, so it gets checked against the
    // partition it claims rather than trusted.
    return respond(400, { message: 'key must be the presigned key for this client' });
  }

  const submittedAt = new Date().toISOString();
  const video = {
    ...keys.video(clientId, submittedAt, videoId),
    ...reviewIndex('pending', submittedAt, videoId),
    entity: 'video',
    id: videoId,
    clientId,
    exerciseId,
    key: body.key,
    // Reps, load, and set number as the client saw them: the label is worthless
    // without knowing what the lift was supposed to be.
    setContext: typeof body.setContext === 'object' && body.setContext ? body.setContext : undefined,
    sizeBytes: Number.isFinite(Number(body.sizeBytes)) ? Number(body.sizeBytes) : undefined,
    status: 'pending',
    submittedAt,
  };

  await putItem(video);
  return respond(201, publicView(video));
}

/**
 * GET /videos?status=pending — the coach's cross-client queue.
 *
 * One GSI1 query, never a scan: `GSI1PK = REVIEW#<status>` is the whole queue and
 * `GSI1SK = <iso>#<videoId>` sorts it, so reading it descending gives newest
 * first with no filter expression.
 */
async function reviewQueue(event) {
  const requested = event.queryStringParameters?.status ?? 'pending';
  if (!STATUSES.includes(requested)) {
    return respond(400, { message: `status must be one of ${STATUSES.join(', ')}` });
  }
  const limit = intParam(event.queryStringParameters?.limit, 100, 200);
  const items = await queryIndex(`REVIEW#${requested}`, { limit, ascending: false });
  return respond(200, items.map(publicView));
}

/** GET /clients/{clientId}/videos — one client's own submissions. */
async function clientVideos(event) {
  const clientId = safeName(event.pathParameters?.clientId ?? '');
  if (!clientId) return respond(400, { message: 'clientId is required' });

  const limit = intParam(event.queryStringParameters?.limit, 100, 500);
  const items = await queryByPrefix(`CLIENT#${clientId}`, 'VIDEO#', { limit, ascending: false });
  return respond(200, items.map(publicView));
}

/**
 * POST /videos/{videoId}/review
 *
 * Flipping GSI1PK to `REVIEW#reviewed` is what removes the video from the
 * pending queue — the item is rewritten in place, so the client's own history
 * still shows it under the same SK with the review attached.
 */
async function review(event) {
  const videoId = safeName(event.pathParameters?.videoId ?? '');
  const body = parseBody(event);
  const clientId = safeName(body.clientId ?? event.queryStringParameters?.clientId ?? '');

  if (!videoId) return respond(400, { message: 'Missing video id' });
  if (!clientId) return respond(400, { message: 'clientId is required to locate the video' });
  if (typeof body.coachNote !== 'string' || !body.coachNote.trim()) {
    return respond(400, { message: 'coachNote is required' });
  }
  if (!RATINGS.includes(body.rating)) {
    return respond(400, { message: `rating must be one of ${RATINGS.join(', ')}` });
  }

  const existing = await locate(clientId, videoId, body.sk);
  if (!existing) return respond(404, { message: 'Video not found' });

  const reviewedAt = new Date().toISOString();
  const updated = {
    ...existing,
    ...reviewIndex('reviewed', existing.submittedAt ?? reviewedAt, videoId),
    status: 'reviewed',
    review: {
      coachNote: body.coachNote.slice(0, 4000),
      // Short imperative cues ("brace before the descent") — the label side of
      // the future training pair, one per line in the client's UI.
      cues: Array.isArray(body.cues)
        ? body.cues.slice(0, 10).map((cue) => String(cue).slice(0, 200))
        : [],
      rating: body.rating,
      reviewedAt,
    },
    reviewedAt,
  };

  await putItem(updated);
  return respond(200, publicView(updated));
}

/**
 * POST /videos/{videoId}/playback
 *
 * The bucket is private and stays private: playback is a 15-minute presigned GET
 * minted per request. The key is checked against the client partition it claims
 * so one client's id cannot be used to sign a URL for another's object.
 */
async function playback(event) {
  const videoId = safeName(event.pathParameters?.videoId ?? '');
  const body = parseBody(event);
  const clientId = safeName(body.clientId ?? '');

  if (!videoId) return respond(400, { message: 'Missing video id' });
  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (typeof body.key !== 'string' || !body.key.startsWith(`videos/${clientId}/`)) {
    return respond(400, { message: 'key must belong to this client' });
  }
  if (!body.key.includes(`/${videoId}-`)) {
    return respond(400, { message: 'key does not match that video id' });
  }

  try {
    return respond(200, { url: await presignGet(body.key) });
  } catch (err) {
    console.error('playback presign failed', err);
    return respond(500, { message: 'Could not create playback URL' });
  }
}

/* ------------------------------------------------------------------ *
 * Internals
 * ------------------------------------------------------------------ */

/**
 * The VIDEO# SK embeds the submission timestamp, so a review has to find the row
 * first. `sk` in the body is the direct path; without it this is one bounded
 * query of that client's partition (newest 500), which is the same trade
 * `sessions.mjs` makes for its patch route.
 */
async function locate(clientId, videoId, sk) {
  if (typeof sk === 'string' && sk.startsWith('VIDEO#')) {
    const items = await queryByPrefix(`CLIENT#${clientId}`, sk, { limit: 1 });
    return items[0] ?? null;
  }
  const items = await queryByPrefix(`CLIENT#${clientId}`, 'VIDEO#', {
    limit: 500,
    ascending: false,
  });
  return items.find((item) => item.SK.endsWith(`#${videoId}`)) ?? null;
}

/**
 * The object key goes out with the video because playback needs it back, and
 * possessing it grants nothing on its own — the bucket blocks all public access,
 * so a key without a signature is unreadable. The SK rides along so the review
 * route can skip its lookup.
 */
function publicView(item) {
  return { ...strip(item), sk: item.SK };
}
