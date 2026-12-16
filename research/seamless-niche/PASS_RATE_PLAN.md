# Why new layouts fail the preview check, and how to reach 85-90% (plan, not built)

Written 2026-10-23, from every new-layout run so far (`work/pass_rate.json`, made by `m2/passRate.mjs`).

## What happens today

| | |
|---|---|
| New-layout runs that reached the preview check | 15 |
| Passed the gate (after one repair round) | **11 of 15 (73%)** |
| Passed on the first look, so no repair needed | **1 of 15** |
| Beats failing the first look, on average | **37%** |

The "about 40% fail" in the draft price table also counted plans that stopped on bugs, which are now fixed. The real gate pass rate is 73%. But almost every new layout pays for a repair ($0.12-0.21) and a second look. A failed layout costs the whole attempt (about $0.75), which we refund.

## The causes, from the checker's own words (62 first-look failures)

| Cause | Share | Examples |
|---|---|---|
| **A. The sentence says something the scene doesn't show** | ~40% | "no water tower", "nothing shows washing at home", "no hose and no 100 vs 30 gallons", "nothing shows Henry French", "no impeller", "no two stuck bills". The script is written before the scene, without knowing what the kit can draw. Side facts (myth, fact) suffer most. |
| **B. Too small or cropped at phone size** | ~25% | the fabric wrap, the liner, the newspaper, the pump, the keypad, the vent "not readable at phone size"; "cut off at the edge of the frame". Today only the named part has a size rule (15% of the width). |
| **C. The wrong moment or state in the preview frame** | ~15% | the traffic light shows red and green together; the car isn't over the loop yet; the book floats; the newspaper stands on the lawn instead of coming out of the trash. The last is caused by my own prop-placement rule, which moved a newspaper that belongs in the pit. |
| **D. The kit can't draw it** | ~12% | ice in a barrel, a burst pipe, a water tower, an impeller, rubber rollers, a parking lot, a creek. |
| **E. Overlaps and clutter** | ~8% | a tree over the gas flame, a shrub clipping the pump box, a roof with no posts. |

## The fixes, in order of effect

1. **A script that only says what the kit can show (A, D).**
   - The script step gets a short list of what the kit can draw: the part kinds, the settings, the props.
   - The rule: every sentence's key thing must be drawable, and the myth and fact lines use a kit prop (a flag, a book, a newspaper, a card) or a number card. They never name something the kit doesn't have.
   - After the scene plan, a free code check: the planner states, for every beat, which words of its sentence it shows, and every sentence must show its key word with an action on a part. A sentence with nothing on screen goes back to the scene repair before any preview is rendered. That costs the existing scene-repair call, only when needed.
   - Expected: most of A and half of D, so about 45% of today's failures.
2. **A size and crop rule for every beat (B, part of E): free, in the director and the checks.**
   - The part a beat acts on must be at least 12% of the frame width and fully inside the frame at its preview moment. Today only the named part has this rule.
   - The director frames it closer when it's too small (the vocabulary's close or detail shot).
   - Expected: most of B, about 20% of today's failures.
3. **The right moment and state (C): free, in the kit and the checks.**
   - The traffic light's lamps are exclusive: one lit at a time.
   - A newspaper or book that comes out of the cut keeps its place (the prop rule only moves props that stand on the lawn).
   - A rising prop rests on the ground when it isn't held.
   - The preview frame is taken when the beat's last action has settled (for a car: once it has stopped), not mid-move.
   - Expected: about 12% of today's failures.
4. **Overlap checks (E): free, in the solver.**
   - Trees and shrubs keep clear of the parts that act (the flare, the pump box) in the home view.
   - A roof or canopy needs posts.
   - Expected: about 6%.
5. **A second, small repair round instead of a refund:** when one or two beats still fail after the first repair, one more patch repair on just those beats (about $0.10). That is cheaper than refunding a whole attempt (about $0.75).
6. **Kit gaps (the rest of D)** go on the kit backlog from the checker's notes: ice, a water tower, an impeller, rollers, a burst pipe, a parking lot, a creek. The premade topics that need them are built after the parts exist. Until then, fix 1 keeps scripts away from them.

## Expected results

| | Today | After fixes 1-5 |
|---|---|---|
| Beats failing the first look | 37% | ~12% |
| Layouts passing the first look (no repair) | 1 in 15 | ~60% |
| Passing the gate | 73% | **~90%** |
| Average cost of one attempt (30 s) | ~$0.75 (almost always with a repair) | ~$0.66 (a repair in ~40% of runs, a second small one in ~10%) |
| **Cost per delivered custom video, 30 s** (attempts ÷ pass rate) | **~$1.03** | **~$0.73** |
| With the GPU render (measured: $0.024) and the planning machine | ~$1.05 | ~$0.76 |
| Credits at 2.5× / 3× | 99 / 118 | **71 / 85** |
| 60 s, delivered (estimate, GPU render $0.035) | ~$1.48 → 138 / 165 credits | ~$1.07 → 100 / 120 credits |

How sure these numbers are:
- The fix effects are estimates from the failure reasons, not measurements.
- Measuring them means about 10 new-layout runs after the fixes (about $7) on the staging setup. That is your call: it isn't in the current budget.
- Fixes 2-4 are free code changes. Fix 1 changes the script prompt and adds a free check. Fix 5 adds about $0.10 to some runs.
