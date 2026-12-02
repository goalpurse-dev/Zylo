export const opening = {
  fps: 24,
  duration: 62.5,
  reveal: 5.52,
  blackout: 55.0,
  guardEta: { start: 29.7, seconds: 30 },
  phoneBuzz: [47.85, 59.65],
  knocks: [{ time: 43.20, strength: 0.79 }, { time: 43.67, strength: 1 }],
  stings: [0.24, 0.81, 5.52, 8.7, 40.12, 55, 61.0],
  glitches: [[0.81, 1.02], [5.52, 5.98], [9.3, 9.5], [40.12, 40.5], [57.48, 57.78], [61.0, 61.2]],
  yourFloor: 4,
};

export const steps = [
  { start: 7.07, end: 10.92, title: 'LEAVE THE LIGHT ON', detail: 'He saw you move. Don’t give away the flat.' },
  { start: 21.05, end: 24.62, title: 'CHECK THE DEADBOLT', detail: 'You hear the lobby door close below.' },
  { start: 46.92, end: 50.55, title: 'DON’T ANSWER', detail: 'Wait for the guard’s text.' },
];

const cameraFeeds = { lobby: 'LOBBY CAM 01', stairs: 'STAIR CAM 02', landing: 'STAIR CAM 02' };

const shots = [
  [0, 'hook'], [1.92, 'witness'], [5.52, 'look'], [7.05, 'curtain'], [8.7, 'tower'],
  [10.4, 'crossing'], [15.52, 'lobby'], [20.82, 'entry'], [22.64, 'bolt'],
  [24.65, 'call'], [26.83, 'callConnected'], [29.71, 'stairs'],
  [34.65, 'landing'], [37.82, 'entryClose'], [40.12, 'peephole'],
  [42.87, 'entry'], [45.14, 'entryClose'], [47.77, 'guardText'],
  [52.82, 'peephole'], [55.0, 'darkDoor'], [59.65, 'notify'], [61.0, 'nextCard'],
];

function ease(start, end, time) {
  const x = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

export function sampleMotion(time) {
  const [cut, shot] = shots.findLast(([start]) => time >= start);
  const local = time - cut;
  const walking = shot === 'crossing' || shot === 'lobby' || shot === 'stairs';
  const gait = walking ? Math.sin(local * Math.PI * 3.2) : 0;
  let impact = 0;
  for (const { time: strike, strength } of opening.knocks) {
    const age = time - strike;
    if (age >= 0 && age < 0.34) impact += strength * Math.exp(-age * 12) * Math.sin(age * 43);
  }
  return {
    shot,
    local,
    cameraFeed: cameraFeeds[shot],
    hands: ['witness', 'curtain', 'crossing', 'bolt', 'call', 'callConnected', 'guardText'].includes(shot)
      || (shot === 'entryClose' && time < 40.12),
    impact,
    boltLocked: true,
    collapse: shot === 'hook' ? ease(0.85, 1.6, time) : 1,
    looksUp: shot === 'witness' && local >= 1.55,
    floor: shot === 'stairs' ? 1 + Math.floor(ease(0.4, 4.6, local) * 2.99) : shot === 'landing' ? opening.yourFloor : undefined,
    scan: shot === 'tower' ? local : 0,
    stride: gait,
    progress: ease(0, shot === 'lobby' ? 3.8 : 4.65, local),
    hoodTilt: Math.sin(time * 2.1) * 0.025,
    snap: shot === 'hook' ? (local < 0.24 ? 0 : local < 0.81 ? 1 : 2) : 0,
    fade: shot === 'darkDoor' ? ease(0, 0.2, local) : shot === 'notify' || shot === 'nextCard' ? 1 : 0,
  };
}

export function sampleOverlays(time) {
  const minutes = 74 + Math.floor((36 + time) / 60);
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const { start, seconds } = opening.guardEta;
  const countdown = time < start ? null : Math.max(0, Math.ceil(seconds - (time - start)));
  const pulse = Math.round(88 + 19 * ease(5, 15, time) + 32 * ease(36, 57, time) + 5 * Math.sin(time * 0.39));
  const stepIndex = steps.findIndex(({ start: from, end }) => time >= from && time < end);
  const step = stepIndex < 0 ? null : { number: stepIndex + 1, ...steps[stepIndex] };
  return { clock, countdown, pulse, step };
}
