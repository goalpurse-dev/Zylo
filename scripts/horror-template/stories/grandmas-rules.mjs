// GRANDMA'S RULES (a "rules" story): house-sitting Grandma's house the week after her funeral. A note on the fridge in
// her handwriting, dated yesterday. Twist: the last rule is on the back.
const RULES = ['Rules (Mon 2nd)', '1. Never open the cellar door after midnight.', '2. If Grandma calls you from the garden, it isn’t her.', '3. Don’t look in the hall mirror in the dark.'];
const BACK = ['4. If you broke a rule,', 'I’m already inside.', '', 'Love, Grandma x'];
const ruleAt = (i) => [360, 305 + i * 132];

export const story = {
  id: 'grandmas-rules',
  clock: '23:58',
  bed: 'rain-house',
  voices: { GRANDMA: { voice: 'bf_emma', speed: 0.85, pitch: 0.92 }, 'IN THE CELLAR': { villain: true }, 'BEHIND YOU': { villain: true } },
  end: { title: 'GRANDMA’S RULES', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'Grandma is waving at you from the garden. She died last week.', shots: [
      { set: 'gardenWindow', o: { threat: 1, near: 0.55 }, zoom: [1.0, 1.15], at: [360, 760], glitch: true, sting: true },
      { set: 'gardenWindow', o: { threat: 1, near: 0.55 }, zoom: [2.4, 2.8], at: [360, 760] },
    ] },
    { say: 'You’re looking after her house until it’s sold.', shots: [
      { set: 'grandmaKitchen', zoom: [1.0, 1.08] },
      { set: 'grandmaKitchen', zoom: 1.8, at: [470, 420] },
    ] },
    { say: 'On the fridge, a note. In her handwriting.', shots: [
      { set: 'grandmaKitchen', zoom: [1.6, 2.4], at: [160, 630] },
    ] },
    { say: 'Dated yesterday.', min: 1.4, shots: [
      { set: 'rulesNote', o: { rules: RULES }, zoom: [1.3, 1.45], at: ruleAt(0), sting: 0.2 },
    ] },
    { say: 'Rule one. Never open the cellar door after midnight.', shots: [
      { set: 'rulesNote', o: { rules: RULES }, zoom: [1.2, 1.32], at: ruleAt(1) },
      { set: 'cellarDoor', zoom: [1.0, 1.15] },
    ] },
    { say: 'Rule two. If Grandma calls you from the garden, it isn’t her.', shots: [
      { set: 'rulesNote', o: { rules: RULES }, zoom: [1.2, 1.32], at: ruleAt(2) },
      { set: 'gardenWindow', o: { threat: 0 } },
    ] },
    { say: 'Rule three. Don’t look in the hall mirror in the dark.', shots: [
      { set: 'rulesNote', o: { rules: RULES }, zoom: [1.2, 1.32], at: ruleAt(3) },
      { set: 'hallMirror', o: { threat: 0, light: 1 } },
    ] },
    { say: 'Midnight. The kitchen clock stops.', sfx: [['tick', 0.1, 0.4], ['tick', 1.1, 0.4]], shots: [
      { set: 'grandmaKitchen', zoom: [2.6, 3.2], at: [400, 180] },
    ] },
    { say: 'Then, from the cellar. Knocking.', sfx: [['knock', 1.1, 0.7], ['knock', 1.6, 0.8], ['knock', 2.1, 0.9]], shots: [
      { set: 'cellarDoor', o: { knock: [0, 1] }, zoom: [1.1, 1.3] },
    ] },
    { say: 'Let me out, sweetheart.', speaker: 'IN THE CELLAR', shots: [
      { set: 'cellarDoor', o: { light: 1, knock: 0.4 }, zoom: [1.6, 2.1], at: [360, 1000] },
    ] },
    { say: 'You don’t open it.', step: { title: 'RULE 1', detail: 'Never open the cellar door after midnight.' }, shots: [
      { set: 'cellarDoor', o: { light: 1 }, zoom: 2.4, at: [480, 430] },
      { set: 'cellarDoor', o: { light: [1, 0] } },
    ] },
    { say: 'Then a voice from the garden.', shots: [
      { set: 'gardenWindow', o: { threat: 1, near: 0.15 } },
    ] },
    { say: 'Come outside, love. It’s only me.', speaker: 'GRANDMA', shots: [
      { set: 'gardenWindow', o: { threat: 1, near: [0.15, 0.4] }, zoom: [1.0, 1.3], at: [360, 760] },
    ] },
    { say: 'It isn’t her. You don’t go outside.', step: { title: 'RULE 2', detail: 'If Grandma calls from the garden, it isn’t her.' }, shots: [
      { set: 'gardenWindow', o: { threat: 1, near: [0.4, 0.75] }, glitch: true, sting: true },
    ] },
    { say: 'You back away into the hall.', sfx: [['softstep', 0.2, 0.3], ['softstep', 0.7, 0.3]], shots: [
      { set: 'hallMirror', o: { threat: 0, light: 0.6 } },
    ] },
    { say: 'The light goes out.', min: 1.3, sfx: [['zap', 0.1, 0.4]], shots: [
      { set: 'hallMirror', o: { threat: 0, light: [0.6, 0.05] } },
    ] },
    { say: 'Don’t look. You look.', step: { title: 'RULE 3', detail: 'Don’t look in the hall mirror in the dark.' }, shots: [
      { set: 'hallMirror', o: { threat: 1, light: 0.35 }, zoom: [1.0, 1.2], glitch: true, sting: true },
    ] },
    { say: 'She’s standing right behind you.', shots: [
      { set: 'hallMirror', o: { threat: 1, light: 0.35 }, zoom: [1.5, 2.0], at: [430, 560] },
    ] },
    { say: 'On the back of the note, one more rule.', shots: [
      { set: 'rulesNote', o: { rules: BACK, flip: 1 }, zoom: [1.0, 1.3], at: [360, 520] },
    ] },
    { say: 'Hello, sweetheart.', speaker: 'BEHIND YOU', pause: 0.4, shots: [
      { set: 'hallMirror', o: { threat: 1, light: 0.35 }, zoom: [2.2, 2.8], at: [430, 520], shake: 4 },
    ] },
  ],
};
