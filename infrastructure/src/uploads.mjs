import { randomUUID } from 'node:crypto';
import { isDate, parseBody, respond, safeName, today } from './lib/ddb.mjs';
import { presignPut } from './lib/s3.mjs';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/**
 * POST /uploads/presign — short-lived PUT URL so a progress photo goes
 * browser-to-S3. Nothing image-shaped passes through Lambda, so a 12 MP phone
 * photo costs no compute and cannot hit the 6 MB payload limit.
 */
export const handler = async (event) => {
  const { clientId, filename = 'photo.jpg', contentType = 'image/jpeg', date } = parseBody(event);

  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (!ALLOWED.includes(contentType)) {
    return respond(415, { message: `Unsupported type ${contentType}` });
  }

  // photos/<clientId>/<date>/<uuid>-<filename> — the uuid keeps two uploads of
  // "IMG_0001.jpg" on the same day from overwriting each other.
  const key = `photos/${safeName(clientId)}/${isDate(date) ? date : today()}/${randomUUID()}-${safeName(filename)}`;

  try {
    return respond(200, { key, uploadUrl: await presignPut(key, contentType) });
  } catch (err) {
    console.error('presign failed', err);
    return respond(500, { message: 'Could not create upload URL' });
  }
};
