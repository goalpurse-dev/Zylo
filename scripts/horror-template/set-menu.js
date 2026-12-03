// THE WRITER'S MENU (owner 2026-12-03): every place the engine can draw, its options (the only keys a script may set)
// and the spots that matter (where the floor is, door edges, windows), so the AI writer places the villain's actions
// where they make sense. Coordinates are on the 720 x 1280 set. `shared: true` = any story may use it.
const B = (v) => ({ kind: 'bool', v });
const R = (lo, hi) => ({ kind: 'range', lo, hi });

export const SET_MENU = {
  // ---- THE WITNESS
  courtyardWindow: { story: 'window-witness', about: 'from your flat window at night: the block across the courtyard, one lamp, your hands on the glass', options: {}, spots: { lampPool: [365, 950], courtyardFloor: 960, windowsAcross: [[26, 357], [690, 840]] } },
  towerBlock: { story: 'window-witness', about: 'your whole 12-floor block from outside, your lit window on floor 4', options: {}, spots: { yourWindow: [405, 727], groundFloor: 1100, door: [360, 1060] } },
  lobbyCam: { story: 'window-witness', about: 'the lobby door on CCTV (add feed: "LOBBY CAM 01")', options: {}, spots: { doorway: [356, 920], doorEdgeLeft: 220, doorEdgeRight: 490, floor: 950 } },
  stairCam: { story: 'window-witness', about: 'the stairwell on CCTV with a floor number (add feed: "STAIR CAM 02")', options: { floor: R(1, 6) }, spots: { topStep: [360, 745], bottomStep: [360, 1180], floorSign: [578, 405] } },
  frontDoor: { story: 'window-witness', about: 'your front door from inside: bolt, peephole, coats, post on the mat', options: {}, spots: { peephole: [355, 485], bolt: [488, 600], underDoor: [360, 1060], doorEdge: 559 } },
  peephole: { story: 'window-witness', about: 'the view through your peephole: the landing, black all round', options: {}, spots: { face: [360, 560], landingFloor: 760 } },
  // ---- UNDER
  bedroom: { story: 'under-the-bed', shared: true, about: 'your bedroom at night: bed, moonlit window, wardrobe, desk, rain', options: { threat: B(), clock: { kind: 'clock' } }, spots: { underBedGap: [470, 990], bedEnd: [470, 1220], window: [530, 320], wardrobeGap: [125, 800], floor: 1190 } },
  underBed: { story: 'under-the-bed', about: 'your torch under the bed: dust, a box, a shoe; threat = his face lying there', options: { threat: B(), torch: { kind: 'point' } }, spots: { face: [330, 700], hand: [430, 980], box: [125, 800], shoe: [620, 880] } },
  landing: { story: 'under-the-bed', shared: true, about: 'the upstairs landing: doors, photos, night-light, the stairs down', options: { threat: B(), below: R(0, 1), shadow: R(0, 1) }, spots: { parentsDoor: [360, 660], doorEdge: 452, stairsTop: [150, 1000], floor: 1010 } },
  kitchenWindow: { story: 'under-the-bed', shared: true, about: 'the kitchen at night, the black window over the sink', options: { threat: B() }, spots: { window: [360, 450], glassFace: [250, 440], sink: [360, 730] } },
  // ---- RING TWICE
  bedPhone: { story: 'doorbell-cam', shared: true, about: 'in bed, your phone showing the doorbell app live view', options: { threat: B() }, spots: { banner: [360, 290], liveView: [360, 620], buttons: [360, 940] } },
  porch: { story: 'doorbell-cam', about: 'the doorbell camera, night vision, the front path (add feed)', options: { threat: B(), near: R(0, 1) }, spots: { path: [360, 900], lamp: [360, 160] } },
  gardenCam: { story: 'doorbell-cam', about: 'the back garden camera, night vision: shed, trampoline, washing line (add feed)', options: { threat: B() }, spots: { backDoor: [610, 1040], shed: [140, 660], lawn: [400, 900] } },
  backDoor: { story: 'doorbell-cam', shared: true, about: 'the kitchen back door from inside, glass panel, keys, coats', options: { threat: B(), open: R(0, 1) }, spots: { glass: [355, 455], lock: [500, 700], floor: 1120 } },
  // ---- THE MONITOR
  livingRoom: { story: 'baby-monitor', shared: true, about: 'the living room: TV static, sofa, the baby monitor on the table; nv = seen on a camera', options: { threat: B(), nv: B() }, spots: { monitor: [325, 975], sofa: [230, 760], chair: [560, 1150], stairs: [600, 500], floor: 1180 } },
  nursery: { story: 'baby-monitor', about: 'the nursery on the baby monitor, night vision: cot, mobile, window (add feed)', options: { threat: B(), rock: R(0, 6) }, spots: { cot: [360, 760], window: [570, 250], chair: [95, 860], floor: 980 } },
  nurseryDoor: { story: 'baby-monitor', about: 'the nursery door ajar, star night-light, baby gate', options: { threat: B(), open: R(0, 1) }, spots: { gapEdge: 260, doorTop: [360, 260], floor: 980 } },
  alarmPanel: { story: 'baby-monitor', about: 'the house alarm keypad by the front door', options: { armed: B() }, spots: { screen: [360, 420], keypad: [360, 650] } },
  // ---- BACK SEAT
  petrolStation: { story: 'back-seat', about: 'a petrol station at night from your car: pumps, the kiosk, the worker with a torch', options: {}, spots: { kiosk: [360, 520], forecourt: 1000 } },
  driverPOV: { story: 'back-seat', about: 'driving at night: your hands on the wheel, wipers, the mirror at the top', options: { threat: B(), mirrorFace: B() }, spots: { mirror: [360, 165], road: [360, 700], phone: [620, 980], wheel: [330, 1120] } },
  mirrorClose: { story: 'back-seat', about: 'the rear-view mirror close up: the back seat; headlights = a car behind', options: { threat: B(), headlights: B() }, spots: { backSeat: [360, 650] } },
  layBy: { story: 'back-seat', about: 'a lay-by at night: your car under a lamp, back door open, another car\'s headlights', options: { threat: B() }, spots: { car: [380, 880], openDoor: [400, 880], verge: [640, 1090], floor: 1040 } },
  // ---- LAST STOP
  carriage: { story: 'last-train', about: 'an empty night train carriage looking down the aisle; lights flicker', options: { threat: B(), near: R(0, 1), lights: R(0, 1) }, spots: { aisleFar: [360, 760], aisleNear: [360, 1250], seats: [140, 1000] } },
  trainWindow: { story: 'last-train', about: 'the black train window with your reflection', options: { threat: B() }, spots: { reflectionRect: [40, 180, 640, 860], you: [280, 1240], behindYou: [470, 1180] } },
  stopDisplay: { story: 'last-train', about: 'the orange dot-matrix stop display', options: { message: { kind: 'text', max: 18 } }, spots: {} },
  connectingDoor: { story: 'last-train', about: 'the door between carriages, a window into the next one', options: { threat: B() }, spots: { window: [360, 420], floor: 1100 } },
  platform: { story: 'last-train', about: 'an empty station platform at night, one lamp, a bench', options: { threat: B() }, spots: { lamp: [560, 800], bench: [500, 820], floor: 900 } },
  // ---- NIGHT SHIFT
  cctvWall: { story: 'night-shift', about: 'the security room: six CCTV monitors, the night log, a radio', options: { moved: R(0, 1), gone: B(), behind: R(0, 1), threat: B() }, spots: { cam3: [205, 458], cam6: [523, 666], log: [200, 1000], radio: [590, 930] } },
  mallCorridor: { story: 'night-shift', about: 'a closed shopping centre corridor, shutters down, one lit shop window', options: { threat: B(), near: R(0, 1), lights: R(0, 1), torch: B() }, spots: { shopWindow: [360, 520], far: [360, 780], near: [360, 1250] } },
  mannequinClose: { story: 'night-shift', about: 'a mannequin far too close', options: { turn: R(0, 1), stare: B() }, spots: { face: [360, 520] } },
  staffCorridor: { story: 'night-shift', about: 'the staff corridor to the security room, flickering tubes', options: { threat: B(), door: R(0, 1) }, spots: { door: [360, 620], far: [360, 820], floor: 1200 } },
  // ---- GRANDMA'S RULES
  grandmaKitchen: { story: 'grandmas-rules', about: 'Grandma\'s kitchen at night: fridge with the note, clock, garden window', options: { threat: B() }, spots: { note: [160, 630], clock: [400, 180], window: [470, 420], floor: 1100 } },
  rulesNote: { story: 'grandmas-rules', about: 'the handwritten rules note close up', options: { rules: { kind: 'lines', max: 5 }, flip: B() }, spots: { line1: [360, 305], line2: [360, 437], line3: [360, 569], line4: [360, 701] } },
  cellarDoor: { story: 'grandmas-rules', about: 'the cellar door with bolts; light under it; knock shakes it', options: { light: R(0, 1), knock: R(0, 1) }, spots: { bolts: [480, 430], underDoor: [360, 1100] } },
  hallMirror: { story: 'grandmas-rules', about: 'the hall mirror in the dark; threat = Grandma behind you in it', options: { threat: B(), light: R(0, 1) }, spots: { mirrorRect: [166, 216, 388, 648], you: [280, 600] } },
  gardenWindow: { story: 'grandmas-rules', about: 'the garden through the window: moon, washing line, the path', options: { threat: B(), near: R(0, 1) }, spots: { pathEnd: [360, 740], pathNear: [360, 1160] } },
  // ---- VOICEMAIL
  voicemailPhone: { story: 'voicemail', about: 'your phone\'s voicemail list in your hands', options: { count: R(1, 4), playing: R(-1, 3), from: { kind: 'text', max: 16 }, when: { kind: 'text', max: 20 } }, spots: { message1: [360, 400], message2: [360, 520], message3: [360, 640] } },
  streetBelow: { story: 'voicemail', about: 'the wet street below your window: a lamp, a phone box', options: { threat: B() }, spots: { lampPool: [560, 780], phoneBox: [450, 670] } },
  wardrobe: { story: 'voicemail', shared: true, about: 'your wardrobe across the room, door ajar', options: { open: R(0, 1), threat: B() }, spots: { gap: [360, 640], floor: 1170 } },
};

// WHERE PEOPLE ARE (owner 2026-12-03: "the villain jumps between places with no explanation"). Every place has the
// area you stand in when it is on screen (`area`, a list when it can be either) and the areas where someone drawn in it
// is (`shows`). `remote` = a screen or camera: you can be anywhere while you look at it. Areas connect only as LINKS
// says; the villain moves one link at a time, and every move is shown or heard (writer/validate.mjs checks it).
const P = (area, shows = area, remote = false) => ({ area: [].concat(area), shows: [].concat(shows), remote });
export const PLACE_AREAS = {
  courtyardWindow: P('flat', ['courtyard', 'blockAcross']), towerBlock: P('courtyard', ['courtyard', 'lobby'], true),
  lobbyCam: P('lobby', 'lobby', true), stairCam: P('stairwell', 'stairwell', true), frontDoor: P('flat'), peephole: P('flat', 'flatLanding'),
  bedroom: P('bedroom'), underBed: P('bedroom'), landing: P('landing', ['landing', 'hall']), kitchenWindow: P('kitchen', ['kitchen', 'garden']),
  bedPhone: P('bedroom', 'frontPath', true), porch: P('frontPath', 'frontPath', true), gardenCam: P('garden', 'garden', true), backDoor: P('kitchen', ['kitchen', 'garden']),
  livingRoom: P('livingRoom'), nursery: P('nursery', 'nursery', true), nurseryDoor: P('landing', ['landing', 'nursery']), alarmPanel: P('hall'),
  petrolStation: P('car', 'forecourt'), driverPOV: P('car'), mirrorClose: P('car'), layBy: P(['layBy', 'car'], ['layBy', 'car']),
  carriage: P('carriage'), trainWindow: P('carriage'), stopDisplay: P('carriage'), connectingDoor: P('carriage', ['carriage', 'nextCarriage']), platform: P(['carriage', 'platform'], 'platform'),
  cctvWall: P('securityRoom', ['securityRoom', 'mallCorridor']), mallCorridor: P('mallCorridor'), mannequinClose: P('mallCorridor'), staffCorridor: P('staffCorridor'),
  grandmaKitchen: P('kitchen', ['kitchen', 'garden']), rulesNote: P('kitchen', 'kitchen', true), cellarDoor: P(['hall', 'kitchen'], 'hall'), hallMirror: P('hall'), gardenWindow: P('kitchen', 'garden'),
  voicemailPhone: P('bedroom', 'bedroom', true), streetBelow: P('bedroom', 'street'), wardrobe: P('bedroom'),
};
export const LINKS = [
  ['bedroom', 'landing'], ['landing', 'hall'], ['landing', 'nursery'], ['hall', 'kitchen'], ['hall', 'livingRoom'], ['kitchen', 'livingRoom'], ['kitchen', 'garden'],
  ['hall', 'frontPath'], ['frontPath', 'street'], ['garden', 'street'], ['hall', 'cellar'], ['kitchen', 'cellar'],
  ['flat', 'flatLanding'], ['flatLanding', 'stairwell'], ['stairwell', 'lobby'], ['lobby', 'courtyard'], ['courtyard', 'blockAcross'],
  ['car', 'forecourt'], ['car', 'layBy'], ['carriage', 'nextCarriage'], ['carriage', 'platform'],
  ['securityRoom', 'staffCorridor'], ['staffCorridor', 'mallCorridor'],
];
export const linked = (a, b) => a === b || LINKS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
/** the areas a story's places touch (for the writer) */
export const areasFor = (scenario) => [...new Set(setsFor(scenario).flatMap((id) => [...PLACE_AREAS[id].area, ...PLACE_AREAS[id].shows]))];

/** the places a story may use: its own + the shared ones */
export const setsFor = (scenario) => Object.entries(SET_MENU).filter(([, s]) => s.story === scenario || s.shared).map(([id]) => id);
