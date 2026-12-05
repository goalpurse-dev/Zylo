// NIGHTMARE WHEEL: the hook's maths (pure; the page draws it, Node places the tick sounds from the same numbers).
// Two horizontal card reels: top = NIGHTMARE (what hunts you), bottom = SAVIOR (what saves you). Each spins fast,
// slows (ease-out), crawls past the neighbour card (near miss) and lands on the rigged pick. Then the VS screen.
// Zero AI cost: captions + sounds only, so it can be rendered on its own (a free preview later).

// fame: 3 = known worldwide, 2 = well known, 1 = regional. The spin pick and the filler cards both use it, so famous
// characters come up more often while regional ones still appear.
export const ROSTER = {
  nightmares: [
    { id: 'bloody_mary', name: 'Bloody Mary', rarity: 'legendary', power: 66, fame: 3 }, { id: 'la_llorona', name: 'La Llorona', rarity: 'rare', power: 61, fame: 2 },
    { id: 'rougarou', name: 'Werewolf', rarity: 'rare', power: 63, fame: 3 }, { id: 'krampus', name: 'Krampus', rarity: 'legendary', power: 68, fame: 2 },
    { id: 'kuchisake_onna', name: 'Kuchisake-onna', rarity: 'legendary', power: 65, fame: 1 }, { id: 'dullahan', name: 'Headless Horseman', rarity: 'rare', power: 64, fame: 3 },
    { id: 'naekki', name: 'Näkki', rarity: 'rare', power: 58, fame: 1 }, { id: 'jersey_devil', name: 'Jersey Devil', rarity: 'common', power: 55, fame: 1 },
    { id: 'el_cuco', name: 'El Cuco', rarity: 'common', power: 52, fame: 1 }, { id: 'strigoi', name: 'Vampire', rarity: 'rare', power: 60, fame: 3 },
    { id: 'chupacabra', name: 'Chupacabra', rarity: 'common', power: 54, fame: 2 }, { id: 'mummy', name: 'Mummy', rarity: 'rare', power: 62, fame: 3 },
  ],
  saviors: [
    { id: 'medusa', name: 'Medusa', rarity: 'legendary', power: 69, fame: 3 }, { id: 'tonttu', name: 'Tonttu', rarity: 'rare', power: 48, fame: 1 },
    { id: 'domovoi', name: 'Domovoi', rarity: 'common', power: 45, fame: 1 }, { id: 'baku', name: 'Baku', rarity: 'rare', power: 54, fame: 1 },
    { id: 'golem', name: 'Golem', rarity: 'rare', power: 67, fame: 2 }, { id: 'cerberus', name: 'Cerberus', rarity: 'legendary', power: 70, fame: 3 },
    { id: 'kitsune', name: 'Kitsune', rarity: 'legendary', power: 62, fame: 2 }, { id: 'gargoyle', name: 'Gargoyle', rarity: 'common', power: 57, fame: 2 },
    { id: 'death', name: 'Death', rarity: 'legendary', power: 70, fame: 3 }, { id: 'baba_yaga', name: 'Baba Yaga', rarity: 'rare', power: 59, fame: 2 },
  ],
};

const FAME_WEIGHT = { 3: 5, 2: 3, 1: 2 };

/** weighted spin pick (famous ~2.5x as likely as regional). rand: () => [0,1). exclude: ids not allowed */
export function spinPick(list, rand = Math.random, exclude = []) {
  const pool = list.filter((c) => !exclude.includes(c.id));
  const total = pool.reduce((s, c) => s + FAME_WEIGHT[c.fame ?? 1], 0);
  let r = rand() * total;
  for (const c of pool) { r -= FAME_WEIGHT[c.fame ?? 1]; if (r < 0) return c.id; }
  return pool[pool.length - 1].id;
}

// timing (seconds from the start of the video)
// (owner 2026-12-05) the narrator says the hook lines and each landed name is whispered, so the VS waits for the
// savior's whisper: top lands 2.4 s, line 2 from 3.3 s, bottom lands 5.0 s, VS hit 6.0 s, question, story at 8.2 s
export const HOOK = { top: { start: 0.15, spin: 2.25 }, bottom: { start: 2.75, spin: 2.25 }, vs: { start: 6.0, dur: 2.2 } };
HOOK.end = HOOK.vs.start + HOOK.vs.dur;

const easeOut = (u) => 1 - Math.pow(1 - u, 3.2);

/**
 * reel position in cards (0 = the first card centred) at time t into the spin.
 * travel: whole cards to the pick. Fast phase -> stops near the neighbour (travel - 1.18) -> crawls to the pick
 * with a tiny overshoot and settle.
 */
export function reelPos(t, spin, travel) {
  const fast = spin * 0.7, crawl = spin - fast;
  if (t <= 0) return 0;
  if (t < fast) return (travel - 1.18) * easeOut(t / fast);
  if (t < spin) {
    const u = (t - fast) / crawl;
    const s = u * u * (3 - 2 * u);
    return travel - 1.18 + 1.24 * s;
  }
  const after = t - spin;
  return travel + 0.06 * Math.exp(-after * 9) * Math.cos(after * 22);
}

/** the card strip of a reel: fillers from the rest of the roster, the pick at index `travel` */
export function reelCards(list, pickId, travel = 18, seed = 7) {
  const rest = list.filter((c) => c.id !== pickId);
  const pick = list.find((c) => c.id === pickId) ?? list[0];
  // fillers alternate famous (fame >= 2) and regional (fame 1) so both kinds flash past; no card twice in a row
  const famous = rest.filter((c) => (c.fame ?? 1) >= 2), regional = rest.filter((c) => (c.fame ?? 1) < 2);
  const lanes = [famous.length ? famous : rest, regional.length ? regional : rest];
  const cards = [];
  for (let i = 0; i < travel + 4; i++) {
    const lane = lanes[i % 2];
    let c = lane[(Math.floor(i / 2) * 5 + seed) % lane.length];
    if (cards.length && cards[cards.length - 1].id === c.id) c = lane[(Math.floor(i / 2) * 5 + seed + 1) % lane.length];
    cards.push(c);
  }
  cards[travel] = pick;
  // the near-miss neighbour is a strong, famous card (legendary if there is one)
  const strong = rest.find((c) => c.rarity === 'legendary' && (c.fame ?? 1) >= 2) ?? rest.find((c) => c.rarity === 'legendary') ?? rest[0];
  cards[travel - 1] = strong;
  return cards;
}

/** tick times (a card centre passing the selector) with their speed (cards/s), for the sound */
export function reelTicks(spin, travel) {
  const out = [];
  let last = 0;
  for (let t = 0; t <= spin; t += 1 / 480) {
    const p = reelPos(t, spin, travel);
    const n = Math.floor(p + 0.5);
    if (n > last) { out.push([t, (reelPos(t + 0.01, spin, travel) - p) / 0.01]); last = n; }
  }
  return out;
}

// spoken by the narrator; the caption words follow the voice (every = line length / words, set by the render)
export const HOOK_CAPTIONS = [
  { at: 0.25, words: ['ONE', 'WHEEL', 'PICKS', 'WHAT', '[HUNTS]', 'YOU.'], every: 0.26 },
  { at: 3.3, words: ['THE', 'OTHER', 'PICKS', 'WHAT', '{SAVES}', 'YOU.'], every: 0.26 },
];
export const HOOK_QUESTION_AT = 0.3; // into the VS screen
export const NAME_AT = 0.08;         // whisper after a card lands
