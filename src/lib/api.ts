/**
 * API layer — mock-first.
 *
 * With VITE_API_BASE_URL unset the whole app resolves locally: readiness is
 * scored in the browser, sessions live in React state, photos use object URLs.
 * Set it to the HttpApi output from infrastructure/template.yaml and the same
 * calls go to Lambda + DynamoDB + S3. Live failures fall back to the local
 * result and flip `degraded`, so a cold start never breaks a live demo.
 *
 * See API-CONTRACT.md for the wire format.
 */
import { scoreReadiness, type ReadinessInput } from './training';
import type { ChatMessage, CheckIn, Client, FormVideo, Measurement, Readiness, Session, VideoRating } from './types';

const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, '');
export const IS_LIVE = BASE.length > 0;
export const apiState = { degraded: false };

async function req<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json() as Promise<T>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const api = {
  async submitReadiness(clientId: string, date: string, input: ReadinessInput): Promise<Readiness> {
    if (IS_LIVE) {
      try {
        return await req<Readiness>('/readiness', 'POST', { clientId, date, ...input });
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(480);
    const { score, loadFactor } = scoreReadiness(input);
    return { date, ...input, score, loadFactor };
  },

  async saveSession(session: Session): Promise<Session> {
    if (IS_LIVE) {
      try {
        return await req<Session>('/sessions', 'POST', session);
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(420);
    return session;
  },

  async saveCheckIn(clientId: string, checkIn: CheckIn): Promise<CheckIn> {
    if (IS_LIVE) {
      try {
        return await req<CheckIn>('/checkins', 'POST', { clientId, ...checkIn });
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(400);
    return checkIn;
  },

  async saveMeasurement(clientId: string, measurement: Measurement): Promise<Measurement> {
    if (IS_LIVE) {
      try {
        return await req<Measurement>('/measurements', 'POST', { clientId, ...measurement });
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(420);
    return measurement;
  },

  async createClient(client: Client): Promise<Client> {
    if (IS_LIVE) {
      try {
        return await req<Client>('/clients', 'POST', client);
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(650);
    return client;
  },

  async sendMessage(clientId: string, subject: string, body: string): Promise<{ id: string }> {
    if (IS_LIVE) {
      try {
        return await req<{ id: string }>('/messages', 'POST', { clientId, subject, body, channel: 'email' });
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(500);
    return { id: `msg_${Date.now().toString(36)}` };
  },

  /** Mirrored to the coach by design — there is no private client/AI channel. */
  async postChat(message: ChatMessage): Promise<ChatMessage> {
    if (IS_LIVE) {
      try {
        return await req<ChatMessage>('/chat', 'POST', message);
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(120);
    return message;
  },

  async flagChat(clientId: string, messageId: string): Promise<void> {
    if (IS_LIVE) {
      try {
        await req(`/chat/${messageId}/flag`, 'POST', { clientId });
        return;
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(120);
  },

  async joinChat(clientId: string, coachName: string): Promise<void> {
    if (IS_LIVE) {
      try {
        await req(`/chat/${clientId}/join`, 'POST', { coachName });
        return;
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(150);
  },

  /**
   * Live: presigned PUT straight to S3 so a 150 MB phone clip never touches
   * Lambda. Demo: an object URL so playback still works with no bucket.
   */
  async uploadVideo(file: File, video: FormVideo): Promise<FormVideo> {
    if (IS_LIVE) {
      try {
        const { uploadUrl, key, videoId } = await req<{ uploadUrl: string; key: string; videoId: string }>(
          '/videos/presign',
          'POST',
          {
            clientId: video.clientId,
            exerciseId: video.exerciseId,
            filename: file.name,
            contentType: file.type,
            sizeBytes: file.size,
          },
        );
        await fetch(uploadUrl, { method: 'PUT', headers: { 'content-type': file.type }, body: file });
        const saved = { ...video, id: videoId, url: key };
        await req('/videos', 'POST', {
          videoId,
          clientId: video.clientId,
          exerciseId: video.exerciseId,
          key,
          setContext: video.setContext,
          sizeBytes: file.size,
        });
        return saved;
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(900);
    return video;
  },

  async reviewVideo(
    video: FormVideo,
    review: { coachNote: string; cues: string[]; rating: VideoRating },
  ): Promise<void> {
    if (IS_LIVE) {
      try {
        await req(`/videos/${video.id}/review`, 'POST', { clientId: video.clientId, ...review });
        return;
      } catch {
        apiState.degraded = true;
      }
    }
    await wait(350);
  },
};
