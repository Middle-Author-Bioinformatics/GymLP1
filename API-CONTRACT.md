# API contract

The React client calls these endpoints when `VITE_API_BASE_URL` is set. With it
unset the app resolves everything locally (demo mode), so this contract must be
matched exactly for the live path to work as a drop-in swap.

Base: the HTTP API stage URL, e.g. `https://abc.execute-api.us-east-2.amazonaws.com/prod`

All bodies are JSON. All responses set permissive CORS headers driven by an
`ALLOWED_ORIGIN` env var. Auth is a Cognito JWT in `Authorization: Bearer <token>`
on every route except `POST /readiness` health checks (see note below) — in the
demo build no token is sent, so the authorizer should be attachable but the
handlers must not assume claims are present.

| Method | Path                          | Body / query                                                                 | Returns                              |
| ------ | ----------------------------- | ---------------------------------------------------------------------------- | ------------------------------------ |
| GET    | `/clients`                    | —                                                                            | `Client[]`                           |
| GET    | `/clients/{clientId}`         | —                                                                            | `Client`                             |
| POST   | `/clients`                    | `Client` (id may be absent; generate `clt_*`)                                 | `Client` (201)                       |
| GET    | `/clients/{clientId}/sessions`| `?from=YYYY-MM-DD&to=YYYY-MM-DD`                                             | `Session[]` newest first             |
| POST   | `/sessions`                   | `Session`                                                                    | `Session` (201)                      |
| POST   | `/sessions/{sessionId}/update`| `Partial<Session>`                                                            | `Session`                            |
| POST   | `/readiness`                  | `{clientId, date, sleepHours, sleepQuality, soreness, energy, stress}`        | `Readiness` (score + loadFactor)     |
| GET    | `/clients/{clientId}/readiness`| `?days=30`                                                                   | `Readiness[]`                        |
| POST   | `/checkins`                   | `{clientId, date, weightLb, waistIn?, notes?, photoKeys?}`                    | `CheckIn` (201)                      |
| GET    | `/clients/{clientId}/checkins`| `?days=180`                                                                  | `CheckIn[]`                          |
| POST   | `/measurements`               | `{clientId, date, weightLb, neckIn, waistIn, hipIn?, balanceLSec, balanceRSec, restingHr}` | `Measurement` (201)     |
| GET    | `/clients/{clientId}/measurements`| `?days=3650`                                                              | `Measurement[]` oldest first         |
| POST   | `/uploads/presign`            | `{clientId, filename, contentType}`                                          | `{uploadUrl, key}`                   |
| POST   | `/messages`                   | `{clientId, subject, body, channel}`                                          | `{id, sentAt}` (201)                 |
| POST   | `/chat`                       | `{clientId, author, text, sources?}` — author is `client`, `ai`, `coach`, or `system`       | `ChatMessage` (201)                  |
| GET    | `/clients/{clientId}/chat`    | `?limit=200`                                                                  | `ChatMessage[]` oldest first         |
| POST   | `/chat/{messageId}/flag`      | `{clientId, reason?, sk?}`                                                    | `ChatMessage` (flagged)              |
| POST   | `/chat/{clientId}/join`       | `{coachName}`                                                                 | `{coachJoined, message}`             |
| POST   | `/videos/presign`             | `{clientId, exerciseId, filename, contentType, sizeBytes}`                    | `{uploadUrl, key, videoId}`          |
| POST   | `/videos`                     | `{videoId, clientId, exerciseId, key, setContext?, sizeBytes}`                | `FormCheckVideo` (201, `pending`)    |
| GET    | `/videos`                     | `?status=pending&limit=100`                                                   | `FormCheckVideo[]` newest first      |
| GET    | `/clients/{clientId}/videos`  | `?limit=100`                                                                  | `FormCheckVideo[]` newest first      |
| POST   | `/videos/{videoId}/review`    | `{clientId, coachNote, cues?, rating, sk?}` — rating is `good`, `fix`, or `stop`          | `FormCheckVideo` (`reviewed`)        |
| POST   | `/videos/{videoId}/playback`  | `{clientId, key}`                                                             | `{url}` presigned GET, 15 min        |

`POST /readiness` must compute `score` (0–100) and `loadFactor` (0.90–1.03)
server-side using the same formula as `src/lib/training.ts` → `scoreReadiness()`.
Read that file and mirror it exactly; note the formula in a comment in both
places so they stay in step.

`POST /measurements` validates every numeric field against a sane range and
rejects the request with 400 if any is out of bounds or non-numeric:
`weightLb` 50–600, `neckIn` 8–30, `waistIn` 15–80, `hipIn` 20–80 (only checked
when sent), `balanceLSec`/`balanceRSec` 0–300, `restingHr` 30–220. `hipIn` is
the only optional field, matching the `Measurement` type — the Navy body-fat
formula only needs it for the female equation. One measurement per
client-date: a same-day resubmission overwrites rather than creating a second
row, the same rule `POST /checkins` uses.

## Storage shape

Single DynamoDB table, on-demand billing, `PK` (string) + `SK` (string):

| Item          | PK              | SK                          |
| ------------- | --------------- | --------------------------- |
| Client profile| `CLIENT#<id>`   | `PROFILE`                   |
| Session       | `CLIENT#<id>`   | `SESSION#<date>#<sessionId>`|
| Readiness     | `CLIENT#<id>`   | `READINESS#<date>`          |
| Check-in      | `CLIENT#<id>`   | `CHECKIN#<date>`            |
| Measurement   | `CLIENT#<id>`   | `MEASUREMENT#<date>`        |
| Message       | `CLIENT#<id>`   | `MESSAGE#<iso>`             |
| Chat message  | `CLIENT#<id>`   | `CHAT#<iso>#<msgId>`        |
| Form-check video | `CLIENT#<id>`| `VIDEO#<iso>#<videoId>`     |

A `GSI1` with `GSI1PK = TRAINER#<trainerId>`, `GSI1SK = CLIENT#<id>` lets the
trainer roster list clients in one query rather than a table scan. Profile items
and form-check video items are the only rows that carry `GSI1PK/GSI1SK` (video
uses the `REVIEW#<status>` partition described below); everything else stays out
of the index.

Progress photos go to S3 at `photos/<clientId>/<date>/<uuid>-<filename>` via
presigned PUT, with a lifecycle rule and no public access.

## Chat and form-check video

Every AI turn is persisted, so the coach reads the same thread the client does,
can flag an inaccurate AI answer (`ai` authors only — anything else returns 409),
and can join, which appends a `system` message to the transcript. Chat responses
carry the item's `sk`; pass it back on `flag` for a direct write, or omit it and
the handler falls back to a bounded query of that client's newest 500 chat rows.

Form-check video uploads browser-to-S3 with a presigned PUT (`video/mp4`,
`video/quicktime`, `video/webm` only; over 200 MB returns 413), then `POST
/videos` records the submission as `pending`. Playback is a 15-minute presigned
GET minted per request — the bucket is private and no object is ever public.

Videos go to `videos/<clientId>/<date>/<videoId>-<uuid>-<filename>` and are the
only non-profile item on `GSI1`: `GSI1PK = REVIEW#<status>`,
`GSI1SK = <iso>#<videoId>`. That makes the coach's cross-client review queue one
query instead of a table scan, and `POST /videos/{videoId}/review` flips
`GSI1PK` to `REVIEW#reviewed` in the same write that stores the verdict. A
reviewed clip is a labelled example — (clip, exercise, set context) → (rating,
cues, note) — which is why `rating` is a closed vocabulary.
