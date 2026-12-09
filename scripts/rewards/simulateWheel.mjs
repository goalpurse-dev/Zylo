// REWARDS WHEEL: simulate N spins with the server's own roll (secureRoll + prizeForRoll, crypto randomness) and print
// the real percentages next to the promised odds. Free, local.   node scripts/rewards/simulateWheel.mjs [1000000]
import { webcrypto } from "node:crypto";
import { PRIZES, levelNeed, levelOf, oddsText, prizeForRoll, secureRoll } from "../../supabase/functions/_shared/wheel/config.js";

const N = Number(process.argv[2] ?? 1_000_000);
// random numbers in big batches (same source as the server: getRandomValues), for speed
const buf = new Uint32Array(16_384);
let i = buf.length;
const next = () => { if (i >= buf.length) { webcrypto.getRandomValues(buf); i = 0; } return buf[i++]; };
const hits = Object.fromEntries(PRIZES.map((p) => [p.id, 0]));
const t0 = Date.now();
for (let n = 0; n < N; n++) hits[prizeForRoll(secureRoll(next)).id]++;
console.log(`${N.toLocaleString("en")} spins in ${Date.now() - t0} ms\n`);
console.log("prize".padEnd(22), "promised".padStart(9), "real".padStart(9), "count".padStart(10));
for (const p of PRIZES) console.log(p.name.padEnd(22), oddsText(p).padStart(9), `${(hits[p.id] / N * 100).toFixed(3)}%`.padStart(9), hits[p.id].toLocaleString("en").padStart(10));
// every roll value maps to exactly one prize, and the 10,000 values split exactly as promised
const exact = Object.fromEntries(PRIZES.map((p) => [p.id, 0]));
for (let r = 0; r < 10_000; r++) exact[prizeForRoll(r).id]++;
console.log("\nexact split of the 10,000 roll values:", PRIZES.map((p) => `${p.id} ${exact[p.id]}`).join(", "));
console.log("levels (credits to the next level):", [1, 2, 3, 4, 5, 6].map((l) => `${l}->${l + 1}: ${levelNeed(l)}`).join(", "));
console.log("check: 300 spent ->", JSON.stringify(levelOf(300)), "| 1,099 ->", JSON.stringify(levelOf(1099)), "| 1,100 ->", JSON.stringify(levelOf(1100)));
