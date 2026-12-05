// NIGHTMARE WHEEL: the shared four-legged (quadruped) builder: Cerberus, Chupacabra, Kitsune, Baku ...
// Same joint names as the biped so IK / compile / sheets work unchanged:
//   legUR/legLR/footR = hind leg (near side), legUL.. = hind far, armUR/armLR/handR = front leg near, armUL.. = front far.
// Angles: legs 0 = straight down, + swings the foot back; torso + = the front dips; head + = nod down.
// Joints never show seams: every leg piece is a capsule in one colour, the shade sliver stops short of the joints.
import { S, capsule, ellipse, blob } from '../shapes.js';
import { limb, face } from './biped.mjs';

const K = (t, pose = {}, more = {}) => ({ t, pose, ...more });
const HOCK = { legUR: -16, legLR: 34, footR: -18, legUL: -16, legLL: 34, footL: -18 };
export const QUAD_LIMITS = {
  torso: [-40, 40], neck: [-50, 50], head: [-45, 45],
  armUR: [-70, 70], armUL: [-70, 70], armLR: [-90, 90], armLL: [-90, 90], handR: [-60, 60], handL: [-60, 60],
  legUR: [-70, 70], legUL: [-70, 70], legLR: [-90, 90], legLL: [-90, 90], footR: [-60, 60], footL: [-60, 60],
};

/**
 * spec: { dims:{ legH, bodyL, bodyH, legR, neckL, headR, headH, headY, w (front half-width) },
 *         parts:(view, d, h) => { part: shapes }, chains:(view, d) => [...], extras:(view, d) => {...} }
 */
export function quad(spec) {
  const d0 = { legH: 120, bodyL: 150, bodyH: 70, legR: 11, neckL: 40, headR: 30, headH: 26, headY: 10, w: 26, ...spec.dims };
  const d = { ...d0, legR: d0.legR * (spec.bulk ?? 1.25) }; // (owner 2026-12-05) sturdier legs
  const up = d.legH - d.bodyH * 0.15;
  const L1 = up * 0.52, L2 = up * 0.4, L3 = up * 0.08;
  const views = {};
  for (const view of spec.views ?? ['side', 'front', 'back']) {
    const side = view === 'side', back = view === 'back';
    const fx = (x) => (side ? x : 0);
    const parts = {
      pelvis: { pivot: [side ? -d.bodyL / 2 : 0, -d.legH], z: side ? 3 : back ? 4.5 : 1 },
      torso: { parent: 'pelvis', pivot: [0, 0], z: side ? 4 : back ? 4 : 3 },
      neck: { parent: 'torso', pivot: [fx(d.bodyL), -d.bodyH * 0.3], z: side ? 4.5 : back ? 2.5 : 4 },
      head: { parent: 'neck', pivot: [fx(d.neckL * 0.45), -d.neckL], z: side ? 6 : back ? 2 : 6 },
      legUR: { parent: 'pelvis', pivot: [side ? 4 : -d.w * 0.8, d.bodyH * 0.15], z: side ? 5 : back ? 5 : 2 },
      legLR: { parent: 'legUR', pivot: [0, L1], z: side ? 5 : back ? 5 : 2 },
      footR: { parent: 'legLR', pivot: [0, L2], z: side ? 5.05 : back ? 5.05 : 2.05 },
      legUL: { parent: 'pelvis', pivot: [side ? -4 : d.w * 0.8, d.bodyH * 0.15], z: side ? 0.6 : back ? 5 : 2 },
      legLL: { parent: 'legUL', pivot: [0, L1], z: side ? 0.6 : back ? 5 : 2 },
      footL: { parent: 'legLL', pivot: [0, L2], z: side ? 0.65 : back ? 5.05 : 2.05 },
      armUR: { parent: 'torso', pivot: [side ? d.bodyL - 6 : -d.w, d.bodyH * 0.15], z: side ? 5 : back ? 1 : 5 },
      armLR: { parent: 'armUR', pivot: [0, L1], z: side ? 5 : back ? 1 : 5 },
      handR: { parent: 'armLR', pivot: [0, L2], z: side ? 5.05 : back ? 1.05 : 5.05 },
      armUL: { parent: 'torso', pivot: [side ? d.bodyL - 14 : d.w, d.bodyH * 0.15], z: side ? 0.5 : back ? 1 : 5 },
      armLL: { parent: 'armUL', pivot: [0, L1], z: side ? 0.5 : back ? 1 : 5 },
      handL: { parent: 'armLL', pivot: [0, L2], z: side ? 0.55 : back ? 1.05 : 5.05 },
    };
    const far = (id) => side && id.endsWith('L');
    const paw = (fill) => [S(ellipse(side ? 4 : 0, L3, d.legR * 1.15, d.legR * 0.75), fill)];
    const def = {
      pelvis: side ? [S(ellipse(0, -2, d.bodyH * 0.55, d.bodyH * 0.5), 'fur')] : [S(ellipse(0, 0, d.w * 1.1, d.bodyH * 0.45), back ? 'fur' : 'fur.s')],
      torso: side ? [S(blob([[-18, -d.bodyH * 0.45], [d.bodyL * 0.5, -d.bodyH * 0.5], [d.bodyL + 14, -d.bodyH * 0.62], [d.bodyL + 22, d.bodyH * 0.1], [d.bodyL - 6, d.bodyH * 0.55], [d.bodyL * 0.45, d.bodyH * 0.34], [-18, d.bodyH * 0.32]], { tension: 0.6 }), 'fur'), S(blob([[0, d.bodyH * 0.1], [d.bodyL * 0.6, d.bodyH * 0.18], [d.bodyL + 10, d.bodyH * 0.1], [d.bodyL * 0.5, d.bodyH * 0.32], [0, d.bodyH * 0.28]], { tension: 0.6 }), 'belly')]
        : [S(ellipse(0, -d.bodyH * 0.15, d.w * 1.35, d.bodyH * 0.62), 'fur'), ...(back ? [] : [S(ellipse(0, d.bodyH * 0.05, d.w * 0.8, d.bodyH * 0.4), 'belly')])],
      neck: [S(capsule(0, 6, fx(d.neckL * 0.45), -d.neckL, d.legR * 1.9, d.legR * 1.5), 'fur')],
      head: [S(ellipse(0, -d.headY, d.headR, d.headH), 'fur')],
      legUR: limb(L1, d.legR * 1.25, d.legR, 'fur', { far: far('legUR') }), legLR: limb(L2, d.legR, d.legR * 0.85, 'fur', { far: far('legLR') }), footR: paw('fur'),
      legUL: limb(L1, d.legR * 1.25, d.legR, 'fur', { far: far('legUL') }), legLL: limb(L2, d.legR, d.legR * 0.85, 'fur', { far: far('legLL') }), footL: paw(side ? 'fur.s' : 'fur'),
      armUR: limb(L1, d.legR * 1.15, d.legR, 'fur', { far: false }), armLR: limb(L2, d.legR, d.legR * 0.85, 'fur'), handR: paw('fur'),
      armUL: limb(L1, d.legR * 1.15, d.legR, 'fur', { far: far('armUL') }), armLL: limb(L2, d.legR, d.legR * 0.85, 'fur', { far: far('armLL') }), handL: paw(side ? 'fur.s' : 'fur'),
    };
    const own = spec.parts?.(view, d, { side, back, far, L1, L2, L3 }) ?? {};
    for (const id of Object.keys(parts)) parts[id].shapes = own[id] !== undefined ? (own[id] ?? []) : def[id];
    for (const [id, p] of Object.entries(spec.extras?.(view, d, { side, back }) ?? {})) parts[id] = p;
    views[view] = { parts, sign: {}, slots: back ? {} : { eyes: { part: 'head', dz: 0.02 }, brows: { part: 'head', dz: 0.03 }, mouth: { part: 'head', dz: 0.02 } }, chains: spec.chains?.(view, d) ?? [] };
  }
  return {
    views, limits: { ...QUAD_LIMITS, ...spec.limits }, breathPart: 'torso', dims: d, quad: true,
    ik: { armUR: { lower: 'armLR', end: 'handR', bend: -1 }, legUR: { lower: 'legLR', end: 'footR', bend: 1 } },
  };
}

/** an animal face: eyes / brows / mouth swaps placed on the head (side: one eye near the snout) */
export function quadFace(d, style = {}) {
  return face({ ...d, headR: style.sideX ?? d.headR, headY: d.headY }, { eyeX: d.headR * 0.42, eyeY: d.headY + 4, browY: d.headY + 13, mouthY: d.headY - d.headH * 0.55, eyeW: 6.5, eyeH: 7, ...style });
}

/** the shared four-legged clips: every REQUIRED action + a few reactions; specials come from the character */
export function quadClips(m = {}) {
  const sp = m.speed ?? 1;
  const stride = (a, k = 1) => ({ armUR: a * k, armLR: -a * 0.6 * k, armUL: -a * k, armLL: a * 0.6 * k, legUR: -a * k, legLR: a * 0.7 * k, legUL: a * k, legLL: -a * 0.7 * k });
  return {
    idle: { dur: 2.6, loop: true, keys: [K(0, { ...HOCK, head: 0, neck: 0 }), K(0.5, { ...HOCK, head: 4, neck: -3 }, { root: [0, 1] }), K(1, { ...HOCK, head: 0, neck: 0 })] },
    move: { dur: 0.7 / sp, loop: true, keys: [K(0, stride(22)), K(0.25, { ...stride(0), torso: 1 }, { root: [0, -3] }), K(0.5, stride(-22)), K(0.75, { ...stride(0), torso: -1 }, { root: [0, -3] }), K(1, stride(22))] },
    run: { dur: 0.42 / sp, loop: true, keys: [K(0, { ...stride(38), torso: -4, head: -4 }), K(0.5, { ...stride(-38), torso: 4, head: 4 }, { root: [0, -12] }), K(1, { ...stride(38), torso: -4, head: -4 })] },
    reveal: { dur: 1.0, hold: true, keys: [K(0, { torso: 10, head: 20, legLR: 40, legLL: 40 }, { root: [0, 30], fx: { alpha: 0 } }), K(0.5, { torso: -6, head: -20 }, { root: [0, -6], swaps: { mouth: 'scream', eyes: 'glow' }, fx: { alpha: 1 } }), K(1, { head: -6 }, { swaps: { mouth: 'grin', eyes: 'glow' }, fx: { alpha: 1 } })] },
    attack: { dur: 0.8, keys: [K(0, {}), K(0.3, { torso: -6, legUR: 20, legUL: 20, legLR: -30, legLL: -30, head: -10 }, { root: [-10, 6], swaps: { mouth: 'grin', eyes: 'narrow' } }), K(0.55, { ...stride(30, 1.2), torso: 10, head: 14, neck: 20 }, { root: [40, -16], swaps: { mouth: 'scream', eyes: 'narrow' }, fx: { squash: 0.5 } }), K(1, { head: 4 }, { root: [26, 0] })] },
    grab: { dur: 0.7, hold: true, keys: [K(0, {}), K(0.5, { neck: 30, head: 20, torso: 8 }, { root: [18, 0], swaps: { mouth: 'scream' } }), K(1, { neck: 26, head: 14, torso: 6 }, { root: [18, 0], swaps: { mouth: 'closed', eyes: 'narrow' } })] },
    hurt: { dur: 0.6, keys: [K(0, {}), K(0.25, { head: -24, torso: -8, neck: -14 }, { root: [-16, 0], swaps: { eyes: 'closed', mouth: 'open' }, fx: { tremble: 0.6 } }), K(1, {})] },
    stunned: { dur: 1.6, loop: true, keys: [K(0, { head: 20, neck: 14 }, { swaps: { eyes: 'closed' } }), K(0.5, { head: 26, neck: 18, torso: 4 }, { root: [3, 2], swaps: { eyes: 'closed' } }), K(1, { head: 20, neck: 14 }, { swaps: { eyes: 'closed' } })] },
    defeat: { dur: 1.2, hold: true, keys: [K(0, {}), K(1, { legUR: -60, legLR: 80, legUL: -60, legLL: 80, armUR: -70, armLR: 80, armUL: -70, armLL: 80, head: 30, neck: 20 }, { root: [0, 46], swaps: { eyes: 'closed', mouth: 'closed' } })] },
    victory: { dur: 1.4, hold: true, keys: [K(0, {}), K(0.5, { head: -40, neck: -30, torso: -6 }, { swaps: { mouth: 'scream', eyes: 'narrow' } }), K(1, { head: -36, neck: -28, torso: -5 }, { swaps: { mouth: 'open', eyes: 'narrow' } })] },
    look_at: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { head: -10, neck: -6 }, { swaps: { eyes: 'wide' } })] },
    react_scared: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { torso: -8, head: 10, legUR: 20, legUL: 20, legLR: -40, legLL: -40 }, { root: [-14, 10], swaps: { eyes: 'wide', mouth: 'open' }, fx: { tremble: 0.5 } })] },
    react_angry: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { torso: 8, head: 18, neck: 18 }, { swaps: { eyes: 'narrow', brows: 'angry', mouth: 'grin' } })] },
    freeze: { dur: 1, hold: true, keys: [K(0, {}), K(1, { head: -4 }, { swaps: { eyes: 'wide' } })] },
    point: { dur: 0.6, hold: true, keys: [K(0, {}), K(1, { armUR: -40, armLR: 30, head: -6 })] },
    talk: { dur: 0.5, loop: true, keys: [K(0, {}, { swaps: { mouth: 'talkA' } }), K(0.5, {}, { swaps: { mouth: 'talkB' } }), K(1, {}, { swaps: { mouth: 'talkA' } })] },
    fall: { dur: 0.8, hold: true, keys: [K(0, {}), K(1, { legUR: -50, legLR: 70, legUL: -50, legLL: 70, armUR: -60, armLR: 70, armUL: -60, armLL: 70 }, { root: [0, 40], rot: 12, swaps: { eyes: 'closed' } })] },
    get_up: { dur: 0.8, keys: [K(0, { legUR: -50, legLR: 70, legUL: -50, legLL: 70, armUR: -60, armLR: 70, armUL: -60, armLL: 70 }, { root: [0, 40] }), K(1, {})] },
    crawl: { dur: 1.0, loop: true, keys: [K(0, { ...stride(14), torso: 4 }, { root: [0, 20] }), K(0.5, { ...stride(-14), torso: 4 }, { root: [0, 20] }), K(1, { ...stride(14), torso: 4 }, { root: [0, 20] })] },
  };
}
