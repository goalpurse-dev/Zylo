// UNDER: someone is under your bed. Twist: Mum's text is wrong (the voice downstairs isn't her).
// A beat = one spoken line + the shots under it. Shot: set (sets.js), o (set options: [a, b] eases across the shot,
// [[x, y], [x, y]] moves a point), zoom ([a, b] or a number), at (the point the camera centres on), w (share of the beat).
const torch = (a, b = a) => [a, b];

export const story = {
  id: 'under-the-bed',
  clock: '00:41',
  bed: 'rain-house',
  voices: { DOWNSTAIRS: { voice: 'bf_emma', speed: 0.92, pitch: 0.94 }, 'UNDER THE BED': { villain: true }, 'BEHIND YOU': { villain: true } },
  end: { title: 'UNDER', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'There’s a man under your bed.', shots: [
      { set: 'underBed', o: { threat: 1, torch: torch([340, 700]) }, zoom: [1.5, 1.9], at: [340, 720], glitch: true, sting: true },
    ] },
    { say: 'You’re home alone. Mum’s back at one.', shots: [
      { set: 'bedroom', o: { threat: 0 }, zoom: [1.0, 1.08], at: [400, 700] },
      { set: 'bedroom', o: { threat: 0 }, zoom: 1.9, at: [560, 300] },
      { set: 'bedroom', o: { threat: 0 }, phone: { title: 'Mum', status: 'Back at 1. Lock the door and go to bed x' } },
    ] },
    { say: 'Your phone slides off the bed.', sfx: [['knock', 0.9, 0.25]], shots: [
      { set: 'bedroom', o: { threat: 0 }, zoom: [1.6, 2.3], at: [470, 960] },
    ] },
    { say: 'You reach under with the torch.', shots: [
      { set: 'underBed', o: { threat: 0, torch: torch([150, 820], [300, 860]) } },
    ] },
    { say: 'A box. A shoe.', shots: [
      { set: 'underBed', o: { threat: 0, torch: torch([125, 800]) }, zoom: 1.4, at: [140, 820] },
      { set: 'underBed', o: { threat: 0, torch: torch([620, 880]) }, zoom: 1.4, at: [600, 880] },
    ] },
    { say: 'Then a face.', min: 1.6, sfx: [['breath', 0.0, 0.5]], shots: [
      { set: 'underBed', o: { threat: 1, torch: torch([440, 780], [340, 700]) }, zoom: [1.2, 1.7], at: [330, 700], glitch: true, sting: true },
    ] },
    { say: 'He’s smiling. He’s been there for days.', shots: [
      { set: 'underBed', o: { threat: 1, torch: torch([330, 700]) }, zoom: [2.3, 2.7], at: [330, 690] },
      { set: 'underBed', o: { threat: 1, torch: torch([430, 980]) }, zoom: 1.8, at: [430, 960] },
    ] },
    { say: 'Don’t tell Mum.', speaker: 'UNDER THE BED', shots: [
      { set: 'underBed', o: { threat: 1, torch: torch([330, 700]) }, zoom: [2.8, 3.2], at: [330, 700], shake: 3 },
    ] },
    { say: 'You don’t scream. You act like you saw nothing.', step: { title: 'DON’T SCREAM', detail: 'Act like you didn’t see him.' }, shots: [
      { set: 'bedroom', o: { threat: 1 }, zoom: 1.02 },
      { set: 'bedroom', o: { threat: 1 }, zoom: [2.6, 3.1], at: [485, 990] },
    ] },
    { say: 'You stand up. Slowly. Out to the landing.', shots: [
      { set: 'landing', o: { threat: 0 }, zoom: [1.0, 1.12], at: [360, 760] },
    ] },
    { say: 'Then the front door opens downstairs.', sfx: [['creak', 0.2, 0.3]], shots: [
      { set: 'landing', o: { threat: 0, below: [0, 1] }, zoom: [1.4, 1.8], at: [150, 1080] },
    ] },
    { say: 'I’m home, love!', speaker: 'DOWNSTAIRS', shots: [
      { set: 'landing', o: { threat: 0, below: 1 }, zoom: 1.25, at: [200, 1000] },
    ] },
    { say: 'Mum’s home early. You start down the stairs.', step: { title: 'GO TO HER', detail: 'Get out of the house together.' }, sfx: [['footstep', 1.2, 0.2], ['footstep', 1.75, 0.2]], shots: [
      { set: 'landing', o: { threat: 0, below: 1, shadow: [0, 0.6] }, zoom: [1.2, 1.7], at: [[260, 900], [140, 1080]] },
    ] },
    { say: 'Your phone buzzes. It’s Mum.', min: 2.4, shots: [
      { set: 'landing', o: { threat: 0, below: 1 }, zoom: 1.3, at: [200, 1000], notify: { from: 'Mum', text: 'Stuck in traffic. Home by 1. Are you in bed? x' } },
    ] },
    { say: 'She’s still in traffic.', shots: [
      { set: 'landing', o: { threat: 0, below: 1 }, zoom: 1.3, at: [200, 1000], notify: { from: 'Mum', text: 'Stuck in traffic. Home by 1. Are you in bed? x' } },
    ] },
    { say: 'So who just came in?', shots: [
      { set: 'landing', o: { threat: 0, below: 1, shadow: [0.6, 1] }, zoom: [1.3, 1.6], at: [140, 1000] },
    ] },
    { say: 'Come up, love.', speaker: 'DOWNSTAIRS', shots: [
      { set: 'landing', o: { threat: 0, below: 1, shadow: 1 }, zoom: [1.7, 2.2], at: [90, 900], shake: 4 },
    ] },
    { say: 'Behind you, your bedroom door creaks open.', sfx: [['creak', 0.1, 0.35]], pause: 0.6, shots: [
      { set: 'landing', o: { threat: 0 }, zoom: 1.1, at: [360, 700], w: 1 },
      { set: 'landing', o: { threat: 1 }, zoom: [1.3, 1.9], at: [560, 880], glitch: true, sting: true, w: 1.3 },
    ] },
    { say: 'Found you.', speaker: 'BEHIND YOU', pause: 0.4, shots: [
      { set: 'landing', o: { threat: 1 }, zoom: [2.6, 3.4], at: [560, 760], shake: 4 },
    ] },
  ],
};
