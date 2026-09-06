import {
  daysAgo,
  intParam,
  isDate,
  keys,
  parseBody,
  putItem,
  queryByPrefix,
  respond,
  safeName,
  strip,
  today,
} from './lib/ddb.mjs';

/**
 * POST /checkins                        — weight, waist, notes, photo keys
 * GET  /clients/{clientId}/checkins?days=180
 */
export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';

  try {
    if (method === 'GET') {
      const clientId = safeName(event.pathParameters?.clientId ?? '');
      if (!clientId) return respond(400, { message: 'clientId is required' });
      const days = intParam(event.queryStringParameters?.days, 180, 3650);
      const items = await queryByPrefix(`CLIENT#${clientId}`, 'CHECKIN#', {
        from: daysAgo(days),
        ascending: false,
      });
      return respond(200, items.map(publicView));
    }

    const body = parseBody(event);
    const clientId = safeName(body.clientId ?? '');
    if (!clientId) return respond(400, { message: 'clientId is required' });
    if (!Number.isFinite(Number(body.weightLb))) {
      return respond(400, { message: 'weightLb must be a number' });
    }

    const date = isDate(body.date) ? body.date : today();
    const photoKeys = Array.isArray(body.photoKeys) ? body.photoKeys.slice(0, 12) : [];

    const checkin = {
      ...keys.checkin(clientId, date),
      entity: 'checkin',
      clientId,
      date,
      weightLb: Number(body.weightLb),
      waistIn: Number.isFinite(Number(body.waistIn)) ? Number(body.waistIn) : undefined,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 2000) : undefined,
      photoKeys,
      // The UI only ever renders a count, and the keys are the private half of
      // this record — sending the count keeps object paths off the wire.
      photoCount: photoKeys.length,
      recordedAt: new Date().toISOString(),
    };

    // Same-day re-weigh overwrites: one check-in per date keeps the weight
    // trend line honest.
    await putItem(checkin);
    return respond(201, publicView(checkin));
  } catch (err) {
    console.error('checkins handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};

/** Photo object keys stay server-side; the client gets the count it renders. */
function publicView(item) {
  const { photoKeys, ...rest } = strip(item);
  return { ...rest, photoCount: photoKeys?.length ?? 0 };
}
