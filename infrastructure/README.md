# AI trainer — backend (AWS SAM)

The serverless backend behind the trainer app: an HTTP API in front of nine
Lambda functions, one DynamoDB table, one private S3 bucket for progress photos
and form-check video, and a Cognito user pool that is wired up but not yet
enforced.

```
Browser ──► API Gateway (HTTP API, CORS + throttling)
              ├─ clients.mjs       roster / profile
              ├─ sessions.mjs      training sessions
              ├─ readiness.mjs     morning check → score + loadFactor
              ├─ checkins.mjs      weight, waist, notes, photo count
              ├─ measurements.mjs  quarterly body-fat/balance/HR check
              ├─ messages.mjs      trainer → client messages
              ├─ chat.mjs          AI chat, mirrored to the coach: flag + join
              ├─ videos.mjs        form-check upload, review queue, playback
              └─ uploads.mjs       presigned PUT
                     │                    │
                DynamoDB (single table)   S3 (private, lifecycle expiry)
```

The front end runs entirely offline with `VITE_API_BASE_URL` unset. This stack is
the drop-in swap for the live path; it implements `../API-CONTRACT.md` exactly.

**No VPC, no NAT gateway.** Nothing here needs a private subnet, and a NAT would
cost more per month than every other resource in the stack combined.

---

## Deploy

```bash
cd infrastructure
npm install
sam build
sam deploy --guided \
  --stack-name ai-trainer-api \
  --capabilities CAPABILITY_IAM
```

`sam build` copies `src/` plus `node_modules/` into the bundle, so `npm install`
has to run first. Subsequent deploys are just `sam build && sam deploy`.

### Parameters

| Parameter            | Default        | What it does                                                                                                   |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------------------- |
| `AllowedOrigin`      | `*`            | Front-end origin, e.g. `https://main.d1a2b3c4.amplifyapp.com`. Sets both the API CORS config and the bucket CORS rule, and is echoed by every handler. Lock it down before real client data goes in. |
| `PhotoRetentionDays` | `365`          | Days before S3 expires an object under `photos/`. Progress photos are the most sensitive thing in the stack, so they expire by default. |
| `VideoRetentionDays` | `180`          | Days before S3 expires an object under `videos/`. Form-check clips are the bulkiest and most identifying upload, so they go sooner than photos; the coach's written review stays in DynamoDB after the clip is gone. The rule also sweeps up objects that were presigned but never confirmed with `POST /videos`. |
| `TrainerId`          | `demo-trainer` | Roster owner written to `GSI1PK` on profile items. Single-tenant placeholder — once Cognito is enforced this comes from the JWT `sub` instead. |

### Wire it into the front end

Copy the `ApiUrl` stack output into the app's environment:

```
VITE_API_BASE_URL = https://abc123.execute-api.us-east-2.amazonaws.com/prod
```

Locally that goes in `.env`; on Amplify it goes in **App settings → Environment
variables**, then redeploy the branch. Vite inlines env vars at build time, so a
change needs a rebuild, not just a restart.

---

## Endpoints

| Method | Path                            | Function        | Notes                                          |
| ------ | ------------------------------- | --------------- | ---------------------------------------------- |
| GET    | `/clients`                      | `clients.mjs`   | Roster via GSI1, name-sorted                   |
| GET    | `/clients/{clientId}`           | `clients.mjs`   | One profile                                    |
| POST   | `/clients`                      | `clients.mjs`   | Creates `clt_*` when `id` is absent (201)      |
| GET    | `/clients/{clientId}/sessions`  | `sessions.mjs`  | `?from=&to=` YYYY-MM-DD, newest first          |
| POST   | `/sessions`                     | `sessions.mjs`  | 201                                            |
| POST   | `/sessions/{sessionId}/update`  | `sessions.mjs`  | Patch; needs `clientId` (see deviations)       |
| POST   | `/readiness`                    | `readiness.mjs` | Scores server-side, stores, returns `Readiness`|
| GET    | `/clients/{clientId}/readiness` | `readiness.mjs` | `?days=30`                                     |
| POST   | `/checkins`                     | `checkins.mjs`  | 201                                            |
| GET    | `/clients/{clientId}/checkins`  | `checkins.mjs`  | `?days=180`                                    |
| POST   | `/measurements`                 | `measurements.mjs` | Validates every field's range, 201; overwrites same-date |
| GET    | `/clients/{clientId}/measurements` | `measurements.mjs` | `?days=3650`, oldest first             |
| POST   | `/uploads/presign`              | `uploads.mjs`   | `{uploadUrl, key}`, 15-minute expiry           |
| POST   | `/messages`                     | `messages.mjs`  | `{id, sentAt}` (201)                           |
| POST   | `/chat`                         | `chat.mjs`      | `{clientId, author, text, sources?}` → stored message (201) |
| GET    | `/clients/{clientId}/chat`      | `chat.mjs`      | `?limit=200`, oldest first                     |
| POST   | `/chat/{messageId}/flag`        | `chat.mjs`      | `{clientId, reason?, sk?}` → updated message; AI messages only |
| POST   | `/chat/{clientId}/join`         | `chat.mjs`      | `{coachName}` → `{coachJoined, message}`       |
| POST   | `/videos/presign`               | `videos.mjs`    | `{uploadUrl, key, videoId}`, 15-minute expiry; 415 / 413 on type or size |
| POST   | `/videos`                       | `videos.mjs`    | Records the submission, `status: 'pending'` (201) |
| GET    | `/videos`                       | `videos.mjs`    | `?status=pending&limit=100`, GSI1 queue, newest first |
| GET    | `/clients/{clientId}/videos`    | `videos.mjs`    | One client's clips, newest first                |
| POST   | `/videos/{videoId}/review`      | `videos.mjs`    | `{clientId, coachNote, cues?, rating, sk?}` → updated video |
| POST   | `/videos/{videoId}/playback`    | `videos.mjs`    | `{clientId, key}` → `{url}`, presigned GET, 15 minutes |

### Measurements are validated, not scored

`measurements.mjs` stores the quarterly measurement day as-is; body-fat, lean
mass, and waist-to-height are derived client-side from the raw tape/scale/HR
numbers, not computed by this handler. What the handler does own is range
validation: every numeric field (`weightLb`, `neckIn`, `waistIn`, `hipIn` when
present, `balanceLSec`, `balanceRSec`, `restingHr`) is checked against a sane
bound and the whole request is rejected with 400 if any field is missing,
non-numeric, or out of range — see `RANGES` in `src/measurements.mjs`. Like
check-ins, one row per client-date: a re-take on the same measurement day
overwrites rather than appending.

### Readiness scoring is mirrored, not shared

`src/readiness.mjs` → `scoreReadiness()` is a literal port of
`../src/lib/training.ts` → `scoreReadiness()`. Both files carry a comment saying
so. If the weights or the load-factor bands change in one, change the other in
the same commit — a silent drift means the client trains at loads the UI never
showed them.

---

## Data model

Single table, `PK` (string) + `SK` (string), on-demand billing, point-in-time
recovery on.

| Item           | PK              | SK                           | GSI1PK              | GSI1SK        |
| -------------- | --------------- | ---------------------------- | ------------------- | ------------- |
| Client profile | `CLIENT#<id>`   | `PROFILE`                    | `TRAINER#<trainer>` | `CLIENT#<id>` |
| Session        | `CLIENT#<id>`   | `SESSION#<date>#<sessionId>` | —                   | —             |
| Readiness      | `CLIENT#<id>`   | `READINESS#<date>`           | —                   | —             |
| Check-in       | `CLIENT#<id>`   | `CHECKIN#<date>`             | —                   | —             |
| Measurement    | `CLIENT#<id>`   | `MEASUREMENT#<date>`         | —                   | —             |
| Message        | `CLIENT#<id>`   | `MESSAGE#<iso>`              | —                   | —             |
| Chat message   | `CLIENT#<id>`   | `CHAT#<iso>#<msgId>`         | —                   | —             |
| Form-check video | `CLIENT#<id>` | `VIDEO#<iso>#<videoId>`      | `REVIEW#<status>`   | `<iso>#<videoId>` |

### Access patterns

| Need                                | Query                                                              |
| ----------------------------------- | ------------------------------------------------------------------ |
| Trainer's roster                    | GSI1 `GSI1PK = TRAINER#<trainerId>`                                |
| One client profile                  | GetItem `PK = CLIENT#<id>`, `SK = PROFILE`                         |
| Sessions in a date window           | `PK = CLIENT#<id>` AND `SK BETWEEN 'SESSION#<from>' AND 'SESSION#<to>\uffff'` |
| All sessions for a client           | `PK = CLIENT#<id>` AND `begins_with(SK, 'SESSION#')`               |
| Readiness history, last N days      | `PK = CLIENT#<id>` AND `SK BETWEEN 'READINESS#<cutoff>' AND 'READINESS#\uffff'` |
| Check-in history, last N days       | same shape with the `CHECKIN#` prefix                              |
| Measurement history, last N days    | same shape with the `MEASUREMENT#` prefix, ascending (oldest first) |
| Message log for a client            | `PK = CLIENT#<id>` AND `begins_with(SK, 'MESSAGE#')`               |
| Whole AI chat thread, oldest first  | `PK = CLIENT#<id>` AND `begins_with(SK, 'CHAT#')`, `ScanIndexForward: true` |
| One client's form-check clips        | `PK = CLIENT#<id>` AND `begins_with(SK, 'VIDEO#')` descending      |
| Coach's review queue, all clients   | GSI1 `GSI1PK = REVIEW#pending` descending                          |

Dates are zero-padded ISO strings precisely so lexical SK ordering *is* date
ordering — that is what turns every history screen into one bounded query with
no filter expression and no scan.

Profile items and video items are the only rows that carry `GSI1PK`/`GSI1SK`.
DynamoDB omits items missing the index keys, so GSI1 holds one row per client
plus one per video no matter how much history piles up, and `GET /clients` stays
cheap forever.

### The review queue is a GSI1 access pattern, not a scan

"Every pending form check across every client, newest first" is the one need in
this app that does not fit `PK = CLIENT#<id>`, and the obvious implementation — a
filtered `Scan` — reads the whole table on every page load. GSI1 turns it back
into a single query:

| Attribute | Value               | Why                                                     |
| --------- | ------------------- | ------------------------------------------------------- |
| `GSI1PK`  | `REVIEW#<status>`   | The status *is* the partition, so the queue holds only open items |
| `GSI1SK`  | `<iso>#<videoId>`   | Lexical order is submission order; read descending for newest first |

`POST /videos/{videoId}/review` rewrites the same row with
`GSI1PK = REVIEW#reviewed`, which moves it out of the pending partition in the
same write that stores the verdict — no queue table, no cleanup job, no filter
expression. The client's own `VIDEO#` history is untouched because the `PK`/`SK`
do not change.

### Form-check video

`videos/<clientId>/<date>/<videoId>-<uuid>-<filename>`, uploaded browser-to-S3
with a 15-minute presigned PUT and played back with a 15-minute presigned GET.
Video is the one payload that could never pass through Lambda — the 6 MB request
limit is smaller than a single filmed set.

Upload is two steps on purpose: presigning cannot know whether the bytes landed,
so `POST /videos` creates the row only after the PUT succeeds. An abandoned
upload leaves an orphan object the lifecycle rule expires, not an unplayable
video in the coach's queue.

A reviewed clip is a **labelled example** — (clip, exercise, set context) →
(rating, cues, note). That is the shape a form-critique model would train on
later, which is why `rating` is a closed vocabulary (`good` | `fix` | `stop`) and
`cues` is a list of short strings rather than one free-text blob. Nothing trains
anything today; the structure only keeps the labels from being useless when
something does. Any such use needs explicit client consent — nobody films
themselves for a coach expecting to become training data.

### Coach-mirrored AI chat

Every turn is stored under the client's partition: the question, the AI's answer,
the coach's replies, and system events. An AI coach nobody can audit is a
liability, so the table *is* the audit trail — the coach reads the same thread
the client sees, flags an answer that is wrong with
`POST /chat/{messageId}/flag`, and joins with `POST /chat/{clientId}/join`, which
appends a `system` message so the transcript itself shows when a human arrived.

`chat.mjs` stores what it is told and never calls a model, so a bad answer is
recorded verbatim. Chat responses include the item's `sk` (see deviations) —
flagging needs it.

### Photos

`photos/<clientId>/<date>/<uuid>-<filename>`, uploaded browser-to-S3 with a
15-minute presigned PUT. Images never pass through Lambda, so a 12 MP phone
photo costs nothing in compute and cannot hit the 6 MB payload limit. Check-in
items store the object keys; the API returns only `photoCount`, so object paths
stay off the wire.

---

## Auth

The stack creates a Cognito user pool, a public SPA client (no secret, SRP +
refresh flows only), and a `trainers` group, and defines a JWT authorizer on the
HTTP API. **Nothing enforces it.** Routes are public so the demo front end works
with no token.

To enforce it, add one line under `Api.Properties.Auth` in `template.yaml`:

```yaml
      Auth:
        Authorizers:
          CognitoJwt: ...
        DefaultAuthorizer: CognitoJwt   # <- add this
```

Then redeploy and have the client send `Authorization: Bearer <idToken>`. No
handler changes are needed: every handler reads claims through
`claims(event)` in `src/lib/ddb.mjs`, which returns `{}` when no authorizer ran,
and nothing assumes a claim exists. Once enforced, replace the `TrainerId`
parameter usage in `trainerIdFor()` with the JWT `sub` (already the first branch)
and add a per-request check that a non-`trainers` caller only touches their own
`CLIENT#<id>` partition.

---

## Honest limits

- **No email or SMS delivery.** `POST /messages` stores the message and returns
  `sentAt`; there is no SES or SNS behind it yet. The hook is marked in
  `src/messages.mjs`. Do not tell a client a message was delivered.
- **No per-user rate limiting.** Throttling is stage-wide
  (`DefaultRouteSettings`, 20 rps / 50 burst), so one noisy client can consume
  another's headroom. Per-user limits need a usage plan or a WAF rate rule.
- **Uploaded video is not scanned, transcoded, or moderated.** No malware scan,
  no content moderation, no transcoding or thumbnailing, no duration check, and
  no verification that the clip even shows the exercise it claims. The
  content-type allowlist and the 200 MB check in `videos.mjs` read the values the
  *client declared*: the presigned URL is signed against the declared type, and
  nothing measures the object after the fact. A client can upload a 1 GB file by
  lying about `sizeBytes`. Add an S3 event trigger that inspects the object (and
  deletes it if it fails) before this faces real users.
- **Presigned GET URLs are bearer-style links.** `POST /videos/{videoId}/playback`
  returns a URL that anyone holding it can fetch for 15 minutes, with no further
  auth — pasted into a chat or leaked in a referrer header, it works. That is why
  it is minted per request and never stored on the item, but the exposure is real.
  The bucket itself stays private: all public access is blocked and a key without
  a signature is unreadable.
- **The chat transcript is stored, not governed.** No moderation, no PII
  redaction, and no retention limit on `CHAT#` items — health complaints a client
  types to the AI live in DynamoDB until someone deletes them. Flagging records
  that an answer was wrong; it does not retract the answer or notify the client.
- **Photos are not scanned.** No content moderation, no malware scan, no EXIF
  stripping — location metadata in a phone photo survives the upload. The
  content-type allowlist in `uploads.mjs` is a convenience check, not a defence;
  a presigned URL is signed against the declared type only.
- **Authorisation is coarse even once the authorizer is on.** The `trainers`
  group exists but no handler checks it, and no handler checks that the caller
  owns the `clientId` in the path.
- **Single region, single tenant.** One `TrainerId` per stack, no cross-region
  replication. Point-in-time recovery and the bucket's `Retain` deletion policy
  are the whole disaster-recovery story.
- **No pagination.** History queries cap at 500 items and drop the rest. That is
  years of check-ins but only about a year of daily sessions plus messages;
  add `LastEvaluatedKey` handling before a client hits it.
- **Session patch needs `clientId`.** See below.

## Deviations from the contract

1. **`POST /sessions/{sessionId}/update` requires `clientId`** in the body (or
   `?clientId=`). The session SK embeds the client and the date, so a patch has
   to know the partition; finding a bare session id otherwise means a
   table-wide scan on every edit. `Partial<Session>` includes `clientId`, so the
   client already has it. Returns 400 if it is missing.
2. **Check-in responses return `photoCount`, not `photoKeys`.** `POST /checkins`
   accepts `photoKeys` as the contract says and stores them; the response and
   the history list expose only the count, matching the `CheckIn` type in
   `src/lib/types.ts`.
3. **`POST /readiness` returns 200, not 201.** It is idempotent per client-day —
   a second submission replaces the first rather than creating a second
   contradictory load factor. The contract does not specify a status for this
   route.
4. **A `TrainerId` parameter was added.** The contract specifies
   `GSI1PK = TRAINER#<trainerId>` but nothing supplies a trainer id while auth is
   off. This is the stopgap until the JWT `sub` provides it.
5. **Chat and video responses include the item's `sk`.** Every other entity hides
   storage keys via `strip()`. These two do not, because `CHAT#<iso>#<msgId>` and
   `VIDEO#<iso>#<videoId>` embed a timestamp the caller cannot reconstruct, and
   `POST /chat/{messageId}/flag` and `POST /videos/{videoId}/review` need the
   whole key to write. Passing `sk` back in the body is the direct path; **when
   `sk` is absent both routes fall back to a bounded query** — the newest 500
   items of that one client partition, matched on the id suffix. One partition,
   never a table scan, but an item older than 500 rows cannot be located without
   its `sk`. The `sk` leaks nothing: its partition is the `clientId` the caller
   already supplied.
6. **`POST /chat/{messageId}/flag` and `.../review` require `clientId`** in the
   body (or `?clientId=`), for the same partition reason as the session patch.
7. **Only `ai` messages can be flagged.** Flagging a client, coach, or system
   message returns 409 — the flag means "the model got this wrong", and letting
   it land on a human's message would make the signal meaningless.
8. **`POST /chat/{clientId}/join` returns 200, not 201**, even though it appends a
   message. The response body is `{coachJoined: true, message}` as specified, not
   a bare resource, and joining twice is harmless.
9. **`POST /videos` requires `exerciseId` and a `key` under `videos/<clientId>/`.**
   The contract lists both; the prefix check is extra, so a client-supplied key
   cannot point at another client's partition. Same check on the playback route.
