// BACK SEAT: someone in your back seat. Twist: the flashing lights were a warning; the seat is empty, the door open.
export const story = {
  id: 'back-seat',
  clock: '02:04',
  ambience: 'hum',
  voices: { STRANGER: { voice: 'bm_george', speed: 1.15 } },
  end: { title: 'BACK SEAT', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'There’s someone in your back seat.', shots: [
      { set: 'mirrorClose', o: { threat: 1 }, zoom: [1.0, 1.2], at: [360, 600], glitch: true, sting: true },
    ] },
    { say: 'Earlier. A petrol station. Two AM.', shots: [
      { set: 'petrolStation', zoom: [1.0, 1.1] },
    ] },
    { say: 'The man at the till keeps flashing his torch at you.', shots: [
      { set: 'petrolStation', zoom: [1.8, 2.3], at: [360, 520] },
      { set: 'petrolStation', zoom: 1.2, at: [360, 700] },
    ] },
    { say: 'Weird. You drive off.', shots: [{ set: 'driverPOV' }] },
    { say: 'Headlights behind you. Flashing. Again and again.', shots: [
      { set: 'mirrorClose', o: { threat: 0, headlights: 1 } },
      { set: 'driverPOV', zoom: 2.2, at: [360, 165] },
      { set: 'mirrorClose', o: { threat: 0, headlights: 1 }, zoom: 1.3 },
    ] },
    { say: 'He follows you for miles.', step: { title: 'DON’T STOP', detail: 'Keep driving. Lock the doors.' }, shots: [
      { set: 'driverPOV' },
    ] },
    { say: 'Your phone lights up.', shots: [
      { set: 'driverPOV', zoom: [1.6, 2.1], at: [620, 980], buzz: true },
    ] },
    { say: 'A text. Pull over. Look behind you.', shots: [
      { set: 'driverPOV', phone: { title: 'Unknown number', status: 'PULL OVER. LOOK BEHIND YOU.' } },
    ] },
    { say: 'You pull into a lay-by.', shots: [{ set: 'layBy', zoom: [1.0, 1.1] }] },
    { say: 'Get out! There’s someone in your back seat!', speaker: 'STRANGER', shots: [
      { set: 'layBy', zoom: [1.3, 1.6], at: [520, 860], shake: 3 },
    ] },
    { say: 'You look in the mirror.', shots: [
      { set: 'driverPOV', zoom: [2.2, 2.7], at: [360, 165] },
    ] },
    { say: 'The back seat is empty.', shots: [{ set: 'mirrorClose', o: { threat: 0 } }] },
    { say: 'But the back door is open.', shots: [
      { set: 'layBy', zoom: [1.8, 2.3], at: [400, 880] },
    ] },
    { say: 'And the man from the till is gone.', shots: [
      { set: 'layBy', zoom: [1.0, 1.15] },
    ] },
    { say: 'Then something cold touches your neck.', pause: 0.5, shots: [
      { set: 'driverPOV', o: { threat: 1 }, zoom: [1.0, 1.25], at: [220, 820], glitch: true, sting: true },
    ] },
  ],
};
