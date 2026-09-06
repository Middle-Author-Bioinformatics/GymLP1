import {
  getItem,
  keys,
  newId,
  parseBody,
  putItem,
  queryRoster,
  respond,
  safeName,
  strip,
  trainerIdFor,
} from './lib/ddb.mjs';

/**
 * GET  /clients             — roster, via GSI1 (no scan)
 * GET  /clients/{clientId}  — one profile
 * POST /clients             — create or overwrite a profile
 */
export const handler = async (event) => {
  const method = event.requestContext?.http?.method ?? 'GET';
  const clientId = event.pathParameters?.clientId;

  try {
    if (method === 'GET' && clientId) {
      const item = await getItem(keys.client(safeName(clientId)));
      if (!item) return respond(404, { message: 'Client not found' });
      return respond(200, strip(item));
    }

    if (method === 'GET') {
      const items = await queryRoster(trainerIdFor(event));
      return respond(
        200,
        items.map(strip).sort((a, b) => String(a.name).localeCompare(String(b.name))),
      );
    }

    const body = parseBody(event);
    if (!body.name || !body.email) return respond(400, { message: 'name and email are required' });

    const id = safeName(body.id || newId('clt'));
    const trainerId = trainerIdFor(event);
    const now = new Date().toISOString();
    const existing = await getItem(keys.client(id));

    const profile = {
      entity: 'client',
      ...body,
      // Key attributes are spread last so a hostile body cannot relocate the
      // item into another client's partition.
      ...keys.client(id),
      // GSI1 keys live on profile items only — that is what keeps the roster
      // index small enough to query instead of scan.
      GSI1PK: `TRAINER#${trainerId}`,
      GSI1SK: `CLIENT#${id}`,
      id,
      avatarInitials: body.avatarInitials || initialsFor(body.name),
      createdAt: existing?.createdAt ?? body.createdAt ?? now,
      updatedAt: now,
    };

    await putItem(profile);
    return respond(201, strip(profile));
  } catch (err) {
    console.error('clients handler failed', err);
    return respond(500, { message: 'Storage error' });
  }
};

function initialsFor(name) {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}
