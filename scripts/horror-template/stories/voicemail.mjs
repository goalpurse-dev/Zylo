// VOICEMAIL (paranormal): voicemails from your own number, sent tomorrow at 03:33, in your own voice.
// Twist: the thing in your wardrobe has your face.
export const story = {
  id: 'voicemail',
  clock: '03:31',
  clockStep: 15,
  bed: 'house',
  voices: { 'YOUR VOICEMAIL': { voice: 'am_michael', speed: 1.08, phone: true }, 'IN THE WARDROBE': { villain: true } },
  end: { title: 'VOICEMAIL', sub: 'THE END', cta: '…OR IS IT?' },
  beats: [
    { say: 'The thing in your wardrobe has your face.', shots: [
      { set: 'wardrobe', o: { open: 0.25, threat: 1 }, zoom: [1.3, 1.6], at: [360, 520], glitch: true, sting: true },
    ] },
    { say: 'Three thirty-one AM. Your phone buzzes.', shots: [
      { set: 'bedroom', o: { threat: 0, clock: '03:31' }, zoom: [1.0, 1.1], buzz: true },
    ] },
    { say: 'Three voicemails. From your own number.', shots: [
      { set: 'voicemailPhone', o: { count: 3 } },
    ] },
    { say: 'All sent tomorrow. At three thirty-three.', shots: [
      { set: 'voicemailPhone', o: { count: 3 }, zoom: [1.7, 2.1], at: [360, 560] },
    ] },
    { say: 'You play the first one.', shots: [{ set: 'voicemailPhone', o: { count: 3, playing: 0 }, zoom: 1.4, at: [360, 400] }] },
    { say: 'Don’t look out of the window.', speaker: 'YOUR VOICEMAIL', shots: [
      { set: 'voicemailPhone', o: { count: 3, playing: 0 }, zoom: 1.8, at: [360, 420] },
    ] },
    { say: 'You look out of the window.', shots: [{ set: 'streetBelow', o: { threat: 0 } }] },
    { say: 'Someone is standing under the streetlight.', shots: [
      { set: 'streetBelow', o: { threat: 1 }, zoom: [1.6, 2.2], at: [560, 720] },
    ] },
    { say: 'Wearing your coat.', min: 1.4, shots: [
      { set: 'streetBelow', o: { threat: 1 }, zoom: [3.0, 3.6], at: [560, 690], glitch: true, sting: 0.25 },
    ] },
    { say: 'Second message.', shots: [{ set: 'voicemailPhone', o: { count: 3, playing: 1 }, zoom: 1.4, at: [360, 520] }] },
    { say: 'Whatever you do, don’t open the wardrobe.', speaker: 'YOUR VOICEMAIL', shots: [
      { set: 'voicemailPhone', o: { count: 3, playing: 1 }, zoom: 1.8, at: [360, 540] },
    ] },
    { say: 'You stare at the wardrobe.', step: { title: 'DON’T OPEN IT', detail: 'Do what the messages say.' }, shots: [
      { set: 'bedroom', o: { threat: 0, clock: '03:32' }, zoom: [1.6, 2.0], at: [125, 800] },
      { set: 'wardrobe', o: { open: 0.05 } },
    ] },
    { say: 'It’s already open. Just a crack.', sfx: [['creak', 0.3, 0.35]], shots: [
      { set: 'wardrobe', o: { open: [0.05, 0.15] }, zoom: [1.0, 1.3] },
    ] },
    { say: 'Third message.', shots: [{ set: 'voicemailPhone', o: { count: 3, playing: 2 }, zoom: 1.4, at: [360, 640] }] },
    { say: 'It’s too late. It’s already got my face.', speaker: 'YOUR VOICEMAIL', shots: [
      { set: 'voicemailPhone', o: { count: 3, playing: 2 }, zoom: 1.8, at: [360, 660], shake: 3 },
    ] },
    { say: 'Three thirty-three.', min: 1.5, sfx: [['creak', 0.2, 0.4]], shots: [
      { set: 'wardrobe', o: { open: [0.15, 0.4] }, zoom: [1.1, 1.3] },
    ] },
    { say: 'The wardrobe opens.', shots: [
      { set: 'wardrobe', o: { open: [0.4, 0.8], threat: 1 }, glitch: true, sting: true },
    ] },
    { say: 'Your turn.', speaker: 'IN THE WARDROBE', pause: 0.4, shots: [
      { set: 'wardrobe', o: { open: 0.8, threat: 1 }, zoom: [1.7, 2.3], at: [360, 520], shake: 4 },
    ] },
  ],
};
