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
 * Range checks for the quarterly measurement day. These are sanity bounds,
 * not clinical limits — wide enough for any real adult client, tight enough
 * to catch a fat-fingered unit (kg into a lb field, cm into an in field).
 */
const RANGES = {
  weightLb: [50, 600],
  neckIn: [8, 30],
  waistIn: [15, 80],
  hipIn: [20, 80],
  balanceLSec: [0, 300],
  balanceRSec: [0, 300],
  restingHr: [30, 220],
};

const REQUIRED_FIELDS = ['weightLb', 'neckIn', 'waistIn', 'balanceLSec', 'balanceRSec', 'restingHr'];

/**
 * POST /measurements                     — quarterly body-fat/balance/HR check
 * GET  /clients/{clientId}/measurements?days=3650
 */
export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';

  try {
    if (method === 'GET') {
      const clientId = safeName(event.pathParameters?.clientId ?? '');
      if (!clientId) return respond(400, { message: 'clientId is required' });
      const days = intParam(event.queryStringParameters?.days, 3650, 3650);
      const items = await queryByPrefix(`CLIENT#${clientId}`, 'MEASUREMENT#', {
        from: daysAgo(days),
        ascending: true,
      });
      return respond(200, items.map(strip));
    }

    const body = parseBody(event);
    const clientId = safeName(body.clientId ?? '');
    if (!clientId) return respond(400, { message: 'clientId is required' });

    const missing = REQUIRED_FIELDS.filter((f) => !Number.isFinite(Number(body[f])));
    if (missing.length) return respond(400, { message: `Missing or non-numeric: ${missing.join(', ')}` });

    const invalid = [];
    const numeric = {};
    for (const field of REQUIRED_FIELDS) {
      const [lo, hi] = RANGES[field];
      const value = Number(body[field]);
      if (value < lo || value > hi) invalid.push(`${field} must be between ${lo} and ${hi}`);
      numeric[field] = value;
    }

    // hipIn is optional (male Navy equation skips it) but must still be sane
    // when the client does send it.
    let hipIn;
    if (body.hipIn !== undefined && body.hipIn !== null && body.hipIn !== '') {
      const value = Number(body.hipIn);
      if (!Number.isFinite(value)) return respond(400, { message: 'hipIn must be a number' });
      const [lo, hi] = RANGES.hipIn;
      if (value < lo || value > hi) invalid.push(`hipIn must be between ${lo} and ${hi}`);
      hipIn = value;
    }

    if (invalid.length) return respond(400, { message: invalid.join('; ') });

    const date = isDate(body.date) ? body.date : today();
    const measurement = {
      ...keys.measurement(clientId, date),
      entity: 'measurement',
      clientId,
      date,
      ...numeric,
      hipIn,
      recordedAt: new Date().toISOString(),
    };

    // One measurement per date, same as check-ins: a re-take on the same
    // measurement day overwrites rather than creating a second row that would
    // make the quarterly trend line ambiguous.
    await putItem(measurement);
    return respond(201, strip(measurement));
  } catch (err) {
    console.error('measurements handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};
