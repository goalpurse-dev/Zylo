// NIGHTMARE WHEEL: the shared humanoid (biped) builder. Every human-shaped character (you, Bloody Mary, Medusa, Näkki,
// Tonttu ...) is this skeleton with its own proportions, clothes, head and specials.
// Pose angle meaning is the same in every view (the view's `sign` map turns it into screen rotation):
//   arm upper +  = raise out to the side (front/back) / forward (side)      arm lower + = bend the elbow
//   leg upper +  = out to the side / forward                                   leg lower + = bend the knee
//   torso +      = lean forward (side) / to screen right (front)               head +     = tilt / nod down (side)
import { S, capsule, ellipse, rrect, blob, stroke, circle } from '../shapes.js';

export const JOINTS = ['pelvis', 'torso', 'neck', 'head', 'armUR', 'armLR', 'handR', 'armUL', 'armLL', 'handL', 'legUR', 'legLR', 'footR', 'legUL', 'legLL', 'footL'];

export const DIMS = { hip: 135, torso: 80, shoulder: 30, hipW: 12, neck: 6, headR: 37, headH: 40, headY: 36, armU: 48, armL: 44, legU: 62, legL: 58, limbR: 11, legR: 12 };

export const LIMITS = {
  torso: [-35, 60], neck: [-20, 25], head: [-35, 35],
  armUR: [-60, 175], armUL: [-60, 175], armLR: [-10, 150], armLL: [-10, 150], handR: [-50, 50], handL: [-50, 50],
  legUR: [-40, 110], legUL: [-40, 110], legLR: [-5, 150], legLL: [-5, 150], footR: [-40, 50], footL: [-40, 50],
};

// the view's screen-rotation sign per joint (see the header). R = the character's right.
const SIGN = {
  front: { armUR: 1, armLR: -1, handR: -1, armUL: -1, armLL: 1, handL: 1, legUR: 1, legLR: -1, footR: -1, legUL: -1, legLL: 1, footL: 1 },
  back: { armUR: -1, armLR: 1, handR: 1, armUL: 1, armLL: -1, handL: -1, legUR: -1, legLR: 1, footR: 1, legUL: 1, legLL: -1, footL: -1 },
  side: { armUR: -1, armLR: -1, handR: -1, armUL: -1, armLL: -1, handL: -1, legUR: -1, legLR: 1, footR: -1, legUL: -1, legLL: 1, footL: -1 },
};
SIGN.q3 = SIGN.front;

/** a limb piece with a flat shadow sliver on one side (no outlines: base + one shadow tone) */
export function limb(len, r1, r2, fill, { far = false, side = 1, shade = false } = {}) {
  const base = far ? `${fill}.s` : fill;
  const out = [S(capsule(0, 0, 0, len, r1, r2), base)];
  // no visible joint seams: the shadow sliver stops short of both joints, so where two pieces overlap both are the
  // same solid base colour (the rounded ends hide the pivot)
  if (shade && !far) out.push(S(capsule(r1 * 0.36 * side, len * 0.2, r2 * 0.36 * side, len * 0.8, r1 * 0.5, r2 * 0.5), `${fill}.s`));
  return out;
}

/**
 * build the views of a biped. spec: { dims, palette, parts: (view, d, helpers) => { [part]: shapes | null }, extras }
 * Parts the spec leaves out get plain defaults (top / bottom / shoe / skin palette keys).
 */
export function biped(spec) {
  const d0 = { ...DIMS, ...spec.dims };
  // (owner 2026-12-05) solid chunky bodies, not sticks: every biped gets thicker limbs and a slightly wider frame
  // (spec.bulk overrides; 1 = the old thin look). Shading is the whole-body edge light in the scene, not per-limb stripes.
  const bulk = spec.bulk ?? 1.4;
  const d = { ...d0, limbR: d0.limbR * bulk, legR: d0.legR * bulk, shoulder: d0.shoulder * (1 + (bulk - 1) * 0.3), hipW: d0.hipW * (1 + (bulk - 1) * 0.6) };
  const views = {};
  for (const view of spec.views ?? ['front', 'q3', 'side', 'back']) {
    const side = view === 'side';
    const back = view === 'back';
    const q3 = view === 'q3';
    const sw = side ? 3 : q3 ? d.shoulder * 0.86 : d.shoulder;
    const hw = side ? 2 : q3 ? d.hipW * 0.9 : d.hipW;
    // which arm/leg is nearer the camera (z): side faces +x, the right side is near; back: arms in front of the torso edge
    const nearR = side ? 1 : 0;
    const z = {
      legUL: side ? 0.6 : 1, legLL: side ? 0.6 : 1, footL: side ? 0.6 : 1.1,
      legUR: 2, legLR: 2, footR: 2.1, pelvis: 3, torso: 4, neck: back ? 5.5 : 3.6, head: 6,
      armUL: side ? 0.4 : q3 ? 3.5 : 5, armLL: side ? 0.4 : q3 ? 3.5 : 5, handL: side ? 0.45 : q3 ? 3.55 : 5.05,
      armUR: side ? 7 : 5, armLR: side ? 7 : 5, handR: side ? 7.05 : 5.05,
    };
    const far = (id) => (side && id.endsWith('L')) || (q3 && id.endsWith('L'));
    const sx = (s) => (back ? -s : s); // the character's right is screen-left in front, screen-right in back
    const parts = {
      pelvis: { parent: null, pivot: [0, -d.hip] },
      torso: { parent: 'pelvis', pivot: [0, -8] },
      neck: { parent: 'torso', pivot: [side ? 3 : 0, -d.torso] },
      head: { parent: 'neck', pivot: [0, -d.neck] },
      armUR: { parent: 'torso', pivot: [side ? 1 : sx(-sw), -d.torso + 8] },
      armLR: { parent: 'armUR', pivot: [0, d.armU] },
      handR: { parent: 'armLR', pivot: [0, d.armL] },
      armUL: { parent: 'torso', pivot: [side ? -1 : sx(sw), -d.torso + 8] },
      armLL: { parent: 'armUL', pivot: [0, d.armU] },
      handL: { parent: 'armLL', pivot: [0, d.armL] },
      legUR: { parent: 'pelvis', pivot: [side ? 2 : sx(-hw), 8] },
      legLR: { parent: 'legUR', pivot: [0, d.legU] },
      footR: { parent: 'legLR', pivot: [0, d.legL] },
      legUL: { parent: 'pelvis', pivot: [side ? -2 : sx(hw), 8] },
      legLL: { parent: 'legUL', pivot: [0, d.legU] },
      footL: { parent: 'legLL', pivot: [0, d.legL] },
    };
    for (const id of Object.keys(parts)) parts[id].z = z[id] ?? 4;
    // default shapes
    const def = {
      pelvis: side ? [S(rrect(-15, -14, 30, 28, 10), 'bottom')] : [S(rrect(-hw - 12, -14, (hw + 12) * 2, 28, 10), 'bottom')],
      torso: side
        ? [S(blob([[-16, 14], [-18, -d.torso + 10], [-6, -d.torso - 2], [14, -d.torso + 4], [20, -d.torso + 30], [18, 14]]), 'top'), S(blob([[-16, 14], [-18, -d.torso + 10], [-10, -d.torso + 2], [-6, 14]]), 'top.s')]
        : [S(blob([[-sw - 2, 14], [-sw - 4, -d.torso + 14], [-sw + 6, -d.torso], [sw - 6, -d.torso], [sw + 4, -d.torso + 14], [sw + 2, 14]], { tension: 0.6 }), 'top'),
          S(blob([[sx(sw * 0.35), 14], [sx(sw * 0.5), -d.torso + 4], [sx(sw - 6), -d.torso], [sx(sw + 4), -d.torso + 14], [sx(sw + 2), 14]], { tension: 0.6 }), 'top.s')],
      neck: [S(capsule(0, 4, 0, -d.neck - 4, 8, 8), 'skin.s')],
      head: [S(ellipse(0, -d.headY, side ? d.headR * 0.95 : d.headR, d.headH), 'skin')],
      armUR: limb(d.armU, d.limbR, d.limbR * 0.88, 'top', { far: far('armUR'), side: back ? -1 : 1 }),
      armLR: limb(d.armL, d.limbR * 0.88, d.limbR * 0.78, 'top', { far: far('armLR'), side: back ? -1 : 1 }),
      armUL: limb(d.armU, d.limbR, d.limbR * 0.88, 'top', { far: far('armUL'), side: back ? 1 : -1 }),
      armLL: limb(d.armL, d.limbR * 0.88, d.limbR * 0.78, 'top', { far: far('armLL'), side: back ? 1 : -1 }),
      legUR: limb(d.legU, d.legR, d.legR * 0.85, 'bottom', { far: far('legUR') }),
      legLR: limb(d.legL, d.legR * 0.85, d.legR * 0.7, 'bottom', { far: far('legLR') }),
      legUL: limb(d.legU, d.legR, d.legR * 0.85, 'bottom', { far: far('legUL'), side: -1 }),
      legLL: limb(d.legL, d.legR * 0.85, d.legR * 0.7, 'bottom', { far: far('legLL'), side: -1 }),
      footR: side ? [S(rrect(-8, -5, 26, 12, 6), 'shoe')] : [S(rrect(-10, -5, 20, 12, 6), 'shoe')],
      footL: side ? [S(rrect(-8, -5, 26, 12, 6), 'shoe.s')] : [S(rrect(-10, -5, 20, 12, 6), 'shoe')],
      handR: [], handL: [],
    };
    const own = spec.parts?.(view, d, { side, back, q3, far, sx, sw, hw }) ?? {};
    for (const id of Object.keys(parts)) parts[id].shapes = own[id] !== undefined ? (own[id] ?? []) : def[id];
    // extra parts (cloth, horns, sacks ...): { id: { parent, pivot, z, shapes } }
    for (const [id, p] of Object.entries(spec.extras?.(view, d, { side, back, q3, sx, sw }) ?? {})) parts[id] = p;
    views[view] = {
      parts,
      sign: SIGN[view] ?? SIGN.front,
      slots: back ? { handR: { part: 'handR' }, handL: { part: 'handL', mirror: !side } } : {
        eyes: { part: 'head', dz: 0.02 }, brows: { part: 'head', dz: 0.03 }, mouth: { part: 'head', dz: 0.02 },
        handR: { part: 'handR' }, handL: { part: 'handL', mirror: !side },
      },
      chains: spec.chains?.(view, d) ?? [],
    };
  }
  return {
    views,
    limits: { ...LIMITS, ...spec.limits },
    ik: { armUR: { lower: 'armLR', end: 'handR', bend: 1 }, armUL: { lower: 'armLL', end: 'handL', bend: -1 }, legUR: { lower: 'legLR', end: 'footR', bend: -1, flat: true }, legUL: { lower: 'legLL', end: 'footL', bend: -1, flat: true } },
    breathPart: 'torso',
    dims: d,
  };
}

// ---------------------------------------------------------------- the face + hands kit
/**
 * eyes / brows / mouth swaps for the front, q3 and side views of a head of this size.
 * style: { eyeX, eyeY, eyeW, eyeH, iris, browY, mouthY, white, irisFill, lid, browFill, mouthFill, noWhites }
 */
export function face(d, style = {}) {
  const st = { eyeX: 13, eyeY: d.headY + 1, eyeW: 7.5, eyeH: 9, iris: 0.62, browY: d.headY + 14, mouthY: d.headY - 22, white: 'eye', irisFill: 'iris', lid: 'skin.s', browFill: 'hair', mouthFill: 'mouth', ...style };
  const ys = -st.eyeY, yb = -st.browY, ym = -st.mouthY;
  const at = {
    front: [[-st.eyeX, 1], [st.eyeX, 1]],
    q3: [[-st.eyeX + 9, 0.8], [st.eyeX + 7, 1]],
    side: [[d.headR * 0.55, 0.9]],
  };
  const mouthX = { front: 0, q3: 8, side: d.headR * 0.62 };
  const per = (fn) => Object.fromEntries(Object.entries(at).map(([v, list]) => [v, list.flatMap(([x, k], i) => fn(x, k, i, v))]));
  const eye = (w, h, irisK, extra = {}) => per((x, k, i, v) => {
    const kw = v === 'side' ? 0.7 : k;
    const out = [];
    if (!st.noWhites) out.push(S(ellipse(x, ys, w * kw, h), st.white));
    if (irisK) {
      out.push(S(ellipse(x + (v === 'side' ? 1.5 : 0), ys + 1, w * irisK * kw, h * irisK * 0.92), st.irisFill, { pupil: true, ...(st.irisGlow ? { glow: true } : {}), ...extra }));
      if (!extra.glow && !st.irisGlow) out.push(S(circle(x + 1.6, ys - 1.6, 1.4), st.shine ?? '#ffffff', { pupil: true }));
    }
    return out;
  });
  const shut = (lift) => per((x, k, i, v) => [S(stroke([[x - st.eyeW * k, ys + lift], [x, ys + 2.5 + lift], [x + st.eyeW * k, ys + lift]], 2.4), st.lid)]);
  const brow = (inner, outer, dy = 0) => per((x, k, i, v) => {
    const dir = v === 'side' ? 1 : x < (v === 'q3' ? 4 : 0) ? 1 : -1; // inner end points to the nose
    return [S(stroke([[x - 7 * dir * k, yb + dy - outer], [x + 6 * dir * k, yb + dy - inner]], 3, 2.4), st.browFill)];
  });
  const m = (fn) => Object.fromEntries(Object.keys(at).map((v) => [v, fn(mouthX[v], v === 'side' ? 0.6 : v === 'q3' ? 0.85 : 1)]));
  const mouth = {
    closed: m((x, k) => [S(stroke([[x - 6 * k, ym], [x, ym + 0.8], [x + 6 * k, ym]], 2.4), 'lip')]),
    open: m((x, k) => [S(ellipse(x, ym + 2, 5.5 * k, 4.5), st.mouthFill)]),
    scream: m((x, k) => [S(ellipse(x, ym + 5, 7.5 * k, 10), st.mouthFill), S(rrect(x - 5 * k, ym - 4, 10 * k, 3, 1.5), '#f2ece2')]),
    grin: m((x, k) => [S(blob([[x - 12 * k, ym - 3], [x + 12 * k, ym - 3], [x + 7 * k, ym + 5], [x - 7 * k, ym + 5]], { tension: 0.5 }), st.mouthFill), S(rrect(x - 10 * k, ym - 3, 20 * k, 3.4, 1.6), '#f2ece2')]),
    smile: m((x, k) => [S(stroke([[x - 7 * k, ym - 2], [x, ym + 2.2], [x + 7 * k, ym - 2]], 2.6), 'lip')]),
    frown: m((x, k) => [S(stroke([[x - 6 * k, ym + 2], [x, ym - 1], [x + 6 * k, ym + 2]], 2.4), 'lip')]),
    talkA: m((x, k) => [S(ellipse(x, ym + 1, 5 * k, 2.8), st.mouthFill)]),
    talkB: m((x, k) => [S(ellipse(x, ym + 2, 6 * k, 5), st.mouthFill)]),
    talkC: m((x, k) => [S(ellipse(x, ym + 2, 4 * k, 6), st.mouthFill)]),
  };
  return {
    eyes: {
      open: eye(st.eyeW, st.eyeH, st.iris),
      wide: eye(st.eyeW * 1.15, st.eyeH * 1.22, st.iris * 0.62),
      narrow: eye(st.eyeW, st.eyeH * 0.45, st.iris * 1.2),
      closed: shut(0), blink: shut(0),
      glow: per((x, k, i, v) => [S(ellipse(x, ys, st.eyeW * (v === 'side' ? 0.7 : k), st.eyeH * 0.8), st.glow ?? '#fff3b0', { glow: true })]),
    },
    brows: { calm: brow(0, 0), worried: brow(5, -1), angry: brow(-4, 2), raised: brow(1, 1, -5) },
    mouth,
  };
}

/** hands (the right hand; the left is drawn mirrored). fill = palette key of the skin/glove */
export function hands(fill = 'skin', { nails = null, size = 1 } = {}) {
  const k = size;
  const finger = (x, len, r = 2.4, bend = 0) => S(stroke([[x * k, 9 * k], [(x + bend * 0.5) * k, (9 + len * 0.55) * k], [(x + bend) * k, (9 + len) * k]], r * 2 * k, r * 1.7 * k), fill);
  const palm = S(rrect(-7 * k, -2 * k, 14 * k, 14 * k, 5 * k), fill);
  const thumb = (bend = 0) => S(stroke([[5 * k, 3 * k], [9 * k, (7 + bend) * k], [10 * k, (11 + bend) * k]], 4.6 * k, 3.6 * k), fill);
  const tips = (pts) => (nails ? pts.map(([x, y]) => S(ellipse(x * k, y * k, 1.6 * k, 2.2 * k), nails)) : []);
  const set = (shapes) => ({ front: shapes, q3: shapes, side: shapes, back: shapes });
  return {
    open: set([palm, finger(-4.5, 9), finger(-1.5, 10.5), finger(1.5, 10), finger(4.5, 8.5), thumb(), ...tips([[-4.5, 18], [-1.5, 19.5], [1.5, 19], [4.5, 17.5]])]),
    fist: set([S(ellipse(0, 7 * k, 8.5 * k, 8.5 * k), fill), S(stroke([[-6 * k, 12 * k], [0, 13.5 * k], [6 * k, 12 * k]], 1.6 * k), `${fill}.s`), thumb(-2)]),
    point: set([S(ellipse(0, 7 * k, 8 * k, 8 * k), fill), finger(-3, 15, 2.6), thumb(-2), ...tips([[-3, 24]])]),
    claw: set([palm, finger(-6, 9, 2.3, -4), finger(-2, 10, 2.3, -1.5), finger(2, 10, 2.3, 1.5), finger(6, 8.5, 2.3, 4), thumb(3), ...tips([[-10, 18], [-3.5, 19], [3.5, 19], [10, 17.5]])]),
    grip: set([S(ellipse(0, 7 * k, 8.5 * k, 8.5 * k), fill), S(ellipse(0, 8 * k, 3.4 * k, 4.5 * k), `${fill}.s`), thumb(-1)]),
  };
}
