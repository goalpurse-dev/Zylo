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
