# Every reason an In This Town order is refused or fails (2026-11-29)

**Before** = refused before any credit is taken. **After** = the run had started: credits were taken and given back automatically. The words are what the customer sees. The owner also sees the plain cause.

## Before the charge (free check, quote, start)

| # | Reason | Words |
|---|---|---|
| 1 | Not signed in / no paid plan / the template closed | "Please sign in." / "Blocky Worlds videos are for paid plans." / "Blocky Worlds isn't available yet." |
| 2 | A blocked word: a famous story's name, a game platform's term, gore (owner: ordinary words such as "doors" pass) | "Uses "X", a game platform's term. Blocky Worlds never names or copies a real game." (and the famous-name and PG versions) |
| 3 | A real brand or a story with nothing to show; the board kit can't film it | "We can't film …" (studioBuilds / boardFit) |
| 4 | The script is empty | "The script is empty …" |
| 5 | Too long. Customers: over ~150 s of narration. Owner: over 120% of the ordered length at 3.95 words/s | "This script is too long for one video …" / owner: "This script is about 76 s of voice; a 60 s video can run up to 72 s. Order 90 s, or cut about 16 words." |
| 6 | NEW (owner): a line cut mid-word | "Line 5 looks cut off mid-word ("…I wanted t"). Finish the line before making the video." |
| 7 | Too short (owner): not a refusal. A note, then lines are added | "This script is about 37 s of voice, 23 s short of 60 s. We add about 104 words …" |
| 8 | The main thing can't be shown (owner's free showCheck) | "The story's main thing, X, can't be shown yet. Try: …" |
| 9 | Video making switched off | "Video making isn't switched on yet. Your script is saved." |
| 10 | Paid calls off, the emergency cap ($50 in 24 h), a provider just ran out | "In This Town is taking a short break. Back soon! Nothing was charged." |
| 11 | NEW (owner): the GPU service (RunPod) under $1, as the workers last read it | "Our GPU render service (RunPod) is out of credit ($0.40 left), so a video can't be rendered right now. Nothing was charged." |
| 12 | No video worker alive | "Our video studio is restarting. Nothing was charged. Try again in a few minutes." |
| 13 | 3 videos already in progress | "You can make 3 videos at once. Wait for one to finish." |
| 14 | 10 starts in an hour | "That's a lot of videos in an hour. Try again a little later." |
| 15 | CHANGED: 20 FINISHED videos in 24 h (failed / refused / refunded never count; the owner has no limit) | "That's today's 20 finished videos. Come back tomorrow." |
| 16 | The same script is already being made | "This script is already being made. Wait for it to finish." |
| 17 | Not enough credits | "You need N credits for this video." |
| 18 | A prepaid script's payment was used or refunded | "This script's payment is not open any more (refunded or used). Write the script again." |
| 19 | The price row couldn't load / the start failed in the database | "Couldn't load the price. Please try again." / "Couldn't start. Nothing was charged." |
| 20 | Try again: 2 free retries used | "We couldn't make this one, all credits are back. Try a new story." |

## After the charge (the worker; every one is refunded)

| # | Reason | Words (customer; owner sees the plain cause) | Can it move before? |
|---|---|---|---|
| A | Out of credit at RunPod / Anthropic / ElevenLabs | owner: "Our GPU render service (RunPod) is out of credit …" | RunPod: **moved** (11). Anthropic and ElevenLabs have no balance check we can read: alert only. |
| B | No GPU free after 3 pods × 3 min | "No render GPU was free at our GPU service right now. Nothing was charged; try again in a few minutes." | No (a pod is only free when asked) |
| C | The planner crashed (DIRECTOR_FAILED): today, the answer format had 26 optional fields (the API allows 24) | owner: "The planner crashed: …"; customer: "We couldn't make this video. It's not your fault, and your credits are back." | It's a code bug. Now **caught by a test** (tests/threejsPlannerSchema.test.mjs), never by an order |
| D | The main thing can't be built (MAIN_THING_MISSING) | "Something in the script stopped the video" (chat) | Partly: the free showCheck (8). An unseen main thing (a knock, a voice) **no longer refuses**: shown by its effect |
| E | The script stayed short after 3 tries to add lines | "the script stayed shorter than 60 s after 3 tries to add lines (145 words; 237 needed)" | Its words are known: the free check says it (7). A changed line is now put back, so this is rare |
| F | The shots fail the checks (QUALITY_GATE; customers: more than 4 fallbacks) | "Some shots didn't come out right, so we stopped before the final video" | No (needs the stills). The owner's path uses the director review instead |
| G | The run's spend cap | "It took too much … stopped" (CAP) | No |
| H | The worker restarted / the time limit | "Our video machine restarted while making it." / "It took too long and was stopped." | No |
| I | Black / blown / too-dark frames in the final | (QUALITY) | No (needs the final) |
