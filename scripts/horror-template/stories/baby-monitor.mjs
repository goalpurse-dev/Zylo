// THE MONITOR: a voice on the baby monitor. Twist: there's a second camera, pointed at your seat on the sofa.
export const story = {
  id: 'baby-monitor',
  clock: '23:52',
  bed: 'nursery',
  voices: { 'ON THE MONITOR': { villain: true, phone: true } },
  end: { title: 'THE MONITOR', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'A man is whispering to the baby.', sfx: [['musicbox', 0.0, 0.25]], shots: [
      { set: 'nursery', o: { threat: 1, rock: [0, 2] }, zoom: [1.0, 1.25], at: [520, 700], feed: 'NURSERY CAM', glitch: true, sting: true },
    ] },
    { say: 'You’re babysitting. The parents are out till late.', shots: [
      { set: 'livingRoom', zoom: [1.0, 1.1], at: [300, 700] },
      { set: 'livingRoom', zoom: 1.8, at: [200, 420] },
    ] },
    { say: 'The baby monitor crackles.', sfx: [['crackle', 0.2, 0.4]], shots: [
      { set: 'livingRoom', zoom: [2.2, 2.9], at: [325, 975] },
    ] },
    { say: 'Shh. Stay quiet for me.', speaker: 'ON THE MONITOR', sfx: [['musicbox', 0.0, 0.2]], shots: [
      { set: 'nursery', o: { threat: 1, rock: [0, 3] }, feed: 'NURSERY CAM' },
    ] },
    { say: 'On the screen. A man. Rocking the cot.', shots: [
      { set: 'nursery', o: { threat: 1, rock: [1, 4] }, zoom: [1.3, 1.8], at: [560, 720], feed: 'NURSERY CAM' },
    ] },
    { say: 'You run to the alarm panel.', step: { title: 'DON’T GO UP ALONE', detail: 'Check the alarm first.' }, shots: [
      { set: 'alarmPanel', zoom: [1.0, 1.1] },
    ] },
    { say: 'Zone three. The nursery window is open.', sfx: [['tick', 0.1, 0.3], ['tick', 0.5, 0.3]], shots: [
      { set: 'alarmPanel', zoom: [1.6, 2.0], at: [360, 420] },
      { set: 'alarmPanel', zoom: 2.2, at: [400, 980] },
    ] },
    { say: 'You go up anyway.', sfx: [['footstep', 0.3, 0.2], ['footstep', 0.85, 0.22], ['footstep', 1.4, 0.24]], shots: [
      { set: 'nurseryDoor', o: { threat: 0, open: 0.15 }, zoom: [1.0, 1.15] },
    ] },
    { say: 'The door is open a crack.', shots: [
      { set: 'nurseryDoor', o: { threat: 0, open: [0.15, 0.3] }, zoom: 1.3, at: [300, 640] },
    ] },
    { say: 'Fingers. On the edge.', min: 1.6, shots: [
      { set: 'nurseryDoor', o: { threat: 1, open: 0.3 }, zoom: [1.6, 2.3], at: [270, 600], glitch: true, sting: true },
    ] },
    { say: 'You push it open.', sfx: [['creak', 0.1, 0.32]], shots: [
      { set: 'nurseryDoor', o: { threat: 0, open: [0.3, 1] } },
    ] },
    { say: 'The baby is asleep. Nobody else is there.', shots: [
      { set: 'nursery', o: { threat: 0 }, zoom: [1.2, 1.0], at: [360, 760] },
    ] },
    { say: 'You look at the monitor in your hand.', shots: [
      { set: 'nursery', o: { threat: 0 }, feed: 'NURSERY CAM' },
    ] },
    { say: 'Not that camera.', speaker: 'ON THE MONITOR', sfx: [['crackle', 0, 0.35]], shots: [
      { set: 'nursery', o: { threat: 0 }, feed: 'NURSERY CAM', shake: 5, glitch: 0.2 },
    ] },
    { say: 'There’s a second camera. Camera two.', step: { title: 'FIND CAMERA TWO', detail: 'You never set one up.' }, shots: [
      { set: 'livingRoom', o: { nv: 1 }, feed: 'CAMERA 2' },
    ] },
    { say: 'It shows the living room. Your seat on the sofa.', shots: [
      { set: 'livingRoom', o: { nv: 1 }, zoom: 1.4, at: [230, 760], feed: 'CAMERA 2' },
    ] },
    { say: 'He’s sitting in it. Waving at you.', pause: 0.5, shots: [
      { set: 'livingRoom', o: { nv: 1, threat: 1 }, zoom: [1.3, 1.8], at: [230, 760], feed: 'CAMERA 2', glitch: true, sting: true },
    ] },
  ],
};
