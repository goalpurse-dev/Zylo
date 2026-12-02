// NIGHT SHIFT (a night job, 3 episodes): your first night as security guard at a closed shopping centre. A mannequin
// moves only when no camera is on it. Each episode ends on a cliffhanger; episode 3 lands the twist (camera six).
const CAM3 = [205, 458];
const CAM6 = [523, 666];
const LOG = [200, 1000];
const RADIO = [590, 930];

export const story = {
  id: 'night-shift',
  clock: '00:58',
  clockStep: 12,
  bed: 'house',
  voices: { 'ON THE RADIO': { voice: 'bm_george', speed: 1.05, phone: true }, 'THE RADIO': { villain: true, phone: true }, 'BEHIND YOU': { villain: true }, 'IN THE DARK': { villain: true } },
  episodes: [
    {
      end: { title: 'NIGHT SHIFT', sub: 'PART 2 →', cta: 'FOLLOW FOR PART 2' },
      beats: [
        { say: 'The mannequin was in the shop window. Now it’s in the corridor.', shots: [
          { set: 'mallCorridor', o: { threat: 1, near: 0.9 }, zoom: [1.0, 1.2], at: [360, 760], glitch: true, sting: true },
          { set: 'mallCorridor', o: { threat: 1, near: 0.9 }, zoom: [2.2, 2.6], at: [380, 520] },
        ] },
        { say: 'Your first night shift. A closed shopping centre.', shots: [
          { set: 'cctvWall', zoom: [1.0, 1.08] },
          { set: 'mallCorridor', o: { threat: 0 } },
        ] },
        { say: 'Log every mannequin, every hour. And never leave the room.', speaker: 'ON THE RADIO', sfx: [['crackle', 0, 0.25]], shots: [
          { set: 'cctvWall', zoom: [2.4, 2.8], at: RADIO },
          { set: 'cctvWall', zoom: 2.0, at: LOG },
        ] },
        { say: 'Easy. Six cameras. Twelve mannequins.', step: { title: 'THE RULE', detail: 'Never leave the security room.' }, shots: [
          { set: 'cctvWall', zoom: [1.2, 1.4], at: [360, 460] },
        ] },
        { say: 'One AM. You count them. Twelve.', clock: '01:00', sfx: [['tick', 0.4, 0.3], ['tick', 0.9, 0.3]], shots: [
          { set: 'cctvWall', zoom: [2.0, 2.3], at: LOG },
          { set: 'cctvWall', zoom: 2.6, at: CAM3 },
        ] },
        { say: 'Two AM. Camera three.', clock: '02:00', shots: [{ set: 'cctvWall', o: { moved: 0 }, zoom: [2.4, 2.8], at: CAM3 }] },
        { say: 'It’s moved. It was facing the window. Now it faces the camera.', shots: [
          { set: 'cctvWall', o: { moved: 1 }, zoom: [2.8, 3.2], at: CAM3, glitch: 0.2, sting: 0.2 },
          { set: 'mannequinClose', o: { turn: [0, 1] } },
        ] },
        { say: 'You rewind the footage. Nothing. It just changes.', shots: [
          { set: 'cctvWall', o: { moved: [1, 0] }, zoom: 2.8, at: CAM3, glitch: 0.25 },
          { set: 'cctvWall', o: { moved: 1 }, zoom: 2.8, at: CAM3 },
        ] },
        { say: 'Three AM. Camera three is empty.', clock: '03:00', shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: [2.4, 3.0], at: CAM3 },
        ] },
        { say: 'Then the radio crackles.', sfx: [['crackle', 0.1, 0.4]], shots: [{ set: 'cctvWall', o: { gone: 1 }, zoom: 2.6, at: RADIO }] },
        { say: 'You missed one.', speaker: 'THE RADIO', shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: [2.6, 3.0], at: RADIO, shake: 3 },
        ] },
        { say: 'The staff corridor camera. It’s coming toward your room.', pause: 0.5, shots: [
          { set: 'staffCorridor', o: { threat: 1 }, zoom: [1.0, 1.2], at: [360, 640], feed: 'CAM 7 · STAFF CORRIDOR', glitch: true, sting: true },
          { set: 'staffCorridor', o: { threat: 1 }, zoom: [2.4, 3.0], at: [360, 700], feed: 'CAM 7 · STAFF CORRIDOR' },
        ] },
      ],
    },
    {
      clock: '03:19',
      end: { title: 'NIGHT SHIFT', sub: 'PART 3 →', cta: 'FOLLOW FOR PART 3' },
      beats: [
        { min: 1.6, shots: [
          { set: 'cctvWall', o: { moved: 1 }, zoom: 2.8, at: CAM3, recap: true },
          { set: 'staffCorridor', o: { threat: 1 }, zoom: 1.3, at: [360, 640], recap: true, glitch: 0.15 },
        ] },
        { say: 'You lock the security room door.', sfx: [['knock', 0.6, 0.3], ['tick', 0.9, 0.5]], shots: [
          { set: 'staffCorridor', o: { door: 0 }, zoom: [2.0, 2.4], at: [360, 600] },
        ] },
        { say: 'Rule two. If one goes missing, find it before four.', speaker: 'ON THE RADIO', sfx: [['crackle', 0, 0.25]], shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: [2.4, 2.8], at: RADIO },
        ] },
        { say: 'You have forty minutes.', step: { title: 'RULE 2', detail: 'If one goes missing, find it before 4 AM.' }, shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: [1.0, 1.1] },
        ] },
        { say: 'You break rule one. You take the torch.', sfx: [['creak', 0.4, 0.3]], shots: [
          { set: 'staffCorridor', o: { door: [0, 1] } },
        ] },
        { say: 'The corridor. Shutters down. Mannequins in every window.', sfx: [['softstep', 0.3, 0.3], ['softstep', 0.8, 0.3], ['softstep', 1.3, 0.3]], shots: [
          { set: 'mallCorridor', o: { threat: 0, torch: 1 } },
          { set: 'mallCorridor', o: { threat: 0 }, zoom: 2.4, at: [360, 520] },
        ] },
        { say: 'Your torch flickers.', min: 1.4, shots: [
          { set: 'mallCorridor', o: { threat: 0, torch: 1, lights: [1, 0.1] } },
        ] },
        { say: 'When it comes back, it’s standing three shops closer.', shots: [
          { set: 'mallCorridor', o: { threat: 1, near: 0.4, torch: 1 }, glitch: true, sting: true },
          { set: 'mallCorridor', o: { threat: 1, near: 0.4, torch: 1 }, zoom: 2.2, at: [370, 760] },
        ] },
        { say: 'You keep the light on it. You walk backwards.', step: { title: 'KEEP THE LIGHT ON IT', detail: 'It only moves in the dark.' }, sfx: [['softstep', 0.4, 0.3], ['softstep', 1.0, 0.3]], shots: [
          { set: 'mallCorridor', o: { threat: 1, near: 0.4, torch: 1 }, zoom: [1.2, 1.0], at: [370, 760] },
        ] },
        { say: 'The torch slips. It hits the floor.', sfx: [['knock', 0.9, 0.5], ['zap', 1.0, 0.3]], shots: [
          { set: 'mallCorridor', o: { threat: 1, near: 0.4, torch: 1, lights: [1, 0.05] } },
        ] },
        { say: 'Dark.', min: 1.4, shots: [{ set: 'mallCorridor', o: { threat: 1, near: 0.6, lights: 0.02 } }] },
        { say: 'You pick it up. It’s right in front of you.', shots: [
          { set: 'mannequinClose', o: { turn: 0 }, glitch: true, sting: true },
        ] },
        { say: 'Hold still.', speaker: 'IN THE DARK', pause: 0.4, shots: [
          { set: 'mannequinClose', o: { turn: [0, 0.5] }, zoom: [1.2, 1.5], at: [360, 520], shake: 4 },
        ] },
      ],
    },
    {
      clock: '03:41',
      end: { title: 'NIGHT SHIFT', sub: 'THE END', cta: '…OR IS IT?' },
      beats: [
        { min: 1.6, shots: [
          { set: 'mallCorridor', o: { threat: 1, near: 0.4, torch: 1 }, recap: true },
          { set: 'mannequinClose', o: { turn: 0.5 }, recap: true, glitch: 0.15 },
        ] },
        { say: 'You run.', min: 1.4, sfx: [['footstep', 0.1, 0.4], ['footstep', 0.45, 0.4], ['footstep', 0.8, 0.4], ['footstep', 1.15, 0.4]], shots: [
          { set: 'staffCorridor', o: { door: 1 }, zoom: [1.0, 1.4], at: [360, 620], shake: 3 },
        ] },
        { say: 'Back to the security room. You slam the door.', sfx: [['knock', 1.3, 0.8]], shots: [
          { set: 'staffCorridor', o: { door: [1, 0] }, zoom: [1.6, 2.2], at: [360, 600] },
        ] },
        { say: 'On the monitors, every mannequin is gone.', shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: [1.0, 1.1] },
          { set: 'cctvWall', o: { gone: 1 }, zoom: 2.6, at: CAM3 },
        ] },
        { say: 'Count them. How many?', speaker: 'ON THE RADIO', sfx: [['crackle', 0, 0.25]], shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: 2.6, at: RADIO },
        ] },
        { say: 'Then camera six. The security room. You, at the desk.', shots: [
          { set: 'cctvWall', o: { gone: 1 }, zoom: [2.2, 2.8], at: CAM6 },
        ] },
        { say: 'And something standing behind your chair.', shots: [
          { set: 'cctvWall', o: { gone: 1, behind: 0.6 }, zoom: [2.8, 3.2], at: CAM6, glitch: true, sting: true },
        ] },
        { say: 'You don’t turn around. You watch it on the screen.', step: { title: 'DON’T TURN AROUND', detail: 'It only moves when you’re not looking.' }, shots: [
          { set: 'cctvWall', o: { gone: 1, behind: 0.6 }, zoom: 3.0, at: CAM6 },
          { set: 'cctvWall', o: { gone: 1, behind: 0.6 }, zoom: [1.0, 1.1] },
        ] },
        { say: 'On camera six, it leans down.', shots: [
          { set: 'cctvWall', o: { gone: 1, behind: 1 }, zoom: [3.0, 3.4], at: CAM6, glitch: 0.2 },
        ] },
        { say: 'Its face is right next to yours.', shots: [
          { set: 'cctvWall', o: { gone: 1, behind: 1, threat: 1 }, glitch: true, sting: true },
        ] },
        { say: 'Shift’s over.', speaker: 'BEHIND YOU', pause: 0.4, shots: [
          { set: 'mannequinClose', o: { stare: 1, turn: 0.3 }, zoom: [1.3, 1.7], at: [360, 520], shake: 4 },
        ] },
      ],
    },
  ],
};
