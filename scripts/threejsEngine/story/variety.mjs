// SHOT VARIETY (owner 2026-11-25): never the same camera setup twice in a row, at most 2 inserts of the same prop per
// video, and the angles vary (low / high / over the shoulder / from behind) toward the bible's shot-size mix.
// A shot: {cam: {loc, tgt, lens}, size, angle, prop}. Angle is measured from the camera when not given.
const sub = (a, b) => a.map((x, i) => x - b[i]);
const len = (a) => Math.hypot(...a);
/** the camera's angle class: low (looks up > 12 deg or lens below 1.2 m), high (looks down > 15 deg), else eye */
export function angleOf(cam) {
  const d = sub(cam.tgt, cam.loc), el = (Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180) / Math.PI;
  return cam.loc[2] < 1.2 || el > 12 ? "low" : el < -15 ? "high" : "eye";
}
/** two setups are "the same" when the lens is within 1.5 units, the view direction within 20 deg and the lens length
 * within 25% */
export function sameSetup(a, b) {
  const da = sub(a.tgt, a.loc), db = sub(b.tgt, b.loc);
  const cos = (da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) / (len(da) * len(db));
  return len(sub(a.loc, b.loc)) < 1.5 && Math.acos(Math.min(1, cos)) < (20 * Math.PI) / 180 && Math.abs(a.lens - b.lens) / Math.max(a.lens, b.lens) < 0.25;
}
export function varietyCheck(shots, bible) {
  const problems = [], props = {}, angles = {}, sizes = {};
  shots.forEach((s, i) => {
    const ang = s.angle ?? angleOf(s.cam);
    angles[ang] = (angles[ang] ?? 0) + 1;
    sizes[s.size] = (sizes[s.size] ?? 0) + 1;
    if (s.size === "insert" && s.prop) props[s.prop] = (props[s.prop] ?? 0) + 1;
    if (i && sameSetup(s.cam, shots[i - 1].cam)) problems.push(`shots ${i} and ${i + 1}: the same camera setup twice in a row`);
  });
  for (const [p, n] of Object.entries(props)) if (n > 2) problems.push(`${n} inserts of the same prop "${p}" (max 2)`);
  if (shots.length >= 6 && Object.keys(angles).length < 2) problems.push("one camera angle for the whole video");
  const pct = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round((100 * v) / shots.length)]));
  const target = bible?.shotSizeMixPct;
  if (target) for (const k of ["medium", "close", "wide", "insert"]) if (Math.abs((pct(sizes)[k] ?? 0) - target[k]) > 30) problems.push(`shot size "${k}" ${pct(sizes)[k] ?? 0}% (bible ${target[k]}%, allowed +-30 points in a short video)`);
  return { pass: !problems.length, problems, angles: pct(angles), sizes: pct(sizes), insertsPerProp: props };
}
