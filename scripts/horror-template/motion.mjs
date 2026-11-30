export const opening = {
  fps: 24,
  duration: 10,
  cuts: { closeup: 3.04, hallway: 5.57 },
  turn: { start: 3.07, end: 3.67 },
  stride: { end: 2.85, cycles: 2.2, distance: 134 },
  knocks: [
    { time: 7.18, strength: 0.79 },
    { time: 7.56, strength: 1 },
  ],
  doorOpens: { start: 7.84, end: 9.55 },
};

function smoothstep(start, end, time) {
  const progress = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

export function sampleMotion(time) {
  const { closeup, hallway } = opening.cuts;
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
  const ajar = smoothstep(opening.doorOpens.start, opening.doorOpens.end, time);
  return {
    shot: time < closeup ? 'courtyard' : time < hallway ? 'closeup' : 'hallway',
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
      swing: 34 * ajar + 40 * impact,
      gap: Math.max(0, 34 * ajar + 32 * impact),
      latch: impact * 14,
      shake: impact * 9,
    },
  };
}
