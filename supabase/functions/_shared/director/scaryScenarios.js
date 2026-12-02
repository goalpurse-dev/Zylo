// SCARY STORIES (style id "the-witness"): the stories a person can pick. No free text (owner 2026-12-02: a typed idea
// can ask for something the renderer can't draw). Each scenario is a fixed premise + the places, threat and devices
// the planner may use + 2-3 twist endings. Its `places` are the renderer's sets (scripts/horror-template); `ready`
// says the renderer already draws every one of them. Shared by the site, director-api and maestro-api (plain JS).

export const SCARY_SCENARIOS = Object.freeze([
  {
    id: "window-witness", title: "THE WITNESS", ready: true,
    label: "You saw a murder from your window",
    teaser: "1 AM. Under the courtyard light, someone kills someone. Then he looks up at your window.",
    threat: "a hooded killer with a fixed grin who saw your window light",
    devices: "your phone camera zoom, the building's stair and lobby CCTV on your phone, the door peephole, texts from the night guard",
    places: ["your flat's window over the courtyard", "the courtyard under one lamp", "your whole tower block from outside", "the lobby door (CCTV)", "the stairwell (CCTV) with a floor tracker", "your front door and peephole"],
    twists: [
      { id: "guard-gone", label: "The guard never makes it", direction: "The help you called is taken. The killer calls you from the guard's phone." },
      { id: "wrong-flat", label: "He picked the wrong door", direction: "He knocks on the flat next to yours. Then your neighbour's light goes out and your phone buzzes: 'Next one's yours.'" },
      { id: "he-filmed-you", label: "He has a video of you", direction: "He sends you a clip filmed from the courtyard: you, at your window, filming him." },
    ],
  },
  {
    id: "under-the-bed", title: "UNDER", ready: true,
    label: "Someone is under your bed",
    teaser: "Home alone. You drop your phone under the bed and the torch lights up a face.",
    threat: "a thin pale man who has been living under your bed for days",
    devices: "your phone torch, the bedroom light switch, the landing light, a text from your mum, the smart speaker",
    places: ["your bedroom at night", "the dark gap under the bed (torch POV)", "the landing and the stairs down", "the front door from inside", "the kitchen window"],
    twists: [
      { id: "mum-text", label: "Mum's text is wrong", direction: "Mum texts 'Home in 5, are you in bed?' then a second text from her: 'I'm not home yet. Who let you in?'" },
      { id: "two-of-them", label: "There are two", direction: "You make it out of the room. Under your parents' bed, a second torch clicks on." },
      { id: "he-knew-you", label: "He knows your routine", direction: "He has notes on everything you do, written in your own handwriting." },
    ],
  },
  {
    id: "doorbell-cam", title: "RING TWICE", ready: true,
    label: "Your doorbell camera at 3 AM",
    teaser: "The doorbell app wakes you. Someone is standing on your porch, smiling into the camera.",
    threat: "a man in a raincoat who keeps coming closer between motion alerts",
    devices: "the doorbell camera app with motion alerts and night vision, the hallway, the front door chain, the back garden camera",
    places: ["your bed with the phone lighting your face", "the doorbell camera view of the porch (night vision)", "the hallway to the front door", "the back garden camera view", "the kitchen back door"],
    twists: [
      { id: "behind-camera", label: "He was never at the front", direction: "The porch clip is a recording. The live garden camera shows him already at the back door, which is open." },
      { id: "your-voice", label: "He speaks in your voice", direction: "He presses the intercom and asks to come in, in your voice." },
      { id: "police-call", label: "The 'police' are him", direction: "A text says police are outside. The man at the door holds up a badge to the camera. It's the same smile." },
    ],
  },
  {
    id: "baby-monitor", title: "THE MONITOR", ready: true,
    label: "A voice on the baby monitor",
    teaser: "You're babysitting. The baby monitor crackles and a man whispers to the baby to stay quiet.",
    threat: "a stranger already inside the house, talking softly through the monitor",
    devices: "the baby monitor screen with night vision, the parents' texts, the house alarm panel, the hallway light",
    places: ["the living room sofa with the monitor", "the baby monitor night-vision view of the nursery", "the dark upstairs hallway", "the nursery door", "the alarm panel by the front door"],
    twists: [
      { id: "cot-empty", label: "The cot is empty", direction: "When you reach the nursery the baby is fine. The monitor still shows a man rocking the cot." },
      { id: "parents-lie", label: "The parents knew", direction: "The parents text: 'Don't go upstairs. Whatever he says, don't go upstairs.'" },
      { id: "monitor-two", label: "There's a second camera", direction: "The monitor has a second camera you never set up. It's pointed at you on the sofa." },
    ],
  },
  {
    id: "back-seat", title: "BACK SEAT", ready: true,
    label: "Someone is in your back seat",
    teaser: "A late drive home. The petrol station worker keeps flashing his lights at you and won't stop.",
    threat: "a man crouched behind your seat since the petrol station",
    devices: "the rear-view mirror, the car's dash clock, your phone on the dash mount, the headlights behind you",
    places: ["the petrol station at night", "the driver's seat POV on an empty road", "the rear-view mirror close-up", "the headlights in the mirror", "a lay-by under one street lamp"],
    twists: [
      { id: "lights-warning", label: "The lights were a warning", direction: "The man flashing you was trying to warn you. When you finally stop, your back seat is empty, and the back door is open." },
      { id: "two-cars", label: "Both drivers are with him", direction: "You pull over for the car behind. Both men get out smiling." },
      { id: "dash-cam", label: "The dash cam saw it", direction: "At home you check the dash cam: he got out of your car in your own driveway, and walked into your house." },
    ],
  },
  {
    id: "last-train", title: "LAST STOP", ready: true,
    label: "Alone on the last train",
    teaser: "Last train home. One other passenger. Every time the lights flicker, he's one seat closer.",
    threat: "a passenger in a long coat who moves only when the lights go out",
    devices: "the flickering carriage lights, the stop display, the emergency button, the window reflection",
    places: ["an empty night train carriage", "the window reflection", "the stop display board", "the doors between carriages", "an empty platform at night"],
    twists: [
      { id: "no-stops", label: "The train never stops", direction: "The display skips your stop, then every stop. It now reads only: 'LAST STOP: YOU'." },
      { id: "reflection", label: "He's only in the reflection", direction: "You turn around. The seat is empty. In the window he's right behind you." },
      { id: "driver", label: "He was the driver", direction: "You run to the front to get help. The driver's cab is empty, and the coat is hanging on the seat." },
    ],
  },
  // (owner 2026-12-03) three new kinds: a night job, a rules story, something paranormal
  {
    id: "night-shift", title: "NIGHT SHIFT", ready: true, exampleParts: 3,
    label: "Your first night shift as a security guard",
    teaser: "A closed shopping centre, six cameras, one rule: log every mannequin. One of them keeps moving between checks.",
    threat: "a shop mannequin that only moves when no camera is on it",
    devices: "the CCTV wall with six cameras, the night log, the radio, the torch, the staff corridor door",
    places: ["the security room and its CCTV wall", "the closed mall corridor", "a mannequin, too close", "the staff corridor to the security room"],
    twists: [
      { id: "camera-six", label: "Camera six is your room", direction: "Camera six shows the security room, and the mannequin standing right behind your chair." },
      { id: "last-guard", label: "The last guard never left", direction: "The new mannequin in the window is wearing the last guard's uniform." },
      { id: "count-wrong", label: "There's one too many", direction: "Your night log says twelve mannequins. You count thirteen. One of them is breathing." },
    ],
  },
  {
    id: "grandmas-rules", title: "GRANDMA'S RULES", ready: true,
    label: "Grandma's house has rules",
    teaser: "Looking after Grandma's house after her funeral. A note on the fridge in her handwriting, dated yesterday.",
    threat: "something that uses Grandma's voice and face",
    devices: "the handwritten rules note, the kitchen clock, the cellar door bolts, the hall mirror, the garden window",
    places: ["Grandma's kitchen at night", "the rules note on the fridge", "the cellar door", "the hall mirror", "the garden through the window"],
    twists: [
      { id: "back-of-note", label: "The last rule is on the back", direction: "On the back of the note: 'If you broke a rule, I'm already inside. Love, Grandma x'." },
      { id: "she-wrote-it", label: "She wrote it yesterday", direction: "The note is dated after her funeral, and the handwriting is still wet." },
      { id: "cellar-light", label: "The cellar was never empty", direction: "The cellar light is on, and someone down there is reading your name off the note." },
    ],
  },
  {
    id: "voicemail", title: "VOICEMAIL", ready: true,
    label: "Voicemails from your own number",
    teaser: "3:31 AM. Three voicemails from your own number, sent tomorrow at 3:33, in your own voice.",
    threat: "something that has your face and your voice",
    devices: "the voicemail screen, the messages playing, the window over the street, the wardrobe door",
    places: ["your bedroom at night", "your phone's voicemail screen", "the street under your window", "your wardrobe, door ajar"],
    twists: [
      { id: "your-face", label: "It has your face", direction: "The thing in the wardrobe has your face, and the last message says 'your turn'." },
      { id: "sent-by-you", label: "You send them tomorrow", direction: "Tomorrow at 3:33 your phone records you leaving these exact messages, screaming." },
      { id: "fourth-message", label: "A fourth message arrives", direction: "A fourth voicemail arrives. It's just breathing, and it's coming from inside the room." },
    ],
  },
]);

// (owner 2026-12-02) offered to users: only the stories the renderer can already make (all six since the story engine, 2026-12-02)
export const OFFERED_SCENARIOS = Object.freeze(SCARY_SCENARIOS.filter((s) => s.ready));

// (owner 2026-12-03) the story's country: flag, clock, emergency number and words match it; US first (the audience is
// US / Western Europe). Codes = scripts/horror-template/overlays.js COUNTRIES.
export const SCARY_COUNTRIES = Object.freeze([
  { code: 'US', label: 'United States' }, { code: 'UK', label: 'United Kingdom' }, { code: 'CA', label: 'Canada' }, { code: 'AU', label: 'Australia' },
  { code: 'IE', label: 'Ireland' }, { code: 'DE', label: 'Germany' }, { code: 'FR', label: 'France' }, { code: 'ES', label: 'Spain' }, { code: 'IT', label: 'Italy' },
  { code: 'NL', label: 'Netherlands' }, { code: 'SE', label: 'Sweden' }, { code: 'NO', label: 'Norway' }, { code: 'DK', label: 'Denmark' }, { code: 'FI', label: 'Finland' }, { code: 'PL', label: 'Poland' },
]);
export const SCARY_SCENARIO_IDS = Object.freeze(OFFERED_SCENARIOS.map((s) => s.id));
export const SCARY_TWIST_IDS = Object.freeze(["surprise", ...OFFERED_SCENARIOS.flatMap((s) => s.twists.map((t) => t.id))]);
export const scenarioById = (id) => OFFERED_SCENARIOS.find((s) => s.id === id) ?? null;

/** the picked scenario + twist ("surprise" or unknown = the planner chooses one of the scenario's own) */
export function pickedStory(scenarioId, twistId) {
  const scenario = scenarioById(scenarioId);
  if (!scenario) return null;
  const twist = scenario.twists.find((t) => t.id === twistId) ?? null;
  return { scenario, twist };
}

/** the idea line stored on the draft (built from the picks, never typed) */
export function scenarioIdea({ scenario, twist }) {
  return `${scenario.label}. ${scenario.teaser}${twist ? ` Twist: ${twist.label}.` : ""}`;
}

/** what the planner must stay inside: only these places, this threat, these devices */
export function scenarioBrief({ scenario, twist }) {
  return [
    `STORY (picked by the user from a fixed list; plan only this story): ${scenario.label}. ${scenario.teaser}`,
    `Series title: ${scenario.title}. The threat: ${scenario.threat}.`,
    `Use ONLY these places: ${scenario.places.join("; ")}. Never invent another location.`,
    `Use these story devices for inserts and evidence: ${scenario.devices}.`,
    twist ? `The ending twist (land it in the final episode, or tease it in the last cliffhanger): ${twist.direction}`
      : `Pick ONE ending twist from these and build toward it: ${scenario.twists.map((t) => t.direction).join(" | ")}`,
    "Make it creepy: show the threat early and up close, keep the viewer's own hands and phone in POV shots, end every episode on a new piece of evidence that he is closer than you thought. Suggest violence by cut-away and sound, never gore.",
  ].join("\n");
}

/** the only changes a Scary Stories plan takes (buttons, no typing): each stays inside the picked story */
export const SCARY_ASKS = Object.freeze([
  { id: "scarier", label: "Make it scarier", ask: "Make it scarier: show the threat closer and sooner, add one more piece of evidence that he is near, and make the last beat a harder jolt. Same story, same places." },
  { id: "hook", label: "Stronger hook", ask: "Make the first two seconds hit harder: open on the scariest image of the story, then cut to what it means." },
  { id: "faster", label: "Faster cuts", ask: "Make it faster: split long scenes into quick inserts (hands, screens, the threat's face), no scene over two seconds." },
  { id: "ending", label: "Change the ending", ask: "Give it a different ending using another of this story's twists (only the last few scenes)." },
]);
export const isScaryAsk = (ask) => SCARY_ASKS.some((q) => q.ask === ask);
