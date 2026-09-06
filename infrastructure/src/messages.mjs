import { keys, newId, parseBody, putItem, respond, safeName } from './lib/ddb.mjs';

const CHANNELS = ['email', 'sms', 'in-app'];

/**
 * POST /messages — records a trainer-to-client message.
 *
 * Storage only. There is no SES or SMS provider wired up yet, so `sentAt` means
 * "accepted and logged", not "delivered" — see the hook below before promising
 * a client otherwise.
 */
export const handler = async (event) => {
  const body = parseBody(event);
  const clientId = safeName(body.clientId ?? '');

  if (!clientId) return respond(400, { message: 'clientId is required' });
  if (!body.subject || !body.body) return respond(400, { message: 'subject and body are required' });

  const channel = CHANNELS.includes(body.channel) ? body.channel : 'email';
  const sentAt = new Date().toISOString();
  const id = newId('msg');

  try {
    await putItem({
      ...keys.message(clientId, sentAt),
      entity: 'message',
      id,
      clientId,
      channel,
      subject: String(body.subject).slice(0, 200),
      body: String(body.body).slice(0, 10_000),
      reason: body.reason,
      status: 'sent',
      sentAt,
    });
    // Hook for Amazon SES (email) / SNS (sms): send here, and only mark the
    // item 'sent' once the provider accepts it.
    return respond(201, { id, sentAt });
  } catch (err) {
    console.error('messages handler failed', err);
    return respond(500, { message: 'Could not record that message' });
  }
};
