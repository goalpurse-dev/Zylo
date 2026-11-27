# The free first video (owner-approved plan, 2026-11-27): NOT BUILT

**Status:** the plan is approved. Nothing is built yet, by the owner's order:
- the build starts only when In This Town purchases are open for customers;
- everything stays owner-only until the owner says otherwise.

This file is the contract for the engines. Section 3 lists what the In This Town engine chat builds, section 4 what the Cutaway engine needs.

## 1. What the user sees

**The welcome, not a paywall**
- After the survey, the user lands inside the app, in Maestro, with everything open to explore.
- There is no full-screen upgrade stop, and no "pick one of four premade videos" step.

**Maestro's first message**
> You can make one In This Town or Cutaway Explainer video for free. Tell me your idea and which one you want.

**One free video in total**
- In This Town or Cutaway Explainer, the user picks. Not one of each.
- One per verified account.

**Making it**
1. Maestro asks its one question (length, and the version where there is one).
2. The full script appears as the plan card, free.
3. The user presses "Make my free video".
4. Only the first 10 seconds are made. The live stills show that part being made.

**The paywall: only on their own video, at second 10**
- The next line of their own script is shown on the lock.
- One button goes to the recommended plan.
- A close button leads back to Zyvo. Nothing else is locked.

**If they leave**
- A popup once, the first time they leave the chat: "You still have one free video."
- A slim bar on every page until it is used: "Your free video is waiting · Make it".

**After they buy a plan**
- The rest of that same video starts by itself, from the same script.
- It is free: no credits for that video.
- It shows in the chat and in the Library.
- Every later video costs normal credits.

**Limits**
- One per verified account: email confirmed, or Google.
- Disposable email domains are refused. "+" variants of one address count as one.
- The current 2 per network and 2 per browser every 30 days stays.
- Daily spend cap: $40. The owner is alerted at 80%. Over the cap, the user sees "Free videos are busy right now, try again later".

**Test**
- 50/50 against today's Cutaway onboarding flow, for about 2 weeks.

## 2. The 10-second rule (both templates)

**The free preview is 10 seconds and nothing else.**
- **Before payment:**
  - the only full thing is the script, written once as text, so the lock can show the next line;
  - voice, shot planning, stills, checks and render cover only the lines that fit the first 10 s;
  - nothing after second 10 is voiced, planned, drawn or stored; no hidden work "to be ready".
- **Target:** $0.10 or less per preview, measured on the first 20 of each template.

**"The lines that fit the first 10 s"**
- Whole lines, counted from the start, while their estimated spoken time totals 10 s or less at the template's narration speed. The first line is always included.
- The voice is made for those lines only.
- The video stops at the end of the last included line, rounded down to 10.0 s at most.

## 3. In This Town engine chat: what to build (zylo-15)

The chat already saves the script as a draft through the normal own-script path (`saveScript` with lines), so the full script is already text. Three new pieces are needed.

### 3a. `previewStart` on blocky-worlds-api

**Input:** `{ draftId }`. The draft is the user's own, made by the chat.

**Server checks, before anything is paid:**
- owner-only for now (later: the free-video eligibility in section 1);
- no other preview run exists for this account.

**The run is made with `kind: "preview"`, `credits: 0` and `preview: { seconds: 10, lines: [0..k] }`**
- k = the last line that fits 10 s (section 2), worked out on the server.
- The worker does only those lines:
  - voice for lines 0..k only;
  - plan the shots for those lines only;
  - stills, the framing gate and the AI look for those shots only;
  - render those seconds only.

**Output:** a video at most 10 s long, with `finalUrl` as today.

**The status answer**
- `status: "done"` plus `preview: { seconds, stoppedAt, nextLine: <text of line k+1>, lines: [0..k] }`.
- The live feed works as today, for those shots only.

**Spend**
- The run is booked against a new guard line, `free_preview`.
- The $40 daily cap is checked before the start.
- Cost per step goes on the run row, so the first 20 can be measured.

### 3b. Keep, never extend

**After a preview, the worker keeps:**
- the voice file;
- the timed lines;
- the shot plan for lines 0..k;
- the finished 10 s video.

It keeps nothing for lines after k, because none was made.

### 3c. `previewResume` on blocky-worlds-api (after payment)

**Called by:** the server only, from the Stripe webhook or the chat after a paid plan is active. Input: `{ runId }`.

**Checks**
- The account now has a paid plan.
- This is the account's first preview.
- It has not been resumed yet.

**The run continues as a normal, full run of the same draft**
- `credits: 0` (the gift).
- Lines 0..k reuse the kept voice and shots.
- Lines k+1..end are voiced, planned, checked and rendered as usual.
- Voice: either line k+1 onward made fresh in the same voice, or the whole voice remade. Pick the one that sounds seamless and report the cost.

**Output:** the full video. `status: "done"`, and the preview fields are cleared.

**Shown in:** the chat's Generate card (it follows the same run id) and the Library.

**Failure:** the same rules as a paid run (retries, then a clear failure). Nothing is charged, since the video was a gift.

### 3e. Agreed with the engine chat (2026-11-27), replacing the matching parts of 3a-3c
1. **Fit the length first (text only).**
   - The worker stretches a script to its ordered 60-120 s by adding lines between the user's lines; every original line is kept.
   - previewStart runs that text-only step on the whole draft first (~$0.02, no voice) and saves the fitted lines.
   - k, `preview.lines` and `preview.nextLine` come from the fitted lines, so the line shown on the lock is the one the paid video says.
   - The preview is exempt from the 60 s minimum (it is 10 s by design).
   - **OPEN: THE OWNER DECIDES.**
     - The fit writes NEW lines after second 10 before payment. It is text only, nothing is voiced or drawn, but it is "after second 10".
     - If the owner says no, the fit moves to resume, and the line on the lock is the draft's original line k+1.
     - The fit keeps every original line in order, so that line still comes in the paid video, though maybe not right after the preview's last line.
2. **Voice on resume: the whole take is remade** (one voice, one request, one setting).
   - The preview's 10 s voice is thrown away (~$0.02).
   - Remaking the take costs ~$0.12 at 60 s and ~$0.23 at 120 s. It is paid after the plan is bought.
3. **"Reuse" means the plan, not the 10 s file.**
   - The final is one continuous render, so the preview file is not spliced in.
   - On resume, the shot rows and passed stills checks for lines 0..k are reused, re-timed to the new voice. Lines k+1..end are planned around them.
   - The whole-story checks (the ending rule, the main thing in a third of the shots) run on resume.
   - Kept: the timed lines, rows and checks for 0..k, and the 10 s video.
   - **OPEN: THE OWNER DECIDES.** The engine chat proposes that the preview also plans places, cast and story objects for the WHOLE script (text only, ~$0.05).
     - That breaks the owner's rule "nothing after second 10 is planned before payment".
     - Until the owner says otherwise, the preview plans places, cast and objects for lines 0..k only, and the rest is planned on resume.
4. **Cost: ~$0.08-0.12 per preview.**
   - The parts: the text fit ~$0.02, rows for 0..k ~$0.02, the 10 s voice ~$0.02, the GPU pod ~$0.02-0.03 (it bills from start-up, ~3-4 min). The whole-script place plan would add ~$0.05, only if the owner allows it.
   - Previews skip the AI look and the review pause (only 2-4 shots).
5. **Run row fields:**
   - `kind: "preview"`, `credits: 0`, `preview: { seconds: 10, lines: [0..k] }`, plus a reference to the fitted lines.
   - Resume reads the same run id.
   - Costs are booked to `free_preview`. The $40 a day check stays in the API, at start.

### 3d. What the chat side will do (mine, after the go)

- **Before the preview:** the Generate card shows "Make my free video" (no credits) and calls `previewStart`.
- **At the stop:** the paywall card shows `preview.nextLine` on the lock, one plan button, and a close button.
- **After payment:** the same card follows the resumed run to the finished video.

## 4. Cutaway Explainer: what it needs

**Today**
- The free preview renders the first ~10 s of a premade 30 s video from a shared script and voice (`cutaway_preview_plans`).
- Only the GPU is paid: $0.015 a preview on average over the last 30 days (2,896 previews).

**New: a preview from the user's own idea**
- `previewStart { topic, lengthSec }` on cutaway-api.
- The planner writes the full script once, as text: one planning call, no critic round before payment.
- Voice, image checks and render cover only the lines in the first 10 s (section 2).
- The plan is kept. `previewResume` after payment runs the critic, finishes the voice and renders the rest from the same plan, at no credits.

## 5. Cost per free preview (estimates; real numbers after the first 20 of each)

| Step | In This Town | Cutaway, own idea |
|---|---|---|
| Maestro's 2-3 replies (Haiku, free account) | $0.01-0.02 | $0.01-0.02 |
| The full script, text only | ~$0.01 (the Director's planner) | ~$0.08 (one Cutaway planning call, no critic) |
| Voice, first 10 s | ~$0.02 | ~$0.01 |
| Shot planning + checks, first 10 s | ~$0.03-0.05 | ~$0.01 (image checks) |
| Render, 10 s | ~$0.003 | ~$0.015 (today's measured preview render) |
| **Total** | **~$0.07-0.10** | **~$0.12-0.14** |

**Measured today, for comparison:** a custom Cutaway costs $0.98 at 30 s (5 runs) and $1.44 at 60 s (12 runs). Most of that is the planner plus critic and the full render.

**To bring Cutaway to $0.10:**
- plan the script with a cheaper model for the preview, then let the critic round after payment improve the wording of the lines after second 10 only;
- or keep one planning call, with a shorter prompt for the preview.

Measure both on the first 20.

## 6. What to measure

**Free path (per template)**
- survey → Maestro opened → idea typed → script seen → preview started → reached the 10 s stop.

**Paying**
- Stop seen → plan clicked → checkout → paid within 24 h and within 7 days.
- Baseline: 0.9% of 2,824 Cutaway previews in the last 30 days were on a paid plan afterwards.

**Cost**
- Cost per preview, against the $0.10 target.
- Cost per paying customer.
- Days the $40 cap was hit.

**Other**
- Coming back: those who left and later made their video through the bar or the popup.
- Abuse: throwaway sign-ups refused, repeats by network or browser.
- Resume: time from payment to the finished full video, and failures.
