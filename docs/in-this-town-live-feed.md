# In This Town: the live feed (for the new UI)

Status: built for the owner account only (the Three.js engine). Not live until the owner's go.

The new UI (the Maestro chat and the Short Form studio chat) already follows an In This Town video through
`worldsCall("status", { runId })` every 8 s (`src/components/maestro/MaestroCards.jsx`). The feed rides on that same call:
no new channel, no new polling.

## What the UI already gets (every run, unchanged)

| Field | Type | Meaning |
|---|---|---|
| `status` | `"queued" \| "voice" \| "plan" \| "render" \| "done" \| "failed"` | the run's state |
| `pct` | number 0–100 | the overall percent |
| `stage` | string | the step key: `voice`, `plan`, `directing`, `previews`, `checking`, `fixing`, `rendering`, `finishing` |
| `progress` | `{ stage, pct, ceil, detail, at }` or absent | the live step; `detail` is a short line in plain words, e.g. `"17 of 38 shots"` |
| `finalUrl` | signed URL or `null` | the finished video (720p, for the page), once `status` is `"done"` |
| `downloadUrl` | signed URL or `null` | the full 1080p file |
| `reason` | string | why it failed, when `status` is `"failed"` |

## The new field: `live` (owner only, Three.js runs only)

Present on the status answer only for the owner's runs made with the Three.js engine. Absent for everyone else, so the
UI must treat it as optional.

```ts
live?: {
  v: 1,
  runId: string,
  engine: "threejs",
  step: {
    stage: "directing" | "previews" | "checking" | "fixing" | "rendering" | "finishing" | "done",
    words: string,      // the step in plain words, e.g. "Test-shooting every shot"
    detail: string,     // e.g. "17 of 38 shots"
  },
  count: { done: number, total: number, pass: number, fail: number },
  shots: Array<{
    n: number,          // the shot number, 1..total, in video order
    line: number,       // the script line it belongs to
    text: string,       // that line's words (up to 140 characters)
    state: "pending" | "pass" | "fail" | "repaired" | "safe",
    v: number,          // the still's version: 0 = none yet; a repair makes it 2, 3 ...
    thumbUrl: string | null,  // a signed URL of a 180 x 320 JPEG of the newest still (valid 1 hour); null while pending
    why?: string | null,      // for "fail": the first reason, in plain words
    at?: string,              // ISO time of this still
  }>,
  video: { ready: boolean, at?: string },
  updatedAt: string,    // ISO time the feed was last written
}
```

## When each part changes

| Moment | What changes |
|---|---|
| The planner starts | `step` = directing, `detail` = what it is doing ("the story's things", "the places", "every shot") |
| The shots are planned | `shots` is filled: every shot `pending`, `count.total` set |
| Each group of stills is checked (every few seconds) | those shots get `state` pass / fail, `v` = 1, a `thumbUrl`; `count` and `detail` ("17 of 38 shots") move |
| A repair round re-shoots a weak shot | that shot's `v` goes up, its `thumbUrl` is the NEW still (show it in place of the old one), `state` = `repaired` (it passes now), `safe` (a safe fallback shot) or still `fail` |
| The final render | `step` = rendering, `detail` = "3 of 8 parts" |
| The video is ready | `video.ready` = true, `step` = done; the video itself is the existing `finalUrl` / `downloadUrl` |

A repaired shot keeps its `n`: replace the tile with the same `n` when its `v` is higher than the one shown.

## Example (the middle of a run)

```json
{
  "status": "plan",
  "pct": 47.5,
  "stage": "previews",
  "progress": { "stage": "previews", "pct": 47.5, "ceil": 52, "detail": "17 of 38 shots", "at": "2026-11-27T15:12:04.000Z" },
  "live": {
    "v": 1,
    "runId": "232374a1-f032-4c1d-a39c-bf59939c7966",
    "engine": "threejs",
    "step": { "stage": "previews", "words": "Test-shooting every shot", "detail": "17 of 38 shots" },
    "count": { "done": 17, "total": 38, "pass": 14, "fail": 3 },
    "shots": [
      { "n": 1, "line": 1, "text": "In this town, everybody ties a red scarf to the cliff post.", "state": "pass", "v": 1, "thumbUrl": "https://…/shot_1_v1.jpg?token=…", "why": null, "at": "2026-11-27T15:11:40.000Z" },
      { "n": 2, "line": 1, "text": "In this town, everybody ties a red scarf to the cliff post.", "state": "fail", "v": 1, "thumbUrl": "https://…/shot_2_v1.jpg?token=…", "why": "me: head_cut", "at": "2026-11-27T15:11:40.000Z" },
      { "n": 18, "line": 9, "text": "My neighbors line up at the post.", "state": "pending", "v": 0, "thumbUrl": null }
    ],
    "video": { "ready": false },
    "updatedAt": "2026-11-27T15:12:04.000Z"
  }
}
```

## Notes for the display

- **Poll as today (8 s).** The thumbnails are small (about 10–20 KB each).
- **Signed URLs:** `thumbUrl` links expire after 1 hour, and every status answer signs them again.
- **Owner only for now:** customers never get `live`, so the chat should fall back to the existing `progress.detail` + `pct`.
- **Where the files live:** the private bucket `blocky-worlds-renders`, under `threejs-live/<runId>/` (`feed.json`, `shot_<n>_v<v>.jpg`). The UI never reads them directly, only through `status`.

## Review pause (agreed contract, NOT BUILT yet; waits for the owner's go)

After the stills pass, the run waits up to 60 s before the final render. The owner can continue now or ask for changes to shots. If nobody answers, the run continues by itself at `until`.

While the run waits, `live` carries:

```json
"review": {
  "open": true,
  "until": "2026-11-27T18:40:00.000Z",
  "seconds": 60,
  "notes": [ { "n": 4, "note": "show the bus from the front", "state": "queued" } ]
}
```

- `notes[].state` is `"queued"` (waiting), `"done"` (the shot was re-shot; its tile comes back with a higher `v`) or `"skipped"` (it could not be done; the old shot stays).
- Once the run continues, `review.open` is `false`, and the step moves on to the final render.

Two `blocky-worlds-api` actions (owner only, and only for the run's owner):

- `reviewContinue { runId }`: go on now.
- `reviewChange { runId, shot: <n>, note: "<up to 300 chars>" }`: re-shoot that shot with the note before the final render. More than one is allowed while `open` is true.

## Plain-word review changes and the reason for each changed shot (built 2026-11-28, not deployed)

**`reviewChange { runId, note, shot? }`**: `shot` is optional.
- With a shot: that shot is re-shot with the note.
- Without a shot: the API works out which shots the note means.
  - Numbers in the note ("shot 3 and 5") are read directly.
  - "The simpler ones" means every shot in state `safe` or `repaired`.
  - Anything else ("the dark ones", "the bus shots") takes one small Haiku call over the shot list.

The reply is `{ ok, reply, applied: [{ n, note }], review }`:
- `reply` is one or two plain sentences, e.g. "Shooting shots 4 and 9 again with the bus closer."
- When it can't be done (the voice, the words, the music or the length), it returns `ok: false` with `reply` saying why.
- When no shot matches, it returns BAD_INPUT: "I couldn't tell which shots you mean. Try a shot number, like "shot 4: closer"."

**`live.shots[].change`**: plain words for a customer when a shot was changed (state `repaired` or `safe`). For example:
- "Their head was cut off in the first try, so this shot is wider."
- "The planned shot didn't work, so this shows the same moment from further away."

No codes. It is null for an unchanged shot.

## The free check before payment (built 2026-11-28, not deployed; owner only)

**`showCheck { lines: [text, ...] }`** (signed in, owner only, no run, nothing charged) returns:

```json
{ "ok": false, "checked": true, "main": "the submarine",
  "problems": [{ "what": "the submarine", "kind": "place", "main": true, "plain": "The story's main thing, the submarine, can't be shown yet.", "tweak": "set it in a harbour with a little boat" }],
  "message": "The story's main thing, the submarine, can't be shown yet. Try: set it in a harbour with a little boat" }
```

- `ok: true` means nothing found that the engine can't show.
- `checked: false` means the check couldn't run. Treat that as no problem.
- Maestro can show `message` (or each problem's `plain` + `tweak`) before the Generate button and offer the tweak.

## The director review (owner 2026-11-28: "the customer is the director"; PROPOSED by the chat, waits for the engine)

The review step **waits for the customer**: no `until`, no countdown, nothing carries on by itself. The run leaves the review only on `reviewContinue` ("Make my video").

The chat side is built against this (owner only). Every new field is optional: the chat hides what is missing.

```json
"review": {
  "open": true,
  "wait": true,
  "flagged": 6,
  "fixes": { "used": 3, "max": 15 },
  "help": "Look at the marked shots. Tap any shot to change it, then press Make my video.",
  "quick": [ { "id": "wrong_place", "label": "Wrong place" }, { "id": "closer", "label": "Camera closer" },
             { "id": "too_dark", "label": "Too dark" }, { "id": "redo", "label": "Redo this shot" } ],
  "aiFix": { "credits": 40, "shots": [4, 9, 12], "state": "ready",
             "fixing": [], "fixed": [], "failed": [], "refunded": 0 },
  "notes": [ { "n": 4, "note": "show the bus from the front", "state": "queued" } ]
}
```

- `wait: true` means no countdown. If `until` is still sent, the chat ignores it.
- `flagged` is the number of shots that need a look. The chat shows "6 shots need a look".
- `fixes` is the customer's fix budget for this video. The chat shows "Fixes left: 12 of 15". When `used` reaches `max`, a change returns `FIXES_USED` with a plain message.
- `help` is one short line at the top. The tutorial link is the chat's (`REVIEW_TUTORIAL` in src/lib/townLive.js, empty until the owner's tutorial exists).
- `quick` holds the engine's quick-fix chips. One tap sends `reviewChange { runId, shot, quick: id }`.
- `aiFix` is "Let AI fix the flagged shots". `credits` is the price shown before pressing, and `shots` are the shots it fixes. `state` is one of:
  - `ready`
  - `running`, while `fixing` holds the shot being fixed, and `fixed` and `failed` grow
  - `done`, when `refunded` holds the credits given back for shots it couldn't improve

  Absent means no AI fix button.

Per shot, in `live.shots[]`:

```json
{ "n": 4, "flag": { "why": "Her face is cut off at the top.", "suggest": "move the camera back so her whole face shows" },
  "stillUrl": "https://.../shot_4_v1_big.jpg" }
```

- `flag` is null for a shot that is fine. `why` is plain words for the grid. `suggest` is the engine's suggested fix, pre-filled in the prompt bar when the shot is opened.
- `stillUrl` is an optional larger still for the opened shot (about 720 px tall). Without it the chat shows `thumbUrl` large.
- Any shot can be changed, not only flagged ones.

Actions (owner only, only for the run's owner):

- **`reviewContinue { runId }`**: "Make my video". This is the only way out of the review.
- **`reviewChange { runId, shot?, note?, quick? }`**: as before, plus `quick` (a chip id) in place of a note. It counts against `fixes`. The reply is `{ ok, reply, applied, review, cant?, offer? }`:
  - when part can't be done: `ok: true`, `cant` (plain words, what can't be done), `offer` (the closest thing it can do, as an instruction the customer can send);
  - when none of it can be done: `ok: false` with `reply`, `cant` and `offer`.
- **`reviewScene { runId, shot, scene }`**: "Describe the whole scene", which replaces the shot from scratch. Nothing is shot yet, and it doesn't count as a fix. It returns `{ ok, shows: "<one line: what the new shot will show>", sceneId, cant?, offer? }`.
- **`reviewChange { runId, shot, sceneId }`**: "Yes, make it". Re-shoots the shot from that scene, and counts as one fix.
- **`reviewAiFix { runId }`**: charges `aiFix.credits` on press (an error if the balance is short, nothing charged). It returns `{ ok, credits, review }`. Progress then comes in `review.aiFix` on each status answer, and credits for shots it couldn't improve come back by themselves (`refunded`).

### The director review: the engine side (agreed with the chat 2026-11-28; engine built, worker + API not yet)

The owner's decisions:

- **Fixes:** `fixes.max` = 15 per video, free. Then `FIXES_USED`; extra fixes can't be bought.
- **AI fix:** 5 credits per flagged shot, so `aiFix.credits` = 5 × `aiFix.shots.length`. Each shot gets Sonnet 5.5 looking at the still and the line, up to 2 tries, and the new still is checked against the line. A shot it couldn't improve gives its 5 back: `refunded` grows by 5 per shot in `failed`. The engine's cost is at most $0.036 a shot.
- **Waiting:** the review pauses and the pod stops. Each fix or "Make my video" starts the pod again, which takes about 30–60 s.

Fields, in addition to the contract above:

- `shots[].quick`: that shot's quick-fix ids, preferred over `review.quick`. The ids are `wrong_place`, `wrong_character`, `bigger_thing`, `closer`, `further`, `too_dark`, `other_angle`, `redo`. "Wrong character" appears only with people in the shot, "Show the thing bigger" only with a thing.
- `review.busy`: `null`, or `{ what: "starting" | "shooting" | "checking", shots: [n] }`. `notes[].state` can also be `"starting"`.
- `notes[].check`: `{ ok, why }`. For a note or a scene, the new still is checked against the customer's own words. When `ok` is false the new still stays, `shots[].flag` stays set, and `why` says what's missing in plain words.
- `notes[].why` and `notes[].offer`: for a fix that couldn't be done ("There's nobody in this shot to change."). The fix isn't counted.
- `reviewScene` makes one Sonnet call that looks at the still, free to the customer, at most 10 per run (then `RATE_LIMITED`, plain message). `sceneId` stays valid until the review closes.

How it runs (engine, `port/renderV2.mjs`):

- `--director`: after the stills and the repairs, the run writes `review_state.json` and `review_menu.json`, prints the `REVIEW` line and exits with code 10.
  - `review_menu.json` holds each shot's place and cameras, the cast, the things and the poses. The API's `reviewScene` chooses from it.
- `--resume`: the run reads `review_in.json` (`{ actions: [{ id, kind, n?, quick?, note?, scene?, words?, shows? }] }`).
  - `kind` is `quick`, `note`, `scene`, `aifix` or `continue`.
  - `scene` is the model's choice that the API got from `reviewScene`.
  - Actions with an id that was already done are skipped.
  - On `continue` the run goes on to the final. Otherwise it saves its state and exits 10 again.
- The shared rules and calls live in `supabase/functions/_shared/blockyWorlds/director.js`: `plainFlag`, `QUICK`, `interpretScene`, `planFix`, `checkStill`, and the prices.
- Creature poses for a scene: `stand`, `walk`, `crouch`, `crouch_look`, `lean_in`, `peek`, `reach`, `loom`, `turn_head`, `sit`, `wave`. Where it is: `far`, `face`, `window`, `legs` or `near`.

### The director review, round 2: the owner's rules (2026-11-28; LIVE for the owner account)

**Every shot can be edited,** including the ones the checks passed. `shots[].flag` only marks where to look. `shots[].quick` is present for every shot, flagged or not.

**As many rounds as the customer wants:**
- After fixes are sent, the run re-shoots them, sends the new stills (a higher `v`) and pauses again with `review.open` still true.
- The customer can fix again, on the same shots or others.
- The video is made only on `reviewContinue` ("Make my video").
- **Price:** the first 15 fixes are included (`review.fixes`). After that each fix costs 1 credit (`review.fixCredit` = 1), charged when it is sent; the reply says "(1 credit)".
- A paid fix that can't be made gives its credit back.
- With too few credits, `reviewChange` returns `CREDITS`: "You need 1 credit for this fix." (`FIXES_USED` is not used any more.)

**The spoken words for every shot:** `shots[].said` holds the narration words heard during that shot, for under the frame. `text` is still the whole line.

**Shots being re-shot:**
- `review.busy` is `{ what, shots: [n...] }` while the run works, and every shot in it has `shots[].busy: true`. Show those as "being re-shot".
- The action replies already carry `review.busy` with `what: "starting"` for the shots just sent, so the screen can mark them at once.
- Each re-shot comes back with `busy: false` and a new `v`.
- `review.busy` is null when the run waits for the customer again.

**A review left alone:**
- After 24 h, one reminder email: "Your shots are waiting for you".
- After 72 h, the engine applies its own suggested fix to each flagged shot (free) and makes the video.
- `shots[].change` then says "Changed by itself after 3 days: …".

**Larger still:** `shots[].stillUrl` (405 × 720) is signed with `thumbUrl`.

**Errors used:** `CREDITS` (with `credits`), `LIMIT` (more than 10 "describe the scene" calls on one video), `BAD_INPUT` (plain message).

## Local test mode (built 2026-11-29 by the engine chat; owner only, this laptop)

Orders tested on the laptop before anything is deployed. Nothing here touches the live database, storage or the live workers.

- **Start / stop** (Zylo-threejs folder): `node scripts/threejsEngine/local/local.mjs start` / `... stop` / `... status`. Logs and costs: `reference/blocky-worlds/threejs/local_runs/` (server.log, worker.log, costs.jsonl).
- **The API**: `http://127.0.0.1:8787/functions/v1/blocky-worlds-api`, the same POST bodies and answers as blocky-worlds-api, every answer carries `local: true`. `GET` on that URL answers `{ ok, local, engine: "local", worker }` (the badge's ping); `OPTIONS` is 204 with CORS for any `http://localhost:*` / `http://127.0.0.1:*` (5173 and 5174 included).
- **Auth**: the owner's real session token (`Authorization: Bearer`), checked once against Supabase auth, read only; any other account is refused ("Local test mode is for the owner only.").
- **Served locally** (local code): `access` (the live answer + `local: true`, `today: { used, max: null }`), `saveScript`, `drafts` (local first, then live), `quote`, `start`, `list`, `status`, `reviewContinue`, `reviewChange`, `reviewScene`, `reviewAiFix`, `event`. **Passed to the live API unchanged** (they make no order): `showCheck`, the writer actions (ideas, writeScript, fixLines, adaptStory ...). A `start` with a live draft id reads that draft (read only) and makes a LOCAL order.
- **Orders**: no credits, no daily limit, `credits: 0`; each run's real AI and voice cost is in `status.costUsd` and costs.jsonl. A repeat of the same script reuses its saved fitted lines, voice and plan (no writer, voice or planner call).
- **Stills and the video**: `stillUrl` / `thumbUrl` / `finalUrl` / `downloadUrl` are `http://127.0.0.1:8787/files/blocky-worlds-renders/...` (CORS on).
- **What local mode does NOT test**: the live worker machines and their container (the laptop GPU draws instead of the RunPod pod), the live API's own code for the actions listed as local above (a local copy of the same rules), credits and the daily limit, emails and the 24 h / 72 h sweeper, other users.
