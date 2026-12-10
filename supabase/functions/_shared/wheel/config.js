// REWARDS: SPIN THE WHEEL + LEVELS (owner 2026-12-09). One set of rules for the server (wheel-api, the four video APIs
// that take a prize), the site and the tests. Not the older "Rewards" program (_shared/rewards: credits for views and
// invites); this one is the wheel. Switch: REWARDS_ACCESS = owner (default) | all | off.
//
// PRIZES: one free video of a template at its standard length. The server rolls (crypto randomness, wheel-api), once
// per earned spin: the database keeps the first result, so a refresh or Back can never roll again.
// LEVELS: a bar that fills with credits SPENT (not bought). Users never see the numbers, only the bar.

// odds in basis points (out of 10,000): 48.5 % + 48.5 % + 1.35 % + 1.35 % + 0.3 % = 100 %
export const PRIZES = Object.freeze([
  { id: "reddit", template: "clipping-reddit", name: "Reddit Story", label: "Free Reddit Story video", length: 60, bp: 4850, color: "#FF5C35", kind: "clipping" },
  { id: "document", template: "clipping-document", name: "Document Story", label: "Free Document Story video", length: 60, bp: 4850, color: "#4C8DFF", kind: "clipping" },
  { id: "scary", template: "scary-stories", name: "Scary Story", label: "Free Scary Story episode", length: 75, bp: 135, color: "#B3122E", kind: "short-form" },
  { id: "nightmare", template: "nightmare-wheel", name: "Nightmare Wheel", label: "Free Nightmare Wheel video", length: 60, bp: 135, color: "#7B2FF7", kind: "short-form" },
  { id: "town", template: "in-this-town", name: "In This Town", label: "Free In This Town video", length: 60, bp: 30, color: "#F5C542", kind: "short-form", grand: true },
]);
export const ODDS_TOTAL = 10_000;
export const prizeById = (id) => PRIZES.find((p) => p.id === id) ?? null;
export const prizeForTemplate = (template) => PRIZES.find((p) => p.template === template) ?? null;
/** the odds as people read them: "48.5%" */
export const oddsText = (p) => `${+(p.bp / 100).toFixed(2)}%`;

/**
 * (LAUNCH 2026-12-10) the prizes the server can roll now. While the In This Town prize is paused (WHEEL_TOWN_PRIZE off,
 * the default, until its prize hook is live in the engine) it is never awarded: its 0.3 % goes half to Reddit Story,
 * half to Document Story, and the wheel shows its slice grey, "Coming soon".
 */
export function activePrizes(townOn = false) {
  if (townOn) return PRIZES;
  const town = PRIZES.find((p) => p.grand);
  const half = (town?.bp ?? 0) / 2;
  return Object.freeze(PRIZES.filter((p) => !p.grand).map((p) => (p.id === "reddit" ? { ...p, bp: p.bp + Math.ceil(half) } : p.id === "document" ? { ...p, bp: p.bp + Math.floor(half) } : p)));
}
/** a roll 0..9999 -> the prize it lands on (cumulative odds in the given list's order) */
export function prizeForRoll(roll, prizes = PRIZES) {
  let acc = 0;
  for (const p of prizes) { acc += p.bp; if (roll < acc) return p; }
  return prizes[0];
}
/**
 * a fair roll 0..9999 from secure random bytes: rejection sampling, so every value is exactly equally likely.
 * randomUint32: () => a uniformly random 32-bit unsigned integer (crypto.getRandomValues on the server)
 */
export function secureRoll(randomUint32) {
  const limit = Math.floor(0x1_0000_0000 / ODDS_TOTAL) * ODDS_TOTAL; // the largest multiple of 10,000 below 2^32
  for (;;) { const x = randomUint32() >>> 0; if (x < limit) return x % ODDS_TOTAL; }
}
export const cryptoUint32 = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; };

// ---------------------------------------------------------------- LEVELS
// credits spent to go from level n to n+1 (the count starts over each level): 300, 800, 1,500, 2,500, then +1,000 each
export function levelNeed(level) {
  const L = Math.max(1, Math.floor(level));
  if (L === 1) return 300;
  if (L === 2) return 800;
  if (L === 3) return 1500;
  return 2500 + 1000 * (L - 4);
}
/** total credits spent -> { level, progress 0..1 } (never the credit numbers: the site shows only the bar) */
export function levelOf(spent) {
  let left = Math.max(0, Math.floor(Number(spent) || 0)), level = 1;
  while (left >= levelNeed(level) && level < 999) { left -= levelNeed(level); level++; }
  return { level, progress: Math.min(0.999, left / levelNeed(level)) };
}

// ---------------------------------------------------------------- SETTINGS
export const REWARDS = Object.freeze({
  prizesPerDayDefault: 1000,  // prize videos started per UTC day across ALL users (REWARDS_PRIZES_PER_DAY; LAUNCH 2026-12-10: 1000, the code default because of the secret limit)
  onboardingMaxAgeDays: 14,   // the onboarding spin: accounts younger than this (owners always)
  reserveMinutes: 15,         // a prize taken by a start that never made its job goes back after this
  emailSpinDays: 7,           // (LAUNCH 2026-12-10) a spin given by email expires after this many days
});
/** "Expires in 3 days" / "Expires today" for an unspun spin with an expiry (null = none) */
export function expiresText(expiresAt, now = Date.now()) {
  const t = Date.parse(expiresAt ?? "");
  if (!Number.isFinite(t)) return null;
  if (t - now < 86_400_000) return t > now ? "Expires today" : "Expired";
  const days = Math.ceil((t - now) / 86_400_000);
  return days === 1 ? "Expires in 1 day" : `Expires in ${days} days`;
}
