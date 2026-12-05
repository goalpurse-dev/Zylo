// BABA YAGA (savior): our own design from the Slavic folklore. A small bony crone with a long hooked nose, iron
// teeth, a patterned headscarf, layered peasant skirts; flies in a wooden mortar steering with a pestle and sweeps
// her tracks with a broom. Magic and riddles: she helps the polite; rude people get eaten.
import { S, ellipse, rrect, blob, stroke, poly, clip, skirt } from './kit.mjs';
import { biped, face, hands } from './biped.mjs';

export default function build() {
  const palette = { skin: '#c9a88a', scarf: '#8a2a2a', dots: '#e6c35c', top: '#4a5a3a', skirtA: '#5a4a6a', skirtB: '#7a5a3a', bottom: '#4a3a2a', shoe: '#2a1e16', hair: '#cfcac2', eye: '#efe6d6', iris: '#3a6a3a', mouth: '#2a1414', lip: '#8a6a5a', iron: '#8a939a', wood: '#7a5532', rim: '#d6e4ff' };
  const rig = biped({
    dims: { hip: 104, torso: 70, shoulder: 26, hipW: 11, neck: 4, headR: 30, headH: 33, headY: 30, armU: 44, armL: 42, legU: 50, legL: 48, limbR: 9, legR: 10 },
    views: ['front', 'side', 'back'],
    parts: (view, d, { side, back, sw }) => {
      const hy = -d.headY, T = d.torso;
      const scarf = side
        ? [S(blob([[-34, hy + 24], [-36, hy - 16], [-10, hy - 40], [20, hy - 34], [24, hy - 14], [4, hy - 22], [-14, hy + 6], [-16, hy + 34]], { tension: 0.6 }), 'scarf')]
        : [S(blob([[-38, hy + 30], [-36, hy - 16], [0, hy - 42], [36, hy - 16], [38, hy + 30], [24, hy - 8], [0, hy - 20], [-24, hy - 8]], { tension: 0.6 }), 'scarf'), ...[[-24, hy - 14], [-10, hy - 30], [10, hy - 30], [24, hy - 14]].map(([x, y]) => S(ellipse(x, y, 3, 3), 'dots'))];
      const head = back
        ? [S(ellipse(0, hy, d.headR + 6, d.headH + 4), 'scarf'), S(poly([[-12, hy + 30], [12, hy + 30], [0, hy + 60]]), 'scarf')]
        : side
          ? [S(ellipse(2, hy, d.headR * 0.9, d.headH), 'skin'), S(blob([[20, hy - 4], [46, hy + 18], [40, hy + 22], [22, hy + 12]], { tension: 0.4 }), 'skin'), S(blob([[4, hy + 18], [24, hy + 30], [10, hy + 32]]), 'skin.s'), ...scarf]
          : [S(blob([[-30, hy + 2], [-26, hy + 30], [0, hy + 40], [26, hy + 30], [30, hy + 2]]), 'hair'), S(ellipse(0, hy, d.headR, d.headH), 'skin'), S(blob([[-3, hy - 4], [3, hy - 4], [8, hy + 18], [0, hy + 26], [-6, hy + 18]], { tension: 0.5 }), 'skin.s'), ...[[-18, hy + 10], [18, hy + 10], [-12, hy - 16]].map(([x, y]) => S(stroke([[x - 5, y], [x + 5, y + 1]], 1.4, 1.4), 'skin.s')), ...scarf];
      const torso = side
        ? [S(blob([[-14, 14], [-18, -T + 16], [-8, -T + 2], [10, -T + 4], [16, -T + 26], [14, 14]]), 'top')]
        : [S(blob([[-sw - 2, 14], [-sw - 4, -T + 12], [-sw + 6, -T], [sw - 6, -T], [sw + 4, -T + 12], [sw + 2, 14]], { tension: 0.6 }), 'top'), S(blob([[-sw, -T + 14], [0, -T + 30], [sw, -T + 14], [sw, -T + 4], [-sw, -T + 4]]), 'scarf')];
      const skirts = [...skirt(d, side, 'skirtB', { w: 36, len: d.hip - 6, folds: 2, flare: 1.1 }), ...skirt(d, side, 'skirtA', { w: 32, len: d.hip - 26, folds: 2, hem: 'dots' })];
      const boot = (fill) => (side ? [S(blob([[-8, -12], [10, -12], [20, 2], [16, 8], [-8, 8]], { tension: 0.4 }), fill)] : [S(rrect(-10, -10, 20, 18, 7), fill)]);
      return { head, torso, pelvis: skirts, legUR: [], legUL: [], footR: boot('shoe'), footL: boot('shoe') };
    },
  });
  const swaps = { ...face(rig.dims, { eyeX: 12, eyeW: 5.5, eyeH: 5, iris: 0.7, browY: rig.dims.headY + 9, mouthY: rig.dims.headY - 24, browFill: 'hair', glow: '#9dff8a', lid: 'skin.s' }), hand: hands('skin', { nails: '#7a6a5a' }) };
  // iron teeth in the grin and the scream
  const ty = -rig.dims.headY + 24;
  swaps.mouth.grin = { front: [S(blob([[-14, ty - 2], [14, ty - 2], [8, ty + 8], [-8, ty + 8]], { tension: 0.5 }), 'mouth'), ...[-9, -3, 3, 9].map((x) => S(rrect(x - 2.2, ty - 2, 4.4, 5, 1), 'iron'))], side: [S(blob([[14, ty], [28, ty], [24, ty + 8], [16, ty + 7]]), 'mouth'), S(rrect(18, ty, 4, 4, 1), 'iron'), S(rrect(23, ty, 4, 4, 1), 'iron')] };
  // the mortar she flies in (a swap slot on the pelvis: none / on)
  rig.views.front.slots.mortar = { part: 'pelvis', dz: 4 }; rig.views.side.slots.mortar = { part: 'pelvis', dz: 4 }; rig.views.back.slots.mortar = { part: 'pelvis', dz: 4 };
  const mortarShapes = [S(blob([[-46, -20], [46, -20], [38, 60], [-38, 60]], { tension: 0.3 }), 'wood'), S(ellipse(0, -20, 46, 9), 'wood.s'), S(rrect(-38, 10, 76, 5), 'wood.s'), S(rrect(-36, 34, 72, 5), 'wood.s')];
  swaps.mortar = { none: { front: [] }, on: { front: mortarShapes, side: mortarShapes, back: mortarShapes } };
  const hunch = { torso: 12, head: -6 };
  const actions = {
    idle: clip(2.6, [[0, hunch], [0.5, { ...hunch, head: -2 }, { root: [0, 2] }], [1, hunch]], { loop: true }),
    mortar_fly: clip(1.6, [[0, { ...hunch, armUR: 60, armLR: 40 }, { root: [0, -40], swaps: { mortar: 'on', holdR: 'pestle', handR: 'grip', mouth: 'grin' } }], [0.5, { ...hunch, armUR: 70, armLR: 30 }, { root: [0, -70], swaps: { mortar: 'on', holdR: 'pestle', handR: 'grip', mouth: 'grin' } }], [1, { ...hunch, armUR: 60, armLR: 40 }, { root: [0, -40], swaps: { mortar: 'on', holdR: 'pestle', handR: 'grip', mouth: 'grin' } }]], { loop: true }),
    broom_sweep: clip(1.2, [[0, { torso: 24, armUR: 40, armLR: 40, armUL: 30, armLL: 50 }, { swaps: { holdR: 'broom', handR: 'grip' } }], [0.5, { torso: 26, armUR: 10, armLR: 30, armUL: 0, armLL: 40 }, { swaps: { holdR: 'broom', handR: 'grip' } }], [1, { torso: 24, armUR: 40, armLR: 40, armUL: 30, armLL: 50 }, { swaps: { holdR: 'broom', handR: 'grip' } }]], { loop: true }),
    cackle: clip(1.2, [[0, hunch], [0.3, { torso: -8, head: -18, armUR: 30, armUL: 30, armLR: 80, armLL: 80 }, { swaps: { mouth: 'grin', eyes: 'closed' }, fx: { tremble: 0.5 } }], [1, { torso: -6, head: -14, armUR: 26, armUL: 26, armLR: 80, armLL: 80 }, { swaps: { mouth: 'grin', eyes: 'narrow' }, fx: { tremble: 0.3 } }]], { hold: true }),
    riddle: clip(1.4, [[0, hunch], [0.4, { ...hunch, armUR: 80, armLR: 60, head: 8 }, { swaps: { handR: 'point', mouth: 'talkA', eyes: 'narrow', brows: 'raised' } }], [0.7, { ...hunch, armUR: 84, armLR: 56, head: 10 }, { swaps: { handR: 'point', mouth: 'talkB', eyes: 'narrow', brows: 'raised' } }], [1, { ...hunch, armUR: 80, armLR: 60, head: 8 }, { swaps: { handR: 'point', mouth: 'grin', eyes: 'narrow', brows: 'raised' } }]], { hold: true }),
    hut_stomp: clip(0.9, [[0, hunch], [0.4, { ...hunch, legUR: 60, legLR: 60 }, { root: [0, -10] }], [0.6, { ...hunch, legUR: 0, legLR: 0, armUR: 40, armUL: 40 }, { fx: { squash: 0.8, shake: 1 } }], [1, hunch]]),
    attack: clip(0.8, [[0, hunch, { swaps: { holdR: 'pestle', handR: 'grip' } }], [0.4, { ...hunch, armUR: 160, armLR: 20 }, { swaps: { holdR: 'pestle', handR: 'grip', mouth: 'grin' } }], [0.65, { torso: 30, armUR: 60, armLR: 10 }, { root: [20, 0], swaps: { holdR: 'pestle', handR: 'grip', mouth: 'scream' }, fx: { squash: 0.4 } }], [1, { torso: 16, armUR: 40 }, { root: [14, 0], swaps: { holdR: 'pestle', handR: 'grip' } }]]),
  };
  actions.signature_ability = actions.riddle;
  return {
    id: 'baba_yaga', name: 'Baba Yaga', role: 'savior', palette, seed: 103, rig, swaps, actions,
    defaultSwaps: { eyes: 'open', mouth: 'closed', brows: 'calm', handR: 'open', handL: 'open', mortar: 'none' },
    scale: { height: 0.82, ground: 0, shadow: 44 },
    motion: { gait: 'biped', speed: 85, weight: 0.4, smoothness: 0.9, tics: [{ action: 'cackle', every: 7, dur: 0.6 }], secondary: ['skirts sway'] },
    lore: {
      rule: 'She helps the polite; rude people get eaten.', powers: ['flies in a mortar', 'riddles that bind', 'spills seeds that must be counted'],
      weakness: 'Rudeness turns her against you.', limits: ['you must be polite and answer her riddle'], sounds: ['a cackle', 'wood scraping', 'a broom sweeping'],
      tags: ['riddle', 'forest', 'flight', 'counting'], power_tags: ['riddle', 'forest', 'flight', 'counting', 'seeds'],
    },
    card: { rarity: 'rare', power: 59, pose: 'cackle' },
    sheetPoses: [['mortar_fly', 'side', 0.3], ['broom_sweep', 'side', 0.3], ['cackle', 'front'], ['riddle', 'front', 0.6], ['hut_stomp', 'front', 0.6], ['attack', 'side', 0.4], ['move', 'side', 0.2], ['reveal', 'front'], ['grab', 'side'], ['hurt', 'front', 0.25], ['victory', 'front'], ['defeat', 'front']],
  };
}
