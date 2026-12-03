// SCARY STORIES: what one episode really costs us, and its price (owner 2026-12-03).
//
// The owner's rule: our full cost of one episode under $0.50 -> charge 3x; $0.50 or more -> 2x. Zyvo's credit rule:
// the user pays $0.02 a credit (CREDIT.userUsd, the same as Blocky Worlds / Cutaway), so
//   credits per episode = ceil(cost x multiplier / $0.02).
//
// MEASURED on the owner's laptop 2026-12-03 (Ryzen 7 7735HS, one 42.4 s episode, VOICEMAIL): the free Kokoro voice for
// all 18 lines 31 s, the full render 51 s, the delivered MP4 4.7 MB. The writer's prompt: the 9 stories as examples
// (35 KB = ~9.5k tokens) + the place menu and rules (~2.5k tokens), one episode out (~1.5k tokens + thinking).
// The writer and the server figures are ESTIMATES until the 5 test scripts are logged: replace them with what the cost
// ledger measures, and the price follows.
// Zyvo's credit rule: the user pays $0.02 a credit (= CREDIT.userUsd in blockyWorlds/pricing.js; a test keeps them equal)
export const CREDIT_USER_USD = 0.02;

// MEASURED 2026-12-03, look 2 (70-80 s episodes, 4 writer runs): writer cold cache $0.100 / $0.122, rewrite $0.160,
// warm + one repair round $0.096; a warm one-call run ~$0.055. Laptop render ~2 min for 79 s. Average taken: $0.10.
// The owner set 15 credits (styles.js SCARY_EPISODE_PRICE): 3x at $0.10.
export const SCARY_COST = Object.freeze({
  // the AI writer (Claude Sonnet 5.5, $2 / $10 per 1M; its ~12k-token system prompt cached at $0.20 / 1M on reads):
  // ~1k uncached in + ~12k cached in + ~4k out (with thinking) = ~$0.045, + a repair round about 1 time in 3 (~$0.02)
  writerUsd: 0.1,
  // the free local voice and the render run on a Fly performance-2x machine started for the job and stopped after
  // ($0.0000248 a second at Fly's list price): laptop 31 s voice + 51 s render, taken as 2.5x slower on 2 CPUs, plus
  // ~45 s start (machine, Chrome, voice model) = ~250 s
  serverSec: 330,
  serverUsdPerSec: 0.0000248,
  // the MP4 (~5 MB) in storage and its plays (Supabase egress), the finished file's upload
  storageUsd: 0.003,
  // retries: a script that fails its checks twice, or a render that fails, is made again (share of all episodes)
  retryShare: 0.1,
});

export function scaryEpisodeCost(c = SCARY_COST) {
  const server = c.serverSec * c.serverUsdPerSec;
  const once = c.writerUsd + server + c.storageUsd;
  const total = once * (1 + c.retryShare);
  return { writer: c.writerUsd, server: Number(server.toFixed(4)), storage: c.storageUsd, retries: Number((once * c.retryShare).toFixed(4)), total: Number(total.toFixed(4)) };
}

/** the owner's multiplier: 3x under $0.50 of our cost, 2x from $0.50 */
export const scaryMultiplier = (costUsd) => (costUsd < 0.5 ? 3 : 2);

/** credits for one episode, by the owner's rule and Zyvo's credit rule */
export function scaryEpisodeCredits(costUsd = scaryEpisodeCost().total) {
  return Math.ceil((costUsd * scaryMultiplier(costUsd)) / CREDIT_USER_USD - 1e-9);
}
