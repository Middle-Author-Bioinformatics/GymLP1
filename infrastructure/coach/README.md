# Iron Lion — live coaching workspace

The new default frontend uses this isolated AWS stack, not the legacy demo API. No fictional users or silent mock fallbacks occur in the live workspace. The original demonstration remains available at `/?demo=1`; do not use the legacy unauthenticated API for real customer data.

## Deploy

Requires AWS CLI, SAM CLI and AWS credentials with permission to create the listed resources. Use a new stack name and a unique Cognito domain prefix. Choose the exact Amplify website origin; do not include a trailing slash.

```bash
cd infrastructure/coach
sam build
sam deploy --guided --stack-name iron-lion-coaching --capabilities CAPABILITY_IAM
```

In Amplify, set these build environment variables from CloudFormation outputs:

| Amplify variable | Stack output |
|---|---|
| VITE_COACH_API_URL | CoachApiUrl |
| VITE_COACH_COGNITO_URL | CognitoUrl |
| VITE_COACH_CLIENT_ID | ClientId |

Redeploy the frontend. Do not expose AWS credentials in the frontend.

Create accounts via Cognito (invite by email); users are clients unless an administrator adds them to the trainers group.

```bash
POOL='your-UserPoolId'
aws cognito-idp admin-create-user --user-pool-id "$POOL" --username coach@example.com --user-attributes Name=email,Value=coach@example.com
aws cognito-idp admin-add-user-to-group --user-pool-id "$POOL" --username coach@example.com --group-name trainers
aws cognito-idp admin-create-user --user-pool-id "$POOL" --username student@example.com --user-attributes Name=email,Value=student@example.com
```

Users sign in using Cognito managed login, then set a display name. Coaches generate a one-time invitation code (24h); students redeem it. Only pair members can read the pair's records; coach role is derived from Cognito group membership, not a client-side switch. The browser polls the thread every five seconds. The user must sign in again when the access token expires.

## Course and lesson workflow

The starter "Sleeping Lion: forms practice" four-week course references two publicly listed videos by Sleeping Lion Martial Arts, not downloaded or rehosted copies:

- [Lion Meets Dragon](https://www.youtube.com/watch?v=PG0yJ4BfHM8)
- [Bai Sai Dai / Bal Sae](https://www.youtube.com/watch?v=qH3eAVD1ePs)

These are public learning references, not claims of affiliation or certification. The training plan is original and coach-guided; no permission to commercialize the videos has been assumed. Verify embedding availability and rights before any commercial launch. Coaches can publish additional video-based courses, students can enroll for free, log lesson workouts, and share records with a connected coach. Coaches can schedule a dated lesson with local time and explicit time zone; students can confirm/decline, and coaches can cancel. Practice clips can be uploaded privately up to 100 MB; the coach can leave feedback. S3 objects expire after 180 days; metadata and feedback are retained. Course enrollment is free, not a recurring monetary subscription.

## Before production launch

This first implementation requires AWS deployment, real-account end-to-end testing, access-control review, monitoring, backup/retention planning, privacy policy, account deletion and connection revocation flows, and a decision on paid subscriptions (Stripe or other processor). No payment processing or automatic renewals are implemented. No push notifications or email delivery for messages. Do not use the older demo infrastructure with actual private data. The workspace is intended for adults unless appropriate safeguarding and consent workflows are added.

## Tests

From repository root: `npm ci && npm run build`; `python -m pip install boto3`; `python -m unittest discover -s infrastructure/coach -p 'test_*.py'`. The GitHub Actions workflow runs those checks on pushes and pull requests. After AWS deployment, test two unrelated accounts attempting to access each other's pair data, course enrollment, invitation reuse, upload, playback, and coach feedback. Verify CORS, token expiry, and S3 expiration.
