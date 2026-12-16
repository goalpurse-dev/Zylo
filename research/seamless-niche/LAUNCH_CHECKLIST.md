# Cutaway Explainer: launch checklist (M3 + M4)

Rewritten 2026-10-24. DEPLOYED 2026-10-25 in owner test mode (main 65d6401d): migration, functions, layouts, image; waiting on the owner keys and the RunPod endpoint. Every step that touches production waits for the owner's explicit go.
Nothing here is merged to main or deployed yet.

## What is built

- **Database.** Migration `20261124100000_cutaway_explainer.sql`. It replaces the never-applied `20261106100000` draft, whose version number also clashed with the email warm-up migration. It holds:
  - the tables `cutaway_runs`, `cutaway_layouts`, `cutaway_settings` (the caps, one row), `cutaway_cost_ledger` and `cutaway_parts_backlog`;
  - the RPCs `cutaway_start_run` (charge and create the run in one transaction), `cutaway_refund` (once), `cutaway_add_cost` and `cutaway_guard`;
  - the private bucket `cutaway-renders` (500 MB a file);
  - the four `tool_prices` rows;
  - the watchdog cron (every 2 minutes).
- **Functions.**
  - `cutaway-api`: the page's entry point, with the actions access, quote, start, status, list, remove and approveLayout.
  - `cutaway-callback`: the worker's reports and RunPod's webhook. It checks an HMAC token per run.
  - `cutaway-watchdog`: stuck jobs, the 45-minute limit, the ElevenLabs balance and the failure rate.
  - The rules live in `_shared/cutaway/`: `guard.js` (caps), `orchestrate.js` (retry, fallback, refund), `jobs.js`, `runtime.ts` and `pricing.js` (the one place for prices).
- **Worker.** `m3/videoJob.mjs` runs on a RunPod GPU (the whole video) or on Fly CPU machines (the fallback: plan, chunks, mix).
- **Tests.**
  - `tests/cutaway.test.mjs` (58), `tests/cutawayM2.test.mjs` (36) and `tests/cutawayM3.test.mjs` (11) all pass.
  - The M3 tests cover the caps, the jobs, the whole retry, fallback and refund path, the watchdog, the worker's failure codes (including Anthropic's real out-of-credit reply of 2026-10-24) and the layout rules.

## 1. Secrets the owner creates (never pasted in chat)

**A. New provider keys** (separate production keys, used by nothing else):

| Key | Where to create it | Notes |
|---|---|---|
| Anthropic API key "cutaway-prod" | console.anthropic.com → a new workspace "cutaway-prod" → API keys | Set a monthly spend limit on the workspace (suggested: $150). It is a hard stop on top of our caps. **Top up credits first: the account ran out on 2026-10-24.** |
| ElevenLabs API key "cutaway-prod" | elevenlabs.io → Developers → API keys | Restrict it to Text to Speech plus User read (the watchdog reads the character balance). |
| RunPod API key "cutaway-prod" | runpod.io → Settings → API keys | Read/write. |
| Fly API token for `zyvo-cutaway-render` | `fly tokens create deploy -a zyvo-cutaway-render`, after the app is created (step 3) | A deploy token for that one app. |

**B. RunPod console → Secrets** (the GPU workers read these; the server never sends keys in a job):
- `cutaway_anthropic` = the Anthropic key from A
- `cutaway_elevenlabs` = the ElevenLabs key from A

**C. Supabase → Project settings → Edge Functions → Secrets:**

| Secret | Value |
|---|---|
| `CUTAWAY_ENABLED` | `false` (off for customers) |
| `CUTAWAY_TEST_USERS` | `upwardlift6@gmail.com` (**the owner-test line: delete it at launch**) |
| `CUTAWAY_ANTHROPIC_API_KEY` | the Anthropic key from A (the kit check and the Fly fallback's plan machine) |
| `CUTAWAY_ELEVENLABS_KEY` | the ElevenLabs key from A (the fallback's plan machine, the balance check) |
| `CUTAWAY_RUNPOD_API_KEY` | the RunPod key from A |
| `CUTAWAY_RUNPOD_ENDPOINT` | the endpoint id that `runpodSetup.mjs --prod` prints (step 3) |
| `CUTAWAY_FLY_API_TOKEN` | the Fly token from A |
| `CUTAWAY_FLY_APP` | `zyvo-cutaway-render` |
| `CUTAWAY_RENDER_IMAGE` | the pinned image digest that step 3 prints (`registry.fly.io/zyvo-cutaway-render@sha256:...`, never `:latest`) |
| `CUTAWAY_CALLBACK_SECRET` | any long random string (for example 64 hex characters from a password manager) |
| `CUTAWAY_CRON_SECRET` | the value of `select public.get_cutaway_cron_secret_once();` in the SQL editor, after the migration |
| `CUTAWAY_PAID_CALLS` | optional: `off` is a second hard off switch |

These already exist and are reused: `ADMIN_EMAILS` (the owner sees the approve button), `ALERT_EMAIL`, `RESEND_API_KEY`.

**D. `C:\Users\Public\Zylo\.env.local`** (only for the one-time setup script on this laptop):
- `CUTAWAY_RUNPOD_PROD_API_KEY` = the RunPod key from A
- `CUTAWAY_FLY_PROD_TOKEN` = the Fly token from A

**E. Vercel:** nothing new. `VITE_CUTAWAY_ENABLED` stays unset or `false` in production.

## 2. What would go to production from laptop-transfer

laptop-transfer contains main, plus 93 commits. Pushed so far: 60; local only: the Cutaway rounds since 2026-10-22. Merging it ships all of these at once:
- **Cutaway Explainer**: the page, the server, the migration and the worker. The page is hidden behind the switch.
- **Content Machine**: the admin-only `/admin/content-machine`, its tables and functions. It is already live as functions; the page reaches main for the first time.
- **The Blocky landing page** `/blocky-story-video-maker` (commit 42c92bbd). It is still waiting for the owner's review, and it would go public. Decide before the merge: review it, or revert that one commit on the merge branch.

**Not on laptop-transfer:** the email warm-up commits d4f3d8d8 and 47e670a6. They are on branch `fix-long-form-scenes-400` in the main folder, with their own migration `20261106100000_email_campaign_days.sql`.

## 3. The other chat's work in the main folder

The main folder is on `fix-long-form-scenes-400`. It has 28 uncommitted or untracked files:
- 22 of them are byte-for-byte the Blocky landing page that laptop-transfer already has (commit 42c92bbd);
- `src/App.jsx` is laptop-transfer's version minus the Cutaway and Content Machine routes;
- the rest are their own untracked folders: `docs/seo-round-2`, `content/`, `research/` and `public/lp/blocky-stories`.

**Conflict risk: low.** No Cutaway file overlaps. A three-way merge of App.jsx adds the same Blocky lines on both sides. That chat's own `public/lp/blocky-stories` and SEO round 2 are not on laptop-transfer and stay theirs.

**Do not** deploy from the main folder while it is on that branch with this uncommitted work. Deploy from a clean checkout of the merge commit (the standing rule: download the deployed code and diff it).

## 4. Deploy order (each step on the owner's go)

1. **Preview first.** Push laptop-transfer and check the Vercel preview with the bypass secret.
   - The page is off (switch unset), so `/cutaway-explainer` redirects.
   - Blocky, Fruit and Long Form pages are unchanged.
   - `/admin/content-machine` is admin-only.
2. **Migration.** Run `supabase db push`. It applies only `20261124100000_cutaway_explainer.sql`; check this with `supabase migration list` first.
   - Then run `select public.get_cutaway_cron_secret_once();` and set `CUTAWAY_CRON_SECRET` to the result.
3. **Render app and endpoint.**
   - `fly apps create zyvo-cutaway-render`.
   - `node scripts/cutaway/proto3d/m3/buildContext.mjs --fly fly.production.toml`, then the Fly remote build. It prints the digest for `CUTAWAY_RENDER_IMAGE`.
   - `node scripts/cutaway/proto3d/m3/runpodSetup.mjs --prod`. It creates the template, with the env pointing at the RunPod secrets, and the endpoint (16 GB tier, at most 4 workers, 45-minute timeout). It prints the endpoint id.
4. **Secrets** (section 1C).
5. **Functions.**
   - `supabase functions deploy cutaway-api`.
   - `supabase functions deploy cutaway-callback --no-verify-jwt` and `supabase functions deploy cutaway-watchdog --no-verify-jwt`.
   - Verify each one by download and diff.
6. **Layouts.**
   - Run `node scripts/cutaway/seedLayouts.mjs landfill french_drain car_wash --approve <the keys the owner approved>` (a dry run first, then `--apply`).
   - Only the approved keys become premade topics.
7. **Production, owner test mode.**
   - Merge to main with `CUTAWAY_ENABLED=false` and `CUTAWAY_TEST_USERS=upwardlift6@gmail.com`.
   - Customers see nothing. The owner opens `/cutaway-explainer` signed in and generates. Test runs are tagged `env = test`.
8. **Owner's final tests** (section 6).
9. **Launch** (only on the owner's go):
   - delete `CUTAWAY_TEST_USERS`;
   - set `CUTAWAY_ENABLED=true`;
   - set `VITE_CUTAWAY_ENABLED=true` in Vercel production and redeploy.

**Off switch:** `CUTAWAY_ENABLED=false`. New starts are refused before any charge; runs in flight finish or are refunded. A harder stop is `CUTAWAY_PAID_CALLS=off`, or `update cutaway_settings set paid_calls=false`.

## 5. Caps, refunds and alerts (as built)

- **Charge.** Once, at start, in the same transaction that creates the run. If the user doesn't have enough credits, nothing is created.
- **Refund.**
  - Automatic, and only once, for every failure on our side:
    - the plan or the preview gate failed;
    - the voice failed its check twice;
    - a provider is out of balance;
    - the retries and the fallback ran out;
    - 45 minutes passed.
  - The user sees: "We couldn't make this video. It's not your fault, and your credits are back."
- **Retries.**
  - One retry on RunPod, then the Fly CPU fallback, whose pieces are retried once each.
  - A plan that was already made is downloaded, never paid for twice.
  - The video's own failures and empty balances are not retried.
- **Caps** (`cutaway_settings`; change one row):

  | Cap | Default |
  |---|---|
  | Everyone, per 24 h (owner test runs included) | $3 (lean launch) |
  | Everyone, per 3 h | $3 |
  | Videos being made at once (everyone) | 4 |
  | One user, per 24 h | $1.50 |
  | One user, videos at once | 2 |
  | One user, starts per hour | 10 |
  | Failures in a row before a 30-minute pause | 3 |

  An empty provider balance pauses new starts for 10 minutes. Reading the state fails closed.
- **Alerts** (email to `ALERT_EMAIL`):
  - a video failed on our side after its retries;
  - a provider is out of balance;
  - ElevenLabs is below 20%;
  - more than 20% of the last 10 videos failed, or two in a row.
- **Layouts.**
  - A new layout is saved unapproved.
  - The owner sees "Approve layout" on a finished video; approving it makes that topic premade for everyone.
  - Premade topics shown to users are only the approved ones.

## 6. The owner's final tests (production, test mode)

1. A premade video (landfill, 30 s). Check the charge, the generating sequence, the result, the download and the post text.
2. A custom topic (for example "how a dry well works"). Check the higher price, then Approve layout on the result.
3. A forced failure, to see the refund. Open `/cutaway-explainer?testfail=1` and generate. The server charges, fails the run at once as "our failure" and refunds it, with no provider called. This works only for a test user while `CUTAWAY_ENABLED` is off.
4. Free and Starter accounts: the upgrade popup, and the Pro-locked watermark toggle.

## 7. Before the go

- The owner's final tests pass.
- The Anthropic account is topped up, and the production key's workspace limit is set.
- The Blocky landing page decision is made (section 2).
- The owner says go.
