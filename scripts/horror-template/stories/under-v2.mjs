// UNDER, look 2 (owner 2026-12-03): the first story rebuilt with everything from the reference study — our own series
// tag + story counter, US clock + flag, the cast (Maya, her mom, the Lodger and his brother), phone chats / call / 911,
// a tap counter, a choice card, a countdown, a flashback, a newspaper insert, the colour mood and TO BE CONTINUED.
// Told as "you" (owner). Every beat says where you and they are (writer/whereabouts.mjs): the voice downstairs is the
// Lodger's brother, set up by the newspaper in beat 4 and shown in beat 24; the Lodger walks out of the bedroom (heard
// and seen). Part 1 of a series.
const torch = (a, b = a) => [a, b];
const BROTHER = [{ a: 'stand', who: 'VILLAIN2', x: 150, y: 1090, size: 0.42, light: 0.55 }];

export const story = {
  id: 'under-v2',
  scenario: 'under-the-bed',
  look: 2,
  country: 'US',
  storyNo: 14,
  clock: '00:41',
  bed: 'rain-house',
  cast: { HERO: 'maya', MOM: 'mum' },
  voices: { MOM: { voice: 'af_sarah', speed: 0.95 }, DOWNSTAIRS: { voice: 'af_sarah', speed: 0.9, pitch: 0.92 }, 'UNDER THE BED': { villain: true } },
  episodes: [
    {
      title: 'UNDER',
      twist: { kind: 'two', setup: 4, reveal: 24, about: 'two brothers rented the room; the one downstairs is the brother' },
      end: { title: 'UNDER', sub: 'PART 2 →', question: 'Two of them. One way out. Where do you go?', cta: 'FOLLOW FOR PART 2' },
      beats: [
        { say: 'There’s a man under your bed. And he knows your name.', key: ['MAN', 'NAME'], flash: true, shots: [
          { set: 'underBed', o: { threat: 0, torch: torch([340, 700]) }, zoom: [1.5, 1.9], at: [340, 720], glitch: true, sting: true,
            act: [{ a: 'bust', who: 'VILLAIN', x: 380, y: 800, size: 0.62, tilt: -1.45, light: 0.8 }] },
        ] },
        { say: 'Earlier tonight, Mom left for her night shift.', key: 'EARLIER', shots: [
          { set: 'landing', o: { threat: 0 }, zoom: 1.05, at: [360, 760], panel: { kind: 'flashback', text: 'Earlier tonight' },
            act: [{ a: 'person', who: 'MOM', x: 300, y: 1060, size: 0.9, expr: 'smile' }, { a: 'person', who: 'HERO', x: 500, y: 1080, size: 0.85, expr: 'calm' }] },
        ] },
        { say: 'Lock the door. Don’t open it for anyone.', speaker: 'MOM', key: 'ANYONE', shots: [
          { set: 'landing', o: { threat: 0 }, zoom: 1, panel: { kind: 'flashback', text: 'Earlier tonight' },
            act: [{ a: 'bust', who: 'MOM', x: 360, y: 1040, size: 1.25, expr: 'calm' }] },
        ] },
        { say: 'You read about the two brothers who rented your room. Nobody ever found them.', key: ['TWO', 'BROTHERS'], min: 3.2,
          where: { you: 'bedroom', him: 'bedroom', him2: 'unknown' }, shots: [
          { set: 'bedroom', o: { threat: 0 }, zoom: 1.1, panel: { kind: 'news', paper: 'Alder Valley Gazette', head: 'Lodger brothers still missing', sub: 'Police ask residents on Mill Lane to report anyone seen near the house. The two brothers were last seen in March.' } },
        ] },
        { say: 'Now it’s twelve forty-one. You’re alone.', key: 'ALONE', clock: '00:41', shots: [
          { set: 'bedroom', o: { threat: 0 }, zoom: [1.0, 1.08], at: [400, 700] },
          { set: 'bedroom', o: { threat: 0 }, zoom: 1, act: [{ a: 'bust', who: 'HERO', x: 360, y: 1080, size: 1.3, expr: 'calm' }] },
        ] },
        { say: 'Then something knocks. From under your bed.', key: ['KNOCKS', 'UNDER'], sfx: [['knock', 0.6, 0.4], ['knock', 1.1, 0.4], ['knock', 1.6, 0.4]], shots: [
          { set: 'bedroom', o: { threat: 0 }, zoom: [1.6, 2.2], at: [470, 990], panel: { kind: 'taps', of: 3, label: 'Knocks' } },
        ] },
        { say: 'Three knocks. Like it wants you to look.', key: 'LOOK', shots: [
          { set: 'bedroom', o: { threat: 0 }, zoom: 1, act: [{ a: 'bust', who: 'HERO', x: 360, y: 1080, size: 1.35, expr: 'scared' }] },
        ] },
        { say: 'You text Mom.', min: 1.2, shots: [
          { set: 'bedroom', o: { threat: 0 }, screen: { kind: 'chat', name: 'Mom', msgs: [['me', 'mom something is knocking under my bed'], ['me', 'please call me'], ['Mom', 'Probably the pipes sweetie'], ['Mom', 'Go to sleep x']] }, w: 2 },
        ] },
        { say: 'Pipes. Sure.', min: 1.2, shots: [
          { set: 'bedroom', o: { threat: 0 }, zoom: 1, act: [{ a: 'bust', who: 'HERO', x: 360, y: 1080, size: 1.35, expr: 'sweating' }] },
        ] },
        { say: 'Then your lock screen lights up. A number you don’t know.', key: ['NUMBER'], min: 3.2, sfx: [['chime', 0.3, 0.3]], shots: [
          { set: 'bedroom', o: { threat: 0 }, screen: { kind: 'lock', date: 'Friday, December 13', notes: [['Unknown', 'your bed is so comfy maya'], ['Unknown', 'we both think so']] } },
        ] },
        { say: 'You hang your head over the edge, with the flashlight.', key: 'EDGE', shots: [
          { set: 'underBed', o: { threat: 0, torch: torch([150, 820], [300, 860]) } },
        ] },
        { say: 'A box. A shoe.', shots: [
          { set: 'underBed', o: { threat: 0, torch: torch([125, 800]) }, zoom: 1.4, at: [140, 820] },
          { set: 'underBed', o: { threat: 0, torch: torch([620, 880]) }, zoom: 1.4, at: [600, 880] },
        ] },
        { say: 'Then a face.', key: 'FACE', min: 1.6, sfx: [['breath', 0.0, 0.5]], shots: [
          { set: 'underBed', o: { threat: 0, torch: torch([440, 780], [340, 700]) }, zoom: [1.2, 1.6], at: [340, 720], glitch: true, sting: true,
            act: [{ a: 'bust', who: 'VILLAIN', x: 380, y: 800, size: 0.62, tilt: -1.45, light: 0.85 }] },
        ] },
        { say: 'Hello, Maya.', speaker: 'UNDER THE BED', key: 'MAYA', shots: [
          { set: 'underBed', o: { threat: 0, torch: torch([340, 700]) }, zoom: [1.6, 2.0], at: [340, 760], shake: 3,
            act: [{ a: 'bust', who: 'VILLAIN', x: 380, y: 800, size: 0.62, tilt: -1.45, light: 0.9 }] },
        ] },
        { say: 'You don’t scream. Do you run for the door, or stay still?', key: ['RUN', 'STILL'], min: 3.4, shots: [
          { set: 'bedroom', o: { threat: 0 }, zoom: 1.02, panel: { kind: 'choice', q: 'What do you do?', a: 'Run for the door', b: 'Stay still', pick: 'A', pickAt: 2.4 },
            act: [{ a: 'reachUnder', x: 470, y: 990, size: 0.8, light: 0.5 }] },
        ] },
        { say: 'You run. Out to the landing.', key: 'RUN', where: { you: 'landing' }, sfx: [['footstep', 0.2, 0.3], ['footstep', 0.5, 0.3]], shots: [
          { set: 'landing', o: { threat: 0 }, zoom: [1.0, 1.3], at: [360, 760], shake: 5 },
        ] },
        { say: 'You call nine one one.', key: '911', min: 2.6, shots: [
          { set: 'landing', o: { threat: 0 }, screen: { kind: 'dial' } },
        ] },
        { say: 'Then the front door opens downstairs.', key: 'OPENS', where: { him2: 'hall' }, sfx: [['creak', 0.2, 0.3]], shots: [
          { set: 'landing', o: { threat: 0, below: [0, 1] }, zoom: [1.4, 1.8], at: [150, 1080] },
        ] },
        { say: 'I’m home, honey!', speaker: 'DOWNSTAIRS', shots: [
          { set: 'landing', o: { threat: 0, below: 1 }, zoom: 1.25, at: [200, 1000] },
        ] },
        { say: 'Mom’s home early. You hang up.', shots: [
          { set: 'landing', o: { threat: 0, below: 1 }, zoom: 1, act: [{ a: 'bust', who: 'HERO', x: 360, y: 1080, size: 1.3, expr: 'crying' }] },
        ] },
        { say: 'Then your phone rings. It’s Mom.', key: 'MOM', min: 2.6, sfx: [['chime', 0.1, 0.3]], shots: [
          { set: 'landing', o: { threat: 0, below: 1 }, screen: { kind: 'call', name: 'Mom', sub: 'mobile' } },
        ] },
        { say: 'Honey, I’m stuck in traffic. Twenty more minutes.', speaker: 'MOM', key: 'TRAFFIC', shots: [
          { set: 'landing', o: { threat: 0, below: 1 }, screen: { kind: 'speaker', name: 'Mom', since: 3 } },
        ] },
        { say: 'Her location says she’s still on the highway.', key: 'HIGHWAY', min: 3, shots: [
          { set: 'landing', o: { threat: 0, below: 1 }, panel: { kind: 'map', from: 'Home', to: 'Mom', label: 'Mom · 20 min away' } },
        ] },
        { say: 'At the bottom of the stairs, someone looks up. Not the man under your bed. His brother.', key: ['BROTHER'], min: 3.6, shots: [
          { set: 'landing', o: { threat: 0, below: 1 }, zoom: [1.3, 1.9], at: [[200, 1000], [150, 1040]], glitch: true, sting: true, act: BROTHER },
          { set: 'landing', o: { threat: 0, below: 1 }, zoom: 1, act: [{ a: 'bust', who: 'HERO', x: 360, y: 1080, size: 1.4, expr: 'shocked' }] },
        ] },
        { say: 'Come up, honey.', speaker: 'DOWNSTAIRS', key: 'UP', min: 2.4, shots: [
          { set: 'landing', o: { threat: 0, below: 1, shadow: 1 }, zoom: [1.7, 2.2], at: [150, 1000], shake: 4, panel: { kind: 'countdown', from: 3 }, act: BROTHER },
        ] },
        { say: 'Behind you, your bedroom door creaks open.', key: 'BEHIND', pause: 0.6, where: { him: 'landing' }, move: { who: 'him', to: 'landing', how: 'door' }, shots: [
          { set: 'landing', o: { threat: 0 }, zoom: 1.1, at: [360, 700], w: 1 },
          { set: 'landing', o: { threat: 0 }, zoom: [1.3, 1.7], at: [430, 820], glitch: true, sting: true, w: 1.3,
            act: [{ a: 'peekDoor', x: 452, y: 1010, size: 0.95, side: 1, light: 0.6 }] },
        ] },
        { say: 'Found you.', speaker: 'UNDER THE BED', key: 'FOUND', pause: 0.4, shots: [
          { set: 'landing', o: { threat: 0 }, zoom: 1, shake: 4, act: [{ a: 'bust', who: 'VILLAIN', x: 360, y: 1120, size: 1.5, expr: 'calm', light: 0.9 }] },
        ] },
      ],
    },
  ],
};
