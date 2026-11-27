// PORT: REPAIRS IN CODE (owner 2026-11-26: one planner round, repairs in code) + THE STAGE CHECKS of v2src/shots.mjs
// that placeStory lacked. A free-check problem is fixed in the row itself (the plan doc: first the camera, another tested
// position; then the spots; then the line's needs); a row still failing is simplified to one safe shot (one person, a
// medium shot on a tested camera and spot). Nothing here calls a model.
import { facingProblems } from "../v2src/facing.mjs";

const MOVE_FOR_FACE = { scared: "back_away", terrified: "cover_eyes", worried: "look_up_slowly", happy: "wave", big_smile: "jump", angry: "point", smug: "head_tilt", sad: "head_tilt", thinking: "head_tilt", neutral: "head_tilt", sleepy: "sleep" };
const SHOCK = ["terrified", "crying"];

/** the checks of v2src/shots.mjs checkRows that apply to place rows */
export function stageProblems(R, X) {
  const out = [], camOf = (r) => X.loadPlace(X.places[r.place])?.cameras?.[r.cam] ?? {};
  const away = R.filter((r) => (r.people ?? []).some((p) => p.facing === "away")).length;
  if (away > Math.max(1, Math.round(0.15 * R.length))) out.push(`${away} side / back shots of ${R.length}: at most about 15%`);
  const shocks = R.flatMap((r) => (r.people ?? []).filter((p) => SHOCK.includes(p.face))).length;
  if (shocks > 2) out.push(`${shocks} big shock faces (terrified / crying): at most 2 per video`);
  // (owner 2026-11-26) the same set with the same camera: at most 3 shots in a row and at most 30% of the video;
  // the narrator on the same spot of the same set at most 3 shots in a row (test 1: ~20 living-room shots on one rug)
  const use = {};
  R.forEach((r) => { const k = `${r.place}|${r.cam}`; use[k] = (use[k] ?? 0) + 1; });
  for (const [k, c] of Object.entries(use)) if (c > Math.max(3, Math.ceil(0.3 * R.length))) out.push(`camera ${k.replace("|", " / ")} is used for ${c} of ${R.length} shots (at most 30%)`);
  // THE SHOT MIX (owner 2026-11-26): the narrator's home close-up about 1 in 4 shots; the same character never in the
  // same shot size twice in a row
  const closeN = R.filter((r) => camOf(r).shot === "close" && (r.people ?? []).some((p) => p.id === "me")).length;
  if (R.length >= 12 && closeN < Math.round(0.2 * R.length)) out.push(`only ${closeN} close-ups of the narrator in ${R.length} shots (about 1 in 4 wanted)`);
  R.forEach((r, i) => { const p0 = (r.people ?? [])[0]?.id, q = R[i - 1], q0 = (q?.people ?? [])[0]?.id, sz = camOf(r).shot; if (i && p0 && p0 === q0 && sz && sz === camOf(q).shot && sz !== "close" && q.place === r.place) out.push(`row ${i + 1} (line ${r.line}): ${p0} in the same ${sz} size as the shot before`); });
  let runSpot = 0;
  R.forEach((r, i) => {
    const me = (r.people ?? []).find((p) => p.id === "me"), prev = R[i - 1], pm = prev?.people?.find((p) => p.id === "me");
    runSpot = me && pm && prev.place === r.place && pm.spot === me.spot ? runSpot + 1 : 0;
    if (runSpot === 3) out.push(`row ${i + 1} (line ${r.line}): the narrator on the same spot (${me.spot}) of ${r.place} four shots in a row`);
  });
  // NAMED = SHOWN for people (v2src/shots.mjs checkRows): a cast member a line names is in one of that line's rows
  X.script.lines.forEach((l, k) => {
    const t = l.text.toLowerCase(), mine = R.filter((r) => r.line === k + 1);
    for (const c of X.plan.cast.filter((c) => c.kind === "person" && c.id !== "me")) {
      const nm = String(c.name ?? "").toLowerCase().replace(/^the /, "").trim();
      if (nm && new RegExp(`\\b${nm.replace(/[^a-z0-9 ]/g, "")}\\b`).test(t) && !mine.some((r) => (r.people ?? []).some((p) => p.id === c.id))) out.push(`line ${k + 1}: names ${c.name} (${c.id}) but no shot shows them`);
    }
  });
  // GROW IS SHOWN (port fix 2026-11-26): a line about growing has a shot where someone visibly grows (1.3x or more)
  X.script.lines.forEach((l, k) => {
    if (!/\b(grow|grows|grew|growing|bigger|taller|huge|giant-sized|shrink|shrinks|shrank|smaller)\b/i.test(l.text)) return;
    if (!R.some((r) => r.line === k + 1 && (r.people ?? []).some((p) => Array.isArray(p.grow) && p.grow.length === 2 && Math.max(p.grow[1] / p.grow[0], p.grow[0] / p.grow[1]) >= 1.3))) out.push(`line ${k + 1}: says someone grows / shrinks but no shot shows it (grow)`);
  });
  R.forEach((r, i) => {
    const tag = `row ${i + 1} (line ${r.line})`;
    // NO EMPTY SHOTS (owner): someone or something the line names is in it, unless the opening aerial or the line is about emptiness
    const lt0 = X.script.lines[r.line - 1]?.text ?? "";
    const something = (r.people ?? []).length || r.entity || r.crowd || r.giant || r.rain || (r.objects ?? []).some((o) => o.id !== "-");
    if (i > 0 && !something && !/\b(empty|nobody|no one|gone|alone|silent|quiet|missing)\b/i.test(lt0)) out.push(`${tag}: an empty shot (nobody and nothing the line names)`);
    for (const p of r.people ?? []) if (X.castOf[p.spot] && p.spot !== p.id) out.push(`${tag}: ${p.id} stands on ${p.spot}'s own spot`);
    // THE PRESS happens at the button (the hand on it): in the control room, on the button's spot
    if (r.place === "control_room" && (r.people ?? []).some((p) => p.pose === "press" && p.spot !== "at_red")) out.push(`${tag}: the press is not at the red button (spot at_red)`);
    if (i > 0 && camOf(r).shot === "close" && camOf(R[i - 1]).shot === "close") out.push(`${tag}: two close shots in a row`);
    for (const o of r.objects ?? []) { const O = X.OBJS.find((q) => q.id === o.id); if (O && ["hand", "head", "back", "face", "feet"].includes(o.at) && !X.catIds.prop.has(O.rid) && O.resolve !== "build") out.push(`${tag}: ${o.id} (${O.rid}) at ${o.at}: only a library prop is carried or worn`); }
    const lt = X.script.lines[r.line - 1]?.text ?? "";
    out.push(...facingProblems({ people: (r.people ?? []).map((p) => ({ id: p.id, facing: p.facing === "camera" ? "camera" : p.facing ? { to: p.facing } : undefined })) }, { lineText: lt, named: (r.people ?? []).map((p) => p.id) }).filter((x) => !/is not in/.test(x)).map((x) => `${tag}: ${x}`));
  });
  return out;
}

/** PORT EXCEPTION to THE ENDING rule: a final line whose action happens at a place's object ("I pressed it": the hand on
 * the red button, on its own tested camera) is the ending's big moment; the ending rule does not move it to a wide */
export function endingExempt(p, R) {
  const i = (Number((p.match(/^row (\d+)/) ?? [])[1]) || 0) - 1;
  return /an ending row must be the biggest picture/.test(p) && i >= 0 && (R[i]?.people ?? []).some((q) => q.pose === "press" && q.spot === "at_red");
}
const rowNo = (p) => Number((p.match(/^row (\d+)/) ?? [])[1]) || null;
const lineNo = (p) => Number((p.match(/^line (\d+)/) ?? [])[1]) || null;

export function repairRows(rows0, check, X) {
  let R = JSON.parse(JSON.stringify(rows0));
  const log = [], simplified = [];
  const S = (pid) => X.loadPlace(X.places[pid]);
  const cams = (pid) => Object.entries(S(pid)?.cameras ?? {}).filter(([k]) => !(pid === X.plan.town && X.blocked.has(k)) && !X.camBad?.(pid, k));
  const camBy = (pid, want, exclude = []) => { const L = cams(pid).filter(([k]) => !exclude.includes(k)); return (L.find(([, c]) => c.shot === want) ?? L.find(([, c]) => c.shot === "medium") ?? L[0] ?? [null])[0]; };
  const placeFor = (line) => X.sceneOf(line).place;
  // people onto the camera's tested spots; a spot named after a cast member (the Mayor's "mayor" behind the console) is theirs
  const fitPeople = (r) => { const c = S(r.place)?.cameras?.[r.cam]; if (!c) return; const sp = c.people ?? []; r.people = (r.people ?? []).slice(0, Math.min(2, sp.length)).map((p, j) => ({ ...p, spot: sp[j], ...(X.castOf[sp[j]] && sp[j] !== p.id && !(r.people ?? []).some((q) => q.id === sp[j]) ? { id: sp[j], pose: "lean_in_villain", face: "smug" } : {}) })); };
  const giveMove = (p) => { if (!X.C.moves?.includes(p.pose)) p.pose = MOVE_FOR_FACE[p.face] ?? "head_tilt"; };
  const entCam = (pid) => (cams(pid).find(([, c]) => c.reveal === "low") ?? cams(pid).find(([, c]) => c.creature) ?? [null])[0];
  const lastLine = X.script.lines.length;
  const safeRow = (line, from_word = 0) => {
    // the last lines are the ending: the biggest picture (a wide / low camera), with an action
    const pid = placeFor(line), end = line >= lastLine - 1, low = end ? cams(pid).find(([, c]) => (c.shot === "low" || c.shot === "wide") && (c.people ?? []).length) : null;
    const cam = low ? low[0] : camBy(pid, "medium");
    const c = S(pid).cameras[cam], main = X.OBJS.find((o) => o.main && ["object", "worn"].includes(o.kind) && o.via === "object");
    const r = { line, from_word, place: pid, cam, people: c?.people?.length ? [{ id: "me", spot: c.people[0], pose: end ? "look_up_slowly" : "head_tilt", face: end ? "scared" : "neutral", facing: "camera" }] : [] };
    if (main && r.people.length && (X.catIds.prop.has(main.rid) || main.resolve === "build") && (main.attach === "hand" || main.attach === "head")) r.objects = [{ id: main.id, at: main.attach, who: "me" }];
    return r;
  };
  for (let pass = 0; pass < 8; pass++) {
    if (pass === 4) simplify();   // the rows the first passes could not fix -> safe shots, then the passes again
    const probs = check(R);
    if (!probs.length) break;
    let changed = 0;
    for (const p of probs) {
      const i = rowNo(p) ? rowNo(p) - 1 : null, r = i != null ? R[i] : null;
      const fix = (what) => { log.push(`${p.slice(0, 90)} -> ${what}`); changed++; };
      if (/^row 1 must be line 1 on an aerial/.test(p)) { R.unshift({ line: 1, from_word: 0, place: X.plan.town, cam: X.OPEN_CAM ?? X.townAerials[0], people: [] }); fix("an opening aerial added"); continue; }
      if (/^row 2 must be line 1 again/.test(p)) { const sr = safeRow(1, 3); sr.place = X.plan.town; sr.cam = camBy(X.plan.town, "medium"); fitPeople(sr); R.splice(1, 0, sr); fix("the narrator added on line 1"); continue; }
      if (/^row 1: the aerial .* aerials that do: ([\w, ]+)/.test(p)) { const a = p.match(/aerials that do: ([\w]+)/)?.[1]; if (a && a !== "none") { R[0].cam = a; fix(`opening aerial ${a}`); } continue; }
      if (/^line (\d+) has no row/.test(p)) { const l = lineNo(p); const at = R.findIndex((x) => x.line > l); R.splice(at < 0 ? R.length : at, 0, safeRow(l)); fix("a safe row added"); continue; }
      if (/^only \d+ close-ups of the narrator/.test(p)) {
        // medium shots of the narrator (not next to a close-up, not the opening or the ending) become the place's close camera
        const want = Math.round(0.25 * R.length); let have = R.filter((y) => S(y.place)?.cameras?.[y.cam]?.shot === "close" && (y.people ?? []).some((q) => q.id === "me")).length;
        for (let j = 2; j < R.length - 2 && have < want; j++) {
          const y = R[j], sz = S(y.place)?.cameras?.[y.cam]?.shot, isClose = (z) => z && S(z.place)?.cameras?.[z.cam]?.shot === "close";
          if (sz !== "medium" || y.entity || y.crowd || isClose(R[j - 1]) || isClose(R[j + 1]) || !(y.people ?? []).some((q) => q.id === "me")) continue;
          const c = cams(y.place).find(([k, cc]) => cc.shot === "close" && (cc.people ?? []).length && k !== R[j - 1]?.cam && k !== R[j + 1]?.cam);
          if (!c) continue;
          const me = y.people.find((q) => q.id === "me");
          y.cam = c[0]; y.people = [{ ...me, spot: c[1].people[0] }]; have++; j++;
        }
        fix(`narrator close-ups now ${have} of ${R.length}`); continue;
      }
      if (/in the same (\w+) size as the shot before/.test(p) && r) {
        const sz = p.match(/the same (\w+) size/)[1], n = (r.people ?? []).length;
        const alt = cams(r.place).find(([k, c]) => c.shot !== sz && c.shot !== "top" && k !== R[i - 1]?.cam && k !== R[i + 1]?.cam && (c.people ?? []).length >= n && !c.opener && (!r.entity || c.creature));
        if (alt) { r.cam = alt[0]; fitPeople(r); fix(`camera ${alt[0]} (${alt[1].shot}) for a different size`); }
        continue;
      }
      if (/^camera (\w+) \/ (\w+) is used for/.test(p)) {
        // the overused camera: every other use moves to the least used camera of that set that frames the same people
        const [, pl, cm] = p.match(/^camera (\w+) \/ (\w+) is used/); let k = 0;
        R.forEach((y, j) => {
          if (y.place !== pl || y.cam !== cm || k++ % 2 === 0) return;
          const n = (y.people ?? []).length, cnt = (c) => R.filter((z) => z.place === pl && z.cam === c).length;
          const alt = cams(pl).filter(([kk, c]) => kk !== cm && kk !== R[j - 1]?.cam && kk !== R[j + 1]?.cam && (c.people ?? []).length >= n && !c.opener && (!y.entity || c.creature)).sort((a, b) => cnt(a[0]) - cnt(b[0]))[0];
          if (alt) { y.cam = alt[0]; fitPeople(y); }
        });
        fix(`spread ${pl}/${cm} over other cameras`); continue;
      }
      if (/the narrator on the same spot \((\w+)\)/.test(p) && r) {
        const n = Math.max(1, (r.people ?? []).length), alt = cams(r.place).find(([kk, c]) => kk !== r.cam && kk !== R[i - 1]?.cam && kk !== R[i + 1]?.cam && (c.people ?? []).length >= n && !(c.people ?? []).includes(p.match(/same spot \((\w+)\)/)[1]) && !c.opener);
        if (alt) { r.cam = alt[0]; fitPeople(r); fix(`the narrator moves to ${alt[1].people[0]} (${alt[0]})`); }
        continue;
      }
      if (/but no shot shows it \(grow\)/.test(p)) {
        const l = lineNo(p), mine = R.filter((y) => y.line === l), y = mine.at(-1); if (!y) continue;
        const shrink = /\b(shrink|shrinks|shrank|smaller)\b/i.test(X.script.lines[l - 1].text);
        const big = cams(y.place).find(([, c]) => (c.shot === "wide" || c.shot === "low") && (c.people ?? []).length);
        if (big) { y.cam = big[0]; fitPeople(y); }
        if (!(y.people ?? []).length) { const c = S(y.place).cameras[y.cam]; if (c?.people?.length) y.people = [{ id: "me", spot: c.people[0], pose: "look_up_slowly", face: "terrified", facing: "camera" }]; }
        if (y.people?.[0]) { y.people[0].grow = shrink ? [1, 0.5] : [1, 2.4]; fix(`grow on row of line ${l}`); }
        continue;
      }
      if (/^line (\d+): names .* \((\w+)\) but no shot shows them/.test(p)) {
        const l = lineNo(p), id = p.match(/\((\w+)\) but no shot/)[1], mine = R.map((y, k) => [y, k]).filter(([y]) => y.line === l);
        // a row of that line with a free spot on its camera, else that row on the place's two-shot with me
        let done = false;
        for (const [y] of mine) { const c = S(y.place)?.cameras?.[y.cam]; const free = (c?.people ?? []).find((sp) => !(y.people ?? []).some((q) => q.spot === sp)); if (free && (y.people ?? []).length < 2) { (y.people ??= []).push({ id, spot: free, pose: "point", face: "smug", facing: "me" }); done = true; break; } }
        if (!done && mine.length) { const [y] = mine.at(-1); const two = cams(y.place).find(([, c]) => (c.people ?? []).length >= 2 && c.shot !== "top"); if (two) { y.cam = two[0]; y.people = [{ id: "me", spot: two[1].people[0], pose: "back_away", face: "scared", facing: id }, { id, spot: two[1].people[1], pose: "point", face: "smug", facing: "me" }]; done = true; } }
        if (done) fix(`${id} shown`); continue;
      }
      if (r) {
        if (/stands on (\w+)'s own spot/.test(p)) { const owner = p.match(/stands on (\w+)'s own spot/)[1]; for (const q of r.people) if (q.spot === owner && q.id !== owner) Object.assign(q, { id: owner, pose: "lean_in_villain", face: "smug", facing: "camera" }); fix(`${owner} on their own spot`); continue; }
        if (/an empty shot/.test(p)) { const c = S(r.place)?.cameras?.[r.cam]; if (c?.people?.length) r.people = [{ id: "me", spot: c.people[0], pose: MOVE_FOR_FACE.neutral, face: "neutral", facing: "camera" }]; else { r.cam = camBy(r.place, "medium"); fitPeople(r); const c2 = S(r.place).cameras[r.cam]; if (c2?.people?.length) r.people = [{ id: "me", spot: c2.people[0], pose: "head_tilt", face: "neutral", facing: "camera" }]; } fix("the narrator in an empty shot"); continue; }
        if (/the press is not at the red button/.test(p)) { const C2 = S("control_room"); const cam = C2.cameras.press_side ? "press_side" : r.cam; r.cam = cam; r.people = [{ ...(r.people.find((q) => q.pose === "press") ?? { id: "me", face: "smug" }), spot: "at_red", pose: "press", facing: "camera" }]; r.states = { ...(r.states ?? {}), red: "pressed" }; fix("the press at the red button"); continue; }
        if (/has no camera/.test(p) || /'s scene is in/.test(p)) { const want = S(r.place)?.cameras?.[r.cam]?.shot ?? "medium"; if (/'s scene is in/.test(p)) r.place = placeFor(r.line); r.cam = camBy(r.place, want); fitPeople(r); fix(`camera ${r.cam}`); continue; }
        if (/people \(at most 2\)|two people on one spot|is tested with spots/.test(p)) { fitPeople(r); fix("people on the camera's spots"); continue; }
        if (/is not in the cast/.test(p)) { r.people = r.people.filter((q) => q.id === "me" || X.castOf[q.id]); fix("unknown person dropped"); continue; }
        if (/has no entity spot|cannot frame the|cannot show a giant|is not a giant/.test(p)) { const c = entCam(r.place); if (c) { r.cam = c; fitPeople(r); fix(`entity camera ${c}`); } else { delete r.entity; delete r.giant; fix("entity dropped (no entity camera here)"); } continue; }
        if (/must do a move/.test(p)) { for (const q of r.people) giveMove(q); fix("a move from the acting library"); continue; }
        if (/the scare/.test(p)) { delete r.scare; fix("scare dropped"); continue; }
        if (/hand_close needs/.test(p)) { r.cam = camBy(r.place, "medium"); fitPeople(r); fix("medium instead of the hand close"); continue; }
        if (/needs who = a person/.test(p)) { for (const o of r.objects ?? []) if (["head", "face", "hand", "back", "feet"].includes(o.at) && !r.people.some((q) => q.id === o.who)) { if (r.people[0]) o.who = r.people[0].id; else o.at = "ground"; } fix("object holder"); continue; }
        if (/only a library prop is carried or worn/.test(p)) { r.objects = (r.objects ?? []).filter((o) => { const O = X.OBJS.find((q) => q.id === o.id); return !(O && ["hand", "head", "back", "face", "feet"].includes(o.at) && !X.catIds.prop.has(O.rid) && O.resolve !== "build"); }); fix("a place object out of a hand"); continue; }
        if (/has no .* of its own|the big thing stands only in the town/.test(p)) {
          // a place's own object (a door, a button) cannot travel: it leaves this row; only a library prop goes to a hand
          r.objects = (r.objects ?? []).flatMap((o) => { if (o.at !== "place") return [o]; const O = X.OBJS.find((q) => q.id === o.id); const prop = O && X.catIds.prop.has(O.rid) && O.rid !== "big"; return prop && r.people[0] ? [{ ...o, at: "hand", who: r.people[0].id }] : []; });
          fix("place object kept to its place"); continue;
        }
        if (/does not show the ground/.test(p)) { for (const o of r.objects ?? []) if (o.at === "ground" && r.people[0]) { o.at = "hand"; o.who = r.people[0].id; } fix("object in a hand"); continue; }
        if (/cameras that do: ([\w, ]+)/.test(p)) {
          const seeing = p.match(/cameras that do: ([\w, ]+)/)[1].split(",").map((x) => x.trim()).filter((x) => x && x !== "none");
          if (!seeing.length) continue;
          // an ending row keeps its big camera: the object moves to another shot of the same line that can see it
          if (i >= R.length - 2) {
            const sib = R.map((y, k) => [y, k]).find(([y, k]) => k < R.length - 2 && y.line === r.line && y.place === r.place);
            const oid = (p.match(/^row \d+ \(line \d+\): camera \w+ does not see a (\w+)/) ?? [])[1];
            if (sib) {
              const [y, k] = sib, c = seeing.find((s0) => s0 !== R[k - 1]?.cam && s0 !== R[k + 1]?.cam) ?? seeing[0];
              y.cam = c; fitPeople(y);
              const moved = (r.objects ?? []).filter((o) => o.at === "place" && X.OBJS.find((q) => q.id === o.id)?.rid === oid);
              r.objects = (r.objects ?? []).filter((o) => !moved.includes(o)); y.objects = [...(y.objects ?? []), ...moved];
              const big = cams(r.place).find(([kk, cc]) => (["wide", "low", "top"].includes(cc.shot) || cc.reveal) && kk !== R[i - 1]?.cam && kk !== R[i + 1]?.cam);
              if (big) { r.cam = big[0]; fitPeople(r); }
              fix(`object moved to row ${k + 1} (camera ${c}); ending camera ${r.cam}`); continue;
            }
          }
          r.cam = seeing[0]; fitPeople(r); fix(`camera ${seeing[0]} (sees the object)`); continue;
        }
        if (/the same camera as the row before|two close shots in a row/.test(p)) {
          // a row locked to its camera (a state change like the press) keeps it: the row before changes instead
          const k0 = r.states && i > 0 ? i - 1 : i, x = R[k0], prev = R[k0 - 1]?.cam, next = R[k0 + 1]?.cam, n = x.people.length;
          const ok = (k, c) => k !== prev && k !== next && k !== x.cam && (c.people ?? []).length >= n && c.shot !== "top";
          const alt = cams(x.place).find(([k, c]) => ok(k, c) && c.shot !== "close") ?? cams(x.place).find(([k, c]) => ok(k, c) && R[k0 - 1] && S(R[k0 - 1].place)?.cameras?.[prev]?.shot !== "close");
          if (alt) { x.cam = alt[0]; fitPeople(x); fix(`row ${k0 + 1} camera ${alt[0]}`); } continue;
        }
        if (/an ending row must be the biggest picture/.test(p)) { const c = camBy(r.place, "wide", []) ; const low = cams(r.place).find(([, x]) => x.shot === "low" || x.reveal === "low"); r.cam = (low ?? [c])[0]; fitPeople(r); for (const q of r.people) giveMove(q); fix(`ending camera ${r.cam}`); continue; }
        if (/ends on someone just standing/.test(p)) { for (const q of r.people) q.pose = q.pose === "stand" || !q.pose ? "look_up_slowly" : q.pose; fix("an ending action"); continue; }
        if (/weather differs/.test(p)) { r.weather = X.sceneOf(r.line).weather; fix("the scene's weather"); continue; }
        if (/faces the camera, but the words say/.test(p)) { for (const q of r.people) if (q.facing === "camera") q.facing = r.people.find((o) => o.id !== q.id)?.id ?? (r.entity ? r.entity.id : "big"); fix("facing what the words look at"); continue; }
      }
      if (/^line (\d+).*show /.test(p)) {
        const l = lineNo(p), mine = R.map((x, k) => [x, k]).filter(([x]) => x.line === l);
        if (!mine.length) continue;
        const [x] = mine.at(-1);
        if (/row\.rain/.test(p)) { const k = (p.match(/row\.rain\.kind = ([\w:,]+)/) ?? [])[1]; x.rain = { kind: k && !k.startsWith("entity") ? k : X.C.rain_things[0].id, amount: 0.8, pile: 0.5, falling: true }; fix(`rain ${x.rain.kind}`); continue; }
        if (/\(row\.weather\)/.test(p)) { x.weather = (p.match(/the weather (\w+)/) ?? [])[1]; fix(`weather ${x.weather}`); continue; }
        // (owner 2026-11-27) the crowd does what the line says ("everybody waves" = waving), on the row that already has a crowd
        if (/row\.crowd/.test(p)) { const act = (p.match(/action "(\w+)"/) ?? [])[1] ?? "point", y = (mine.find(([q]) => q.crowd) ?? [x])[0]; y.crowd = { n: Math.max(6, y.crowd?.n ?? 0), action: act }; fix(`a crowd of ${y.crowd.n} (${act})`); continue; }
        if (/row\.entity|the entity|the animal/.test(p)) { const ent = X.plan.cast.find((c) => ["entity", "animal"].includes(c.kind) && p.includes(c.library)) ?? X.plan.cast.find((c) => ["entity", "animal"].includes(c.kind)); const c = entCam(x.place); if (ent && c) { x.cam = c; fitPeople(x); x.entity = { id: ent.id, state: "stand" }; fix(`entity ${ent.id} on ${c}`); } continue; }
        if (/the story object (\w+)/.test(p)) { const id = p.match(/the story object (\w+)/)[1], O = X.OBJS.find((o) => o.id === id); if (O) { (x.objects ??= []).push(O.attach === "place" ? { id, at: "place" } : x.people[0] && ["hand", "head", "back", "face"].includes(O.attach) ? { id, at: O.attach, who: x.people[0].id } : { id, at: "ground" }); fix(`object ${id}`); } continue; }
        // "I pressed it" in the control room: the hand on the button and the button going down in one shot (v2 satisfied())
        if (/the action "press"/.test(p) && X.plan.side_sets.includes("control_room")) { const C2 = S("control_room"); const cam = C2.cameras.press_side ? "press_side" : camBy("control_room", "medium"); Object.assign(x, { place: "control_room", cam, states: { ...(x.states ?? {}), red: "pressed" } }); x.people = [{ id: "me", spot: (C2.cameras[cam].people ?? [])[0] ?? "at_red", pose: "press", face: "smug", facing: "camera" }]; const rb = X.OBJS.find((o) => o.rid === "red"); if (rb) x.objects = [{ id: rb.id, at: "place", state: "pressed" }]; fix("the press at the red button"); continue; }
        if (/the action "(\w+)": a person with pose ([\w/]+)/.test(p)) { const ps = p.match(/pose ([\w/]+)/)[1].split("/"), mv = ps.find((m) => X.C.moves?.includes(m)) ?? ps[0]; if (x.people[0]) { x.people[0].pose = mv; fix(`pose ${mv}`); } else { const sr = safeRow(l, x.from_word ?? 0); sr.people[0].pose = mv; Object.assign(x, sr); fix(`a person doing ${mv}`); } continue; }
      }
      if (/^line (\d+): the .* is in a row but the line does not name it/.test(p)) { const l = lineNo(p); for (const x of R.filter((y) => y.line === l)) { delete x.entity; delete x.giant; } fix("creature taken out of a line that does not name it"); continue; }
      if (/has closed eyes/.test(p)) { const l = lineNo(p); for (const x of R.filter((y) => y.line === l)) for (const q of x.people) if (q.face === "sleepy") q.face = "neutral"; fix("eyes open"); continue; }
      if (/^the main story object (\w+) is in/.test(p)) {
        const id = p.match(/object (\w+)/)[1], O = X.OBJS.find((o) => o.id === id); if (!O) continue;
        const need = Math.ceil(R.length / 3) - R.filter((x) => (x.objects ?? []).some((o) => o.id === id)).length;
        let n = 0;
        for (const x of R) { if (n >= need) break; if ((x.objects ?? []).some((o) => o.id === id)) continue; if (O.attach === "place" && (X.camsSeeing(x.place, O.rid) ?? []).includes(x.cam)) { (x.objects ??= []).push({ id, at: "place" }); n++; } else if (x.people[0] && ["hand", "head", "back"].includes(O.attach)) { (x.objects ??= []).push({ id, at: O.attach, who: x.people[0].id }); n++; } }
        fix(`main object added to ${n} rows`); continue;
      }
      if (/stands facing the camera three shots/.test(p)) { const m = p.match(/rows (\d+)-(\d+)/); if (m) { const x = R[Number(m[2]) - 1]; const me = x?.people.find((q) => q.id === "me"); if (me) { me.pose = MOVE_FOR_FACE[me.face] ?? "head_tilt"; me.facing = x.people.find((q) => q.id !== "me")?.id ?? me.facing; } } fix("a pose for me"); continue; }
      if (/big shock faces/.test(p)) { let k = 0; for (const x of R) for (const q of x.people ?? []) if (SHOCK.includes(q.face) && ++k > 2) q.face = "scared"; fix("shock faces cut to 2"); continue; }
      if (/side \/ back shots/.test(p)) { let k = 0; for (const x of R) for (const q of x.people ?? []) if (q.facing === "away" && ++k > Math.round(0.15 * R.length)) q.facing = "camera"; fix("fewer backs"); continue; }
    }
    if (!changed && pass >= 4) break;
    if (!changed) pass = 3;   // jump to the simplify step
  }
  function simplify() {
    for (const p of check(R)) {
      const i = rowNo(p); if (!i || !R[i - 1] || i === 1) continue;
      const r = R[i - 1]; if (r._safe) continue;
      R[i - 1] = { ...safeRow(r.line, r.from_word ?? 0), ...(r.rain ? { rain: r.rain } : {}), ...(r.weather ? { weather: r.weather } : {}), _safe: true };
      simplified.push(`row ${i} (line ${r.line}): ${p.slice(0, 120)}`);
    }
  }
  // THE MOVING OPENER (owner 2026-11-26, 18 reference openings): row 1 flies down the street (street level, ~60%) or
  // over it (drone, ~40%), chosen per story; it is kept only if it passes every row-1 check (it shows where row 2 is)
  if (R[0] && R[0].line === 1 && !(R[0].people ?? []).length) {
    const h = [...X.script.lines.map((l) => l.text).join(" ")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const order = h % 10 < 6 ? ["street_fly", "drone_fly"] : ["drone_fly", "street_fly"];
    const before = check(R).filter((p) => /^row 1\b/.test(p)).length, keep = R[0].cam;
    for (const k of order) {
      if (!S(R[0].place)?.cameras?.[k]) continue;
      R[0].cam = k;
      const why = check(R).filter((p) => /^row 1\b/.test(p));
      if (why.length <= before) { log.push(`opening: ${k} (a moving opener)`); break; }
      log.push(`opening: ${k} not used (${why.join("; ").slice(0, 160)})`);
      R[0].cam = keep;
    }
  }
  R = R.map(({ _safe, ...r }) => r);
  return { rows: R, log, simplified };
}
