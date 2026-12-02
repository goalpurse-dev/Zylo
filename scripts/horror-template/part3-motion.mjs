// THE WITNESS · PART 3 (the finale): police on the way, he climbs back to your door, they catch him in the lobby, and
// a video from the flat across the courtyard shows he was not alone.
export const opening = {
  part: 3,
  fps: 24,
  duration: 46.5,
  blackout: 46.4,
  yourFloor: 4,
  etaLabel: 'POLICE ETA',
  phoneBuzz: [1.3, 2.4, 34.15],
  knocks: [{ time: 14.9, strength: 0.8 }, { time: 15.7, strength: 0.9 }, { time: 16.5, strength: 1 }],
  stings: [0.03, 18.3, 31.6, 41.4, 43.2],
  glitches: [[0.8, 0.95], [18.3, 18.62], [31.6, 31.95], [41.4, 41.78], [43.2, 43.36]],
  audio: {
    rainEnd: 0, rainGain: 0, heartbeat: [3.9, 25.9],
    sfx: [['hinge', 29.75, 0.25, 1.5], ['lightCut', 43.0, 0.3, 1]],
    steps: [[9.0, 11.5, 0.2], [11.6, 12.6, 0.14], [28.2, 29.5, 0.12]],
    siren: [[25.9, 33.5]],
  },
};

export const steps = [
  { number: 7, start: 3.95, end: 6.6, title: 'DON’T ANSWER', detail: 'Call the police instead.' },
  { number: 8, start: 21.7, end: 24.6, title: 'STAY SILENT', detail: 'Let him think you’re asleep.' },
];

export const shots = [
  [0, 'recapLook'], [0.4, 'recapDoor'], [0.8, 'recapPhone'],
  [1.2, 'guardRinging'], [3.95, 'entryClose'], [4.95, 'policeCall'], [6.2, 'policeConnected'],
  [9.0, 'stairs'], [11.6, 'landing'], [13.4, 'entry'], [15.4, 'entryClose'],
  [18.3, 'peephole'], [20.3, 'peephole'], [21.7, 'bolt'], [23.7, 'shadow'],
  [25.9, 'sirens'], [28.2, 'stepAway'], [29.7, 'arrest'], [31.6, 'lobbyFace'],
  [34.1, 'videoMsg'], [36.5, 'videoPlay'], [38.9, 'acrossFlat'], [41.4, 'acrossClose'], [43.2, 'finaleEnd'],
];

const recapText = { recapLook: 'HE SAW YOU', recapDoor: 'HE FOUND YOUR DOOR', recapPhone: 'HE HAS THE GUARD’S PHONE' };
const cameraFeeds = { stairs: 'STAIR CAM 02', landing: 'STAIR CAM 02', arrest: 'LOBBY CAM 01', lobbyFace: 'LOBBY CAM 01' };
const handheld = ['guardRinging', 'policeCall', 'policeConnected', 'videoMsg', 'bolt', 'sirens', 'entryClose'];

function ease(start, end, time) {
  const x = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

export function sampleMotion(time) {
  const [cut, shot] = shots.findLast(([start]) => time >= start);
  const local = time - cut;
  const walking = shot === 'stairs' || shot === 'landing';
  let impact = 0;
  for (const { time: strike, strength } of opening.knocks) {
    const age = time - strike;
    if (age >= 0 && age < 0.34) impact += strength * Math.exp(-age * 12) * Math.sin(age * 43);
  }
  return {
    shot, local, impact, boltLocked: true,
    cameraFeed: cameraFeeds[shot],
    hands: handheld.includes(shot),
    recap: recapText[shot],
    detail: false,
    shadow: shot === 'shadow',
    stride: walking ? Math.sin(local * Math.PI * 3.2) : 0,
    progress: ease(0, 2.4, local),
    hoodTilt: Math.sin(time * 2.1) * 0.025,
    floor: shot === 'stairs' ? 1 + Math.floor(ease(0.3, 2.4, local) * 2.99) : shot === 'landing' ? opening.yourFloor : undefined,
    fade: shot === 'finaleEnd' ? 1 : 0,
  };
}

export function sampleOverlays(time) {
  const countdown = time >= 8.0 && time < 29.7 ? Math.max(0, Math.ceil(40 - (time - 8.0))) : null;
  return {
    clock: '01:16',
    countdown,
    pulse: Math.round(120 + 30 * ease(9, 22, time) - 25 * ease(26, 31, time) + 4 * Math.sin(time * 0.7)),
    step: steps.find(({ start, end }) => time >= start && time < end) ?? null,
  };
}
