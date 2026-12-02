// LAST STOP: alone on the last train. Twist: he's only in the reflection.
export const story = {
  id: 'last-train',
  clock: '00:12',
  bed: 'train',
  voices: { 'IN THE WINDOW': { villain: true } },
  end: { title: 'LAST STOP', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'Every time the lights go out, he gets closer.', shots: [
      { set: 'carriage', o: { threat: 1, near: 0.55, lights: [1, 0.15] }, glitch: true, sting: true },
    ] },
    { say: 'The last train home. Just you and him.', shots: [
      { set: 'carriage', o: { threat: 1, near: 0 } },
      { set: 'trainWindow', o: { threat: 0 } },
    ] },
    { say: 'He’s at the far end. Not moving.', shots: [
      { set: 'carriage', o: { threat: 1, near: 0 }, zoom: [1.6, 2.1], at: [360, 700] },
    ] },
    { say: 'The lights flicker.', min: 1.3, shots: [
      { set: 'carriage', o: { threat: 1, near: 0, lights: 0.1 } },
    ] },
    { say: 'Now he’s three rows closer.', shots: [
      { set: 'carriage', o: { threat: 1, near: 0.3 }, glitch: 0.2, sting: 0.2 },
    ] },
    { say: 'You stare at him. He doesn’t blink.', step: { title: 'DON’T LOOK AWAY', detail: 'He only moves in the dark.' }, shots: [
      { set: 'carriage', o: { threat: 1, near: 0.3 }, zoom: [1.5, 2.0], at: [370, 760] },
    ] },
    { say: 'The display says your stop is next.', sfx: [['traindoor', 0, 0.3]], shots: [
      { set: 'stopDisplay', o: { message: 'NEXT: ALDER VALE' } },
    ] },
    { say: 'Flicker.', min: 1.2, shots: [
      { set: 'carriage', o: { threat: 1, near: 0.3, lights: 0.1 } },
    ] },
    { say: 'Two rows.', shots: [
      { set: 'carriage', o: { threat: 1, near: 0.62 }, glitch: true, sting: true },
    ] },
    { say: 'You get up and walk to the doors.', sfx: [['footstep', 0.4, 0.16], ['footstep', 0.95, 0.16]], step: { title: 'GET OFF', detail: 'Don’t turn your back on him.' }, shots: [
      { set: 'connectingDoor', o: { threat: 0 } },
    ] },
    { say: 'Through the glass, the next carriage is empty.', shots: [
      { set: 'connectingDoor', o: { threat: 0 }, zoom: [1.6, 2.0], at: [360, 420] },
    ] },
    { say: 'You look back. His seat is empty too.', shots: [
      { set: 'carriage', o: { threat: 0 } },
    ] },
    { say: 'Then you see the window.', shots: [
      { set: 'trainWindow', o: { threat: 0 }, zoom: [1.0, 1.1] },
    ] },
    { say: 'He’s standing right behind you.', shots: [
      { set: 'trainWindow', o: { threat: 1 }, zoom: [1.0, 1.3], at: [420, 700], glitch: true, sting: true },
    ] },
    { say: 'You spin round. Nobody.', sfx: [['squeal', 0.2, 0.5]], shots: [
      { set: 'carriage', o: { threat: 0 }, shake: 8 },
    ] },
    { say: 'The display changes.', sfx: [['traindoor', 0, 0.3]], shots: [
      { set: 'stopDisplay', o: { message: 'LAST STOP: YOU' } },
    ] },
    { say: 'In the window, his hand is on your shoulder.', pause: 0.5, shots: [
      { set: 'trainWindow', o: { threat: 1 }, zoom: [1.3, 1.7], at: [380, 760], glitch: true, sting: true },
    ] },
    { say: 'This is your stop.', speaker: 'IN THE WINDOW', pause: 0.4, shots: [
      { set: 'trainWindow', o: { threat: 1 }, zoom: [2.0, 2.4], at: [470, 640], shake: 3 },
    ] },
  ],
};
