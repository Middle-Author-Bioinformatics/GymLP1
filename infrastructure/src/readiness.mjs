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

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Readiness score, 0–100.
 *
 * MIRRORED FROM src/lib/training.ts → scoreReadiness(). Change both together;
 * a drift here silently prescribes different loads than the UI previewed.
 *
 * Weights: sleep duration 30%, sleep quality 20%, energy 20%, soreness 20%,
 * stress 10%. loadFactor bands: <35 → 0.90, <50 → 0.94, <65 → 0.97, ≥85 → 1.03.
 */
export function scoreReadiness(input) {
  const sleepDuration = clamp((input.sleepHours - 4) / 4, 0, 1); // 4h → 0, 8h+ → 1
  const quality = (input.sleepQuality - 1) / 4;
  const energy = (input.energy - 1) / 4;
  const soreness = 1 - (input.soreness - 1) / 4; // high soreness lowers readiness
  const stress = 1 - (input.stress - 1) / 4;

  const score = Math.round(
    (sleepDuration * 0.3 + quality * 0.2 + energy * 0.2 + soreness * 0.2 + stress * 0.1) * 100,
  );

  let loadFactor = 1;
  let note = 'Full prescribed loads today.';
  if (score < 35) {
    loadFactor = 0.9;
    note = 'Top sets cut 10% and the last accessory dropped. Showing up is the win today.';
  } else if (score < 50) {
    loadFactor = 0.94;
    note = 'Top sets cut 6%. Stop one rep shy of your target RPE.';
  } else if (score < 65) {
    loadFactor = 0.97;
    note = 'Slight cut to the top sets. Everything else stands.';
  } else if (score >= 85) {
    loadFactor = 1.03;
    note = 'Green light — loads nudged up 3%. Go get a rep PR if it is there.';
  }

  return { score, loadFactor, note };
}

/**
 * POST /readiness                        — score and store the morning check
 * GET  /clients/{clientId}/readiness?days=30
 *
 * Scoring runs server-side so the session the client sees and the session the
 * trainer reviews were prescribed by the same numbers.
 */
export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';

  try {
    if (method === 'GET') {
      const clientId = safeName(event.pathParameters?.clientId ?? '');
      if (!clientId) return respond(400, { message: 'clientId is required' });
      const days = intParam(event.queryStringParameters?.days, 30, 730);
      const items = await queryByPrefix(`CLIENT#${clientId}`, 'READINESS#', {
        from: daysAgo(days),
        ascending: false,
      });
      return respond(200, items.map(strip));
    }

    const body = parseBody(event);
    const clientId = safeName(body.clientId ?? '');
    if (!clientId) return respond(400, { message: 'clientId is required' });

    const fields = ['sleepHours', 'sleepQuality', 'soreness', 'energy', 'stress'];
    const missing = fields.filter((f) => !Number.isFinite(Number(body[f])));
    if (missing.length) return respond(400, { message: `Missing or non-numeric: ${missing.join(', ')}` });

    // Clamp the 1–5 scales before scoring: an out-of-range slider value would
    // otherwise push the score outside 0–100 and the loadFactor off its bands.
    const input = {
      sleepHours: clamp(Number(body.sleepHours), 0, 16),
      sleepQuality: clamp(Number(body.sleepQuality), 1, 5),
      soreness: clamp(Number(body.soreness), 1, 5),
      energy: clamp(Number(body.energy), 1, 5),
      stress: clamp(Number(body.stress), 1, 5),
    };

    const date = isDate(body.date) ? body.date : today();
    const readiness = {
      ...keys.readiness(clientId, date),
      entity: 'readiness',
      clientId,
      date,
      ...input,
      ...scoreReadiness(input),
      recordedAt: new Date().toISOString(),
    };

    // One check per day by design: a second submission replaces the first
    // rather than giving the client two contradictory load factors.
    await putItem(readiness);
    return respond(200, strip(readiness));
  } catch (err) {
    console.error('readiness handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};
