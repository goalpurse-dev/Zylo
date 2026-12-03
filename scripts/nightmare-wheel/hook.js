// NIGHTMARE WHEEL: the hook's maths (pure; the page draws it, Node places the tick sounds from the same numbers).
// Two horizontal card reels: top = NIGHTMARE (what hunts you), bottom = SAVIOR (what saves you). Each spins fast,
// slows (ease-out), crawls past the neighbour card (near miss) and lands on the rigged pick. Then the VS screen.
// Zero AI cost: captions + sounds only, so it can be rendered on its own (a free preview later).

export const ROSTER = {
  nightmares: [
    { id: 'bloody_mary', name: 'Bloody Mary', rarity: 'legendary', power: 66 }, { id: 'la_llorona', name: 'La Llorona', rarity: 'rare', power: 61 },
    { id: 'rougarou', name: 'Rougarou', rarity: 'rare', power: 63 }, { id: 'krampus', name: 'Krampus', rarity: 'legendary', power: 68 },
    { id: 'kuchisake_onna', name: 'Kuchisake-onna', rarity: 'legendary', power: 65 }, { id: 'dullahan', name: 'Dullahan', rarity: 'rare', power: 64 },
    { id: 'naekki', name: 'Näkki', rarity: 'rare', power: 58 }, { id: 'jersey_devil', name: 'Jersey Devil', rarity: 'common', power: 55 },
    { id: 'el_cuco', name: 'El Cuco', rarity: 'common', power: 52 }, { id: 'strigoi', name: 'Strigoi', rarity: 'rare', power: 60 },
  ],
  saviors: [
    { id: 'medusa', name: 'Medusa', rarity: 'legendary', power: 69 }, { id: 'tonttu', name: 'Tonttu', rarity: 'rare', power: 48 },
    { id: 'domovoi', name: 'Domovoi', rarity: 'common', power: 45 }, { id: 'baku', name: 'Baku', rarity: 'rare', power: 54 },
    { id: 'golem', name: 'Golem', rarity: 'rare', power: 67 }, { id: 'cerberus', name: 'Cerberus', rarity: 'legendary', power: 70 },
    { id: 'kitsune', name: 'Kitsune', rarity: 'legendary', power: 62 }, { id: 'gargoyle', name: 'Gargoyle', rarity: 'common', power: 57 },
    { id: 'death', name: 'Death', rarity: 'legendary', power: 70 }, { id: 'baba_yaga', name: 'Baba Yaga', rarity: 'rare', power: 59 },
  ],
};

// timing (seconds from the start of the video)
export const HOOK = { top: { start: 0.15, spin: 2.25 }, bottom: { start: 2.75, spin: 2.25 }, vs: { start: 5.35, dur: 1.85 } };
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
  const cards = [];
  for (let i = 0; i < travel + 4; i++) cards.push(rest[(i * 7 + seed) % rest.length]);
  cards[travel] = pick;
  // the near-miss neighbour is a strong card (legendary if there is one)
  const strong = rest.find((c) => c.rarity === 'legendary') ?? rest[0];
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

export const HOOK_CAPTIONS = [
  { at: HOOK.top.start + 0.1, words: ['ONE', 'WHEEL', 'PICKS', 'WHAT', '[HUNTS]', 'YOU.'], every: 0.22 },
  { at: HOOK.bottom.start + 0.1, words: ['THE', 'OTHER', 'PICKS', 'WHAT', '{SAVES}', 'YOU.'], every: 0.22 },
];
