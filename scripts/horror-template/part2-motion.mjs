export const opening = {
  part: 2,
  fps: 24,
  duration: 45,
  blackout: 44.65,
  phoneBuzz: [2.35, 37.54, 39.05, 41.79, 43.26],
  knocks: [],
  stings: [0.03, 6.24, 13.51, 23.18, 28.65, 34.21, 41.68],
  glitches: [[0.42, 0.62], [23.18, 23.4], [28.65, 28.9], [36.36, 36.7], [41.68, 41.9]],
};

export const steps = [
  { number: 4, start: 1.2, end: 4.32, title: 'KEEP THE DOOR LOCKED', detail: 'The guard is still outside.' },
  { number: 5, start: 10.1, end: 13.38, title: 'CHECK BOTH FEEDS', detail: 'They’re heading for the same door.' },
  { number: 6, start: 15.5, end: 18.19, title: 'WARN THE GUARD', detail: 'There’s someone on the stairs.' },
];

export const shots = [
  [0, 'recapWitness'], [0.42, 'recapLook'], [0.83, 'recapDoor'],
  [1.2, 'bolt'], [2.35, 'gateText'], [4.35, 'stepAway'],
  [6.24, 'stairsDown'], [8.18, 'guardGateCall'], [9.64, 'guardArrives'],
  [11.45, 'stairsRush'], [13.51, 'guardListen'], [15.5, 'warnCall'],
  [17.78, 'guardListenTight'], [19.53, 'emptyStairs'], [21.38, 'feedSwitch'],
  [23.18, 'behindGuard'], [25.24, 'warnConnected'], [26.65, 'guardTurns'],
  [28.65, 'feedLost'], [30.07, 'callEnded'], [31.92, 'lobbyReturn'],
  [34.21, 'lobbyThreat'], [36.36, 'lobbyFace'], [37.54, 'guardRinging'],
  [39.35, 'bolt'], [41.68, 'killerPhone'], [43.5, 'partTwoEnd'],
];

export const insertCuts = [
  [3.25, 'gateText'], [5.18, 'stepAway'], [10.55, 'guardArrives'],
  [14.51, 'guardListen'], [24.25, 'behindGuard'], [32.95, 'lobbyReturn'],
  [35.28, 'lobbyThreat'], [42.55, 'killerPhone'],
];

const insertTimes = new Map(insertCuts.map(([time, shot]) => [shot, time]));
const recapText = {
  recapWitness: 'YOU SAW HIM',
  recapLook: 'HE SAW YOU',
  recapDoor: 'HE FOUND YOUR DOOR',
};

const cameraFeeds = {
  stairsDown: 'STAIR CAM 02', stairsRush: 'STAIR CAM 02', emptyStairs: 'STAIR CAM 02',
  guardArrives: 'LOBBY CAM 01', guardListen: 'LOBBY CAM 01', guardListenTight: 'LOBBY CAM 01',
  behindGuard: 'LOBBY CAM 01', guardTurns: 'LOBBY CAM 01', feedLost: 'LOBBY CAM 01',
  lobbyReturn: 'LOBBY CAM 01', lobbyThreat: 'LOBBY CAM 01', lobbyFace: 'LOBBY CAM 01',
  killerPhone: 'LOBBY CAM 01',
};
const handheld = ['bolt', 'gateText', 'guardGateCall', 'warnCall', 'feedSwitch', 'warnConnected', 'callEnded', 'guardRinging'];

export function sampleMotion(time) {
  const [cut, shot] = shots.findLast(([start]) => time >= start);
  const local = time - cut;
  return {
    shot, local, impact: 0, boltLocked: true,
    cameraFeed: cameraFeeds[shot],
    hands: handheld.includes(shot),
    detail: time >= (insertTimes.get(shot) ?? Infinity),
    recap: recapText[shot],
    stride: Math.sin(local * Math.PI * 4.3),
    progress: Math.min(1, local / 1.8),
    hoodTilt: Math.sin(time * 2.7) * 0.039,
    fade: shot === 'darkDoor' ? 1 : 0,
  };
}

export function sampleOverlays(time) {
  return {
    clock: time < 24 ? '01:15' : '01:16',
    countdown: null,
    pulse: Math.round(133 + Math.sin(time * 0.64) * 7 + time * 0.25),
    step: steps.find(({ start, end }) => time >= start && time < end) ?? null,
  };
}
