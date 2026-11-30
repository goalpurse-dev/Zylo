export const opening = {
  fps: 24,
  duration: 60,
  cuts: { closeup: 3.04, hallway: 5.57, checkWindow: 7.95, bedroom: 9.92, handle: 12.96, doorway: 15.63 },
  turn: { start: 3.07, end: 3.67 },
  stride: { end: 2.85, cycles: 2.2, distance: 134 },
  knocks: [
    { time: 7.18, strength: 0.79 },
    { time: 7.56, strength: 1 },
  ],
  handleTurn: { start: 13.78, latchClear: 14.61, release: 17.32, reset: 17.57 },
  doorOpens: { start: 15.04, end: 18.85 },
  stepBack: { start: 17.7, end: 18.67 },
  guardEta: { start: 29.7, seconds: 30 },
  phoneBuzz: [38.85, 53.65],
  doorBuzz: 48.2,
};

const laterShots = [
  [20.05, 'kitchen'], [23.86, 'call'], [26.65, 'callConnected'],
  [29.73, 'entry'], [32.18, 'bolt'], [34.62, 'bedroomWatch'],
  [38.79, 'floorText'], [43.65, 'bedroomWatch'], [48.14, 'entry'],
  [50.52, 'entryClose'], [53.62, 'guardText'], [58.0, 'entryClose'],
];

function smoothstep(start, end, time) {
  const progress = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

export function sampleMotion(time) {
  const { closeup, hallway, checkWindow, bedroom, handle, doorway } = opening.cuts;
  const stride = opening.stride;
  const travel = smoothstep(0, stride.end, time);
  const phase = Math.min(1, time / stride.end) * stride.cycles * Math.PI * 2;
  const gait = 1 - smoothstep(stride.end - 0.26, stride.end, time);
  const facing = smoothstep(opening.turn.start, opening.turn.end, time);
  const swing = Math.sin(phase);
  let impact = 0;
  for (const { time: strike, strength } of opening.knocks) {
    const age = time - strike;
    if (age >= 0 && age < 0.34) {
      impact += strength * Math.exp(-age * 12) * Math.sin(age * 43);
    }
  }
  const handleTurn = opening.handleTurn;
  const lever = smoothstep(handleTurn.start, handleTurn.latchClear, time)
    * (1 - smoothstep(handleTurn.release, handleTurn.reset, time));
  const latchClearance = smoothstep(handleTurn.latchClear, opening.doorOpens.start, time);
  const ajar = latchClearance * smoothstep(opening.doorOpens.start, opening.doorOpens.end, time);
  let shot = 'courtyard';
  if (time >= doorway) shot = 'doorway';
  else if (time >= handle) shot = 'handle';
  else if (time >= bedroom) shot = 'hallway';
  else if (time >= checkWindow) shot = 'checkWindow';
  else if (time >= hallway) shot = 'hallway';
  else if (time >= closeup) shot = 'closeup';
  const later = laterShots.findLast(([start]) => time >= start);
  if (later) [, shot] = later;
  return {
    shot,
    walker: {
      x: 353 + travel * stride.distance,
      bob: -Math.abs(swing) * 9 * gait,
      swing: swing * gait,
      tug: Math.cos(phase) * 12 * gait,
    },
    face: {
      facing,
      blink: 1 - Math.max(0, 1 - Math.abs(time - 4.2) / 0.09) * 0.95,
      breath: Math.sin((time - closeup) * 3.2) * 2,
    },
    door: {
      swing: 103 * ajar,
      panelFlex: impact * 6,
      handleAngle: lever * 0.53 + impact * 0.14,
      latchExtension: 1 - lever,
      shake: impact * 9,
    },
    retreat: smoothstep(opening.stepBack.start, opening.stepBack.end, time),
  };
}

export function sampleOverlays(time) {
  const minutes = 74 + Math.floor((36 + time) / 60);
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const { start, seconds } = opening.guardEta;
  const countdown = time < start ? null : Math.max(0, Math.ceil(seconds - (time - start)));
  const pulse = Math.round(76 + 28 * smoothstep(5, 15, time) + 35 * smoothstep(46, 58, time)
    + 7 * Math.sin(time * 0.38) * smoothstep(3, 10, time));
  return { clock, countdown, pulse };
}
