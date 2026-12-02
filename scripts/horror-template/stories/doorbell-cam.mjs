// RING TWICE: your doorbell camera at 3 AM. Twist: the porch clip was a recording; he is already at the back door.
export const story = {
  id: 'doorbell-cam',
  clock: '03:07',
  bed: 'house',
  voices: { 'ON THE INTERCOM': { villain: true, phone: true }, 'BEHIND YOU': { villain: true } },
  end: { title: 'RING TWICE', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'Someone is on your porch. Smiling into the camera.', shots: [
      { set: 'porch', o: { threat: 1, near: 0.85 }, zoom: [1.0, 1.3], at: [360, 560], feed: 'FRONT DOOR', glitch: true, sting: true },
    ] },
    { say: 'Three AM. Your doorbell app wakes you.', sfx: [['doorbell', 0.0, 0.35]], shots: [
      { set: 'bedPhone', o: { threat: 1 }, zoom: [1.0, 1.1], buzz: true },
      { set: 'bedPhone', o: { threat: 1 }, zoom: 2.4, at: [360, 300] },
    ] },
    { say: 'He doesn’t ring. He just stands there.', shots: [
      { set: 'porch', o: { threat: 1, near: 0.25 }, feed: 'FRONT DOOR' },
      { set: 'porch', o: { threat: 1, near: 0.25 }, zoom: 2.0, at: [360, 760], feed: 'FRONT DOOR' },
    ] },
    { say: 'Then he takes a step.', shots: [
      { set: 'porch', o: { threat: 1, near: [0.25, 0.5] }, feed: 'FRONT DOOR' },
    ] },
    { say: 'Another.', min: 1.3, shots: [
      { set: 'porch', o: { threat: 1, near: [0.5, 0.75] }, feed: 'FRONT DOOR', sting: 0.2 },
    ] },
    { say: 'You press Talk. You say the police are coming.', step: { title: 'DON’T OPEN THE DOOR', detail: 'Talk to him through the camera.' }, shots: [
      { set: 'bedPhone', o: { threat: 1 }, zoom: 1.7, at: [290, 940] },
      { set: 'porch', o: { threat: 1, near: 0.75 }, feed: 'FRONT DOOR' },
    ] },
    { say: 'Then I’d better be quick.', speaker: 'ON THE INTERCOM', sfx: [['crackle', 0, 0.3]], shots: [
      { set: 'porch', o: { threat: 1, near: [0.75, 0.95] }, zoom: [1.0, 1.4], at: [360, 520], feed: 'FRONT DOOR', shake: 3 },
    ] },
    { say: 'He walks out of the picture.', shots: [
      { set: 'porch', o: { threat: 0 }, feed: 'FRONT DOOR' },
    ] },
    { say: 'You check every camera.', step: { title: 'CHECK EVERY CAMERA', detail: 'Find out where he went.' }, shots: [
      { set: 'bedPhone', o: { threat: 0 }, zoom: [1.0, 1.15] },
      { set: 'bedPhone', o: { threat: 0 }, zoom: 2.2, at: [360, 900] },
    ] },
    { say: 'Front door. Empty.', shots: [{ set: 'porch', o: { threat: 0 }, feed: 'FRONT DOOR' }] },
    { say: 'Back garden. Empty.', shots: [{ set: 'gardenCam', o: { threat: 0 }, feed: 'GARDEN' }] },
    { say: 'Wait. The front door clip isn’t live.', shots: [
      { set: 'porch', o: { threat: 1, near: 0.25 }, feed: 'FRONT DOOR · RECORDED 02:56' },
    ] },
    { say: 'It’s from ten minutes ago.', shots: [
      { set: 'porch', o: { threat: 1, near: 0.25 }, zoom: 1.6, at: [360, 700], feed: 'FRONT DOOR · RECORDED 02:56' },
    ] },
    { say: 'You switch the garden camera to live.', shots: [
      { set: 'gardenCam', o: { threat: 1 }, feed: 'GARDEN', glitch: true, sting: true },
    ] },
    { say: 'He’s at your back door.', shots: [
      { set: 'gardenCam', o: { threat: 1 }, zoom: [1.5, 2.0], at: [610, 1040], feed: 'GARDEN' },
    ] },
    { say: 'And it’s open.', min: 1.5, sfx: [['creak', 0.1, 0.3]], shots: [
      { set: 'backDoor', o: { threat: 0, open: [0.15, 0.6] } },
    ] },
    { say: 'You never locked it.', shots: [
      { set: 'backDoor', o: { threat: 0, open: 0.6 }, zoom: [1.0, 1.3] },
    ] },
    { say: 'Nice camera.', speaker: 'BEHIND YOU', pause: 0.5, shots: [
      { set: 'bedPhone', o: { threat: 0 }, zoom: 1.05, shake: 6, glitch: true, sting: true },
    ] },
  ],
};
