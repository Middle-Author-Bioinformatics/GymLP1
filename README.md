# Iron & Ember — virtual AI personal trainer demo

A working demonstration of an AI-assisted personal training platform, built as two
views of the same data:

- **Client view** — five screens (Today, Log, Program, Progress, Intake). A
  readiness check-in that actually changes today's loads, a logger fast enough to
  use between sets, per-set video capture, an assistant you can ask anything, and
  an intake flow that refuses to generate a program when screening says it should
  not.
- **Coach view** — a roster sorted by who is most likely to quit, a mirror of
  every client/AI conversation, a form-review queue for uploaded clips, alerts
  derived from logged data, and outbound messages that are **drafted, never
  auto-sent**.

The interface is deliberately spare: one decision per screen, one primary button,
no dashboards of numbers nobody acts on.

Everything is fictional. Nothing is medical advice.

---

## Why it is built this way

Most products in this space automate program generation — the fun part, and the
commodity part. Retention comes from the adherence loop, so that is where the
work went:

| Built | Deliberately not built |
| --- | --- |
| Readiness → load adjustment | Wearable integrations (see below) |
| Autoregulated progression | Pose estimation / rep counting |
| Exercise substitution | Photo food logging |
| Churn scoring + drafted outreach | Streaks, badges, push nagging |
| Back-calculated expenditure | Auto-sent client messages |
| Screening gate with hard stops | Anything resembling diagnosis |
| Coach-mirrored AI chat | Unsupervised AI answers |
| Per-set video → coach review | Automated form scoring (yet — see below) |

---

## The two supervised loops

### 1. Chat that the coach owns

Every client message goes to a rule-based assistant that answers **only** from
that client's own data — program, readiness score, logged sets, adherence. Each
answer carries a `grounding` line showing which fields it used.

The coach sees the identical thread in **Coach → Chats** and can:

- **Mark inaccurate** — the answer is flagged in both views and the coach's next
  message is labelled `CORRECTION`
- **Join chat** — the assistant steps back, a system line appears in the client's
  thread, and the coach answers directly from then on

Anything in `RED_FLAGS` (`src/lib/assistant.ts`) — pain, injury, dizziness,
medication, pregnancy — is never answered. The assistant declines, escalates, and
tells the client not to train through it. Seeded threads include one deliberately
wrong AI answer (Toby's "you lost your progress") so the flag-and-correct path is
visible without typing anything.

Flagged answers are the training signal: `{question, context, ai_answer,
coach_correction}` is exactly the supervision data a fine-tune needs.

### 2. Video that the coach labels

Every exercise in the logger has **Film this set** (`getUserMedia`, 20-second cap,
front/rear camera). The clip goes to **Coach → Videos**, where the coach picks a
verdict (Good rep / Needs a fix / Stop this lift), taps standard cue chips, and
writes one line. The feedback appears inline on that exercise in the client's Log.

The cue chips are a fixed label vocabulary on purpose — `knees_caving`,
`bar_drifting_forward`, `lumbar_rounding` and so on. Coach-labelled clips
accumulate into a dataset for a form-critique model later; nothing is scored
automatically today.

In demo mode clips live in browser memory as blob URLs and vanish on reload. In
the deployed stack they go to S3 via presigned PUT with a lifecycle expiry.

---

## Stack

| Layer | Choice |
| --- | --- |
| Front end | React 18 + TypeScript + Vite + Tailwind, hash routing |
| Charts | Hand-rolled SVG (`src/components/Chart.tsx`) — no charting dependency |
| Hosting | AWS Amplify Hosting |
| API | API Gateway HTTP API → Lambda (Node 20, arm64), AWS SAM |
| Data | One DynamoDB table, single-table design, `PK`/`SK` + `GSI1` |
| Files | One private S3 bucket for progress photos, presigned PUT |
| Auth | Cognito user pool, authorizer defined but **not enforced** in demo mode |

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

No AWS account and no environment variables. The app ships in **demo mode**:
readiness is scored in the browser, sessions live in React state, and eight weeks
of plausible history is generated deterministically at load. Nothing persists
across a refresh, which is correct for a demo — every viewer gets a clean slate.

```bash
npm run build       # type-check + production bundle to dist/
npm run typecheck
```

## Deploy

**Front end (Amplify):** push to GitHub, connect the repo, leave
`VITE_API_BASE_URL` unset. The site is fully functional at that point.

**Backend (optional):**

```bash
cd infrastructure
npm install
sam build
sam deploy --guided --stack-name iron-ember-api --capabilities CAPABILITY_IAM
```

Set `AllowedOrigin` to your Amplify URL, then put the `ApiUrl` output into
Amplify as `VITE_API_BASE_URL` and redeploy. `infrastructure/README.md` covers the
parameters, the DynamoDB access patterns, and how to switch the Cognito authorizer
on. Live calls that fail fall back to the local calculation and mark the session
degraded, so a cold Lambda never breaks a demo mid-pitch.

---

## Where the logic lives

| File | Contains |
| --- | --- |
| `src/lib/training.ts` | e1RM (Epley + RIR), load prescription, plate math, warmup ramps, readiness scoring, double progression, substitution scoring, calorie floors |
| `src/lib/analytics.ts` | Rolling means, least-squares trend, tonnage, weekly hard sets vs volume landmarks, plateau detection, deload signal, churn scoring |
| `src/lib/coaching.ts` | Alert generation and the message drafts |
| `src/lib/assistant.ts` | Rule-based assistant: intent routing, grounding fields, red-flag escalation |
| `src/lib/seedChat.ts` | Seeded chat threads (incl. the wrong answer) and two seed video submissions |
| `src/components/ChatSheet.tsx` | Client chat panel and its floating button |
| `src/components/VideoCapture.tsx` | Camera capture, upload, and the reviewed-feedback state |
| `src/lib/history.ts` | Deterministic history generator (mulberry32) so charts never jitter |
| `src/data/exercises.ts` | 45 movements tagged with pattern, equipment, primary muscle, and joint stress — the four fields substitution reasons over |
| `src/data/program.ts` | Block templates, strength standards, experience factors |
| `src/data/clients.ts` | The six seeded clients and the behaviour knobs that make each one demonstrate something |

### The readiness formula

Sleep duration 30%, sleep quality 20%, energy 20%, soreness 20%, stress 10% →
0–100, mapped to a load factor between 0.90 and 1.03. **Mirrored exactly in
`infrastructure/src/readiness.mjs`** — both files carry a comment saying so, and
the two were verified against the full input grid.

### Churn score

Transparent by design: days since the last logged session, four-week adherence,
change against the prior month, and whether the client is inside their first 30
days. A coach can argue with it, which is the point.

---

## Seeded clients

Each exists to make one behaviour visible:

| Client | Demonstrates |
| --- | --- |
| Marisa Vetrone | The healthy case — good adherence, fat loss on trend |
| Dev Ramanathan | Plateau detection on a stalled press |
| Toby Ellwood | Churn risk — nothing logged in over a week, adherence sliding |
| Priya Chandra | Block-end handoff with a drafted wrap-up |
| Corey Whitfield | Screening flags, not cleared — program generation blocked |
| Angela Boyd | RPE climbing while loads stall — deload recommendation |

## Honest limits

- **Demo mode is in-memory only.** No `localStorage` (blocked in sandboxed
  iframes), so refreshing resets to the seeded history.
- **No auth enforced.** The coach console would need Cognito switched on before it
  showed one real person's contact details.
- **Plateau detection has false positives** on machine lifts with coarse weight
  stacks, where a 10 lb jump can take three weeks to earn. Shown as low severity
  for that reason.
- **No wearable integrations.** Apple HealthKit cannot be read from a website at
  all — it needs a native iOS app. Google Fit's APIs shut down at the end of 2026
  in favour of Health Connect. WHOOP, Oura, Garmin, Fitbit, and Polar are all
  cloud OAuth and would work from Lambda; aggregators like Terra or Junction
  normalise everything for a few hundred dollars a month. Three taps get most of
  the same signal for free, so that is what this uses.
- **The nutrition math is deliberately conservative.** Every calorie target is
  clamped to a floor, and aggressive rates get overruled rather than honoured.
- **Not a medical device, not medical advice.** Pain, medication, and cardiac
  history route to a human, always.
