// ACTION LIBRARY DEMO (owner 2026-12-03): 12 villain actions in 12 places, no voice. Each card names the action.
const card = (title, detail) => ({ title, detail });
const beat = (title, detail, shot) => ({ min: 2.5, step: card(title, detail), shots: [{ ...shot, w: 1 }] });

export const story = {
  id: 'actions-demo',
  clock: '02:14',
  bed: 'house',
  villain: { coat: '#1c1a1e', coatShade: '#121014', skin: '#d6d0c4', look: 'hood' },
  end: { title: 'ACTIONS', sub: '12 OF 24', cta: 'MORE TO COME' },
  beats: [
    beat('PEEK ROUND A DOOR', 'peekDoor · right side, slow', { set: 'landing', o: { threat: 0 }, zoom: 1.4, at: [420, 760], act: [{ a: 'peekDoor', edge: 452, x: 452, y: 900, size: 0.62, side: 1, light: 0.7, from: 0.1, to: 0.7 }] }),
    beat('CRAWL ACROSS THE FLOOR', 'crawl · left to right', { set: 'bedroom', o: { threat: 0 }, zoom: 1.3, at: [360, 1050], act: [{ a: 'crawl', x: 60, y: 1190, size: 0.7, side: 1, distance: 420, speed: 1.2, light: 0.75 }], sfx: [] }),
    beat('AT THE END OF THE BED', 'standAtBedEnd · very still', { set: 'bedroom', o: { threat: 0 }, zoom: [1.0, 1.25], at: [470, 800], act: [{ a: 'standAtBedEnd', x: 470, y: 1220, size: 0.95, light: 0.6 }] }),
    beat('KNOCKING ON THE WINDOW', 'knockWindow · one knuckle', { set: 'kitchenWindow', o: { threat: 0 }, zoom: 1.3, at: [300, 460], act: [{ a: 'knockWindow', x: 250, y: 440, size: 1.1, side: 1, speed: 1, light: 0.55 }] }),
    beat('WALKING TOWARD YOU', 'walkToward · far to close', { set: 'mallCorridor', o: { threat: 0 }, act: [{ a: 'walkToward', x: 360, y: 780, size: 0.3, grow: 4.5, drop: 500, speed: 0.8, light: 0.9 }] }),
    beat('HEAD TILT', 'headTilt · too far', { set: 'carriage', o: { threat: 0 }, zoom: 1.6, at: [360, 700], act: [{ a: 'headTilt', x: 360, y: 980, size: 0.75, side: -1, light: 0.95 }] }),
    beat('REACH FROM UNDER THE BED', 'reachUnder · from the right', { set: 'bedroom', o: { threat: 0 }, zoom: 2.0, at: [470, 990], act: [{ a: 'reachUnder', edge: 640, x: 640, y: 1000, size: 0.8, side: -1, light: 0.8 }] }),
    beat('SITTING IN YOUR CHAIR', 'sitChair · head turns', { set: 'livingRoom', zoom: 1.25, at: [500, 900], act: [{ a: 'sitChair', x: 560, y: 1160, size: 0.75, side: -1, light: 0.75 }] }),
    beat('RUNNING PAST', 'runPast · blur across the corridor', { set: 'staffCorridor', o: { threat: 0 }, zoom: 1.6, at: [360, 680], act: [{ a: 'runPast', y: 830, size: 0.42, side: 1, light: 0.9, from: 0.3, to: 0.6 }] }),
    beat('ONLY IN THE FLASHES', 'flashReveal · strobe', { set: 'platform', o: { threat: 0 }, zoom: 1.2, at: [360, 760], act: [{ a: 'flashReveal', x: 300, y: 960, size: 0.65, speed: 1.4 }] }),
    beat('BEHIND YOU IN THE GLASS', 'inReflection · fades in', { set: 'trainWindow', o: { threat: 0 }, act: [{ a: 'inReflection', rect: [40, 180, 640, 860], x: 470, y: 1190, size: 1.25, light: 1 }] }),
    beat('HANGING FROM THE CEILING', 'hangDown · drops into view', { set: 'nurseryDoor', o: { threat: 0, open: 0.4 }, zoom: 1.2, at: [360, 600], act: [{ a: 'hangDown', x: 360, y: 540, size: 1, light: 0.8, from: 0.1, to: 0.6 }] }),
  ],
};
