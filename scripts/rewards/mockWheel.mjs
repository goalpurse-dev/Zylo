// THE REWARDS WHEEL in local test mode (owner 2026-12-09): scripts/clipping/localServer.mjs answers the page's
// wheel_* actions with this, so the wheel, the inbox, the level meter and a prize start can be tried on localhost
// (?mock=1) without the database. Same rules as wheel-api + the migration (supabase/functions/_shared/wheel/config.js):
// secure roll on the "server", the first result of a spin is kept, a prize is reserved by a start, used when the job
// is done, back to ready when it fails. In memory: a restart resets it.
//   wheel_dev { spend, force, reset }  local only: count credits as spent (level meter), force the next roll's prize
import { randomUUID } from "node:crypto";
// (LAUNCH 2026-12-10) WHEEL_TOWN_PRIZE=on in the local server's env plays the grand prize; default off (grey, never won)
const TOWN_ON = () => ["on", "all", "true", "1"].includes(String(process.env.WHEEL_TOWN_PRIZE ?? "off").toLowerCase());
import { activePrizes, cryptoUint32, levelOf, prizeById, prizeForRoll, secureRoll } from "../../supabase/functions/_shared/wheel/config.js";

const users = new Map();
const keyOf = (mockUser) => (mockUser === "new" || mockUser === "paid" ? mockUser : "local");
function acct(mockUser) {
  const k = keyOf(mockUser);
  if (!users.has(k)) users.set(k, { spent: 0, awarded: null, spins: [], prizes: [], force: null });
  return users.get(k);
}
const view = (p) => { const d = prizeById(p.prize); return { id: p.id, prize: p.prize, template: p.template, length: p.length_sec, label: d?.label ?? "Free video", name: d?.name ?? p.template, grand: d?.grand === true, status: p.status, createdAt: p.created_at }; };

/** credits spent by a mock account (the profiles trigger in production) */
export function wheelSpend(mockUser, credits) { if (credits > 0) acct(mockUser).spent += credits; }

/** a start that uses a prize: checks it is this user's, ready and for this template; reserves it (throws like takePrize) */
export function wheelTakePrize(mockUser, prizeId, template) {
  const p = acct(mockUser).prizes.find((x) => x.id === prizeId);
  if (!p || p.status !== "ready") throw Object.assign(new Error("That prize is not available any more."), { status: 409, code: "PRIZE_GONE" });
  if (p.template !== template) throw Object.assign(new Error("That prize is for another template."), { status: 409, code: "PRIZE_TEMPLATE" });
  p.status = "reserved"; p.reserved_at = Date.now();
  return p;
}
export const wheelAttachPrize = (p, jobId) => { if (p) p.job_id = jobId; };
export const wheelReleasePrize = (p) => { if (p) { p.status = "ready"; p.job_id = null; } };

async function settle(a, loadJob) {
  for (const p of a.prizes) {
    if (p.status !== "reserved") continue;
    if (!p.job_id) { if (Date.now() - p.reserved_at > 15 * 60_000) wheelReleasePrize(p); continue; }
    // (Part B) a job file that cannot be read right now (the renderer is writing it) is NOT a failure: ask again later
    // (localServer.loadJob answers null for a missing file AND for one it cannot parse yet): only after 15 min is it gone
    const j = await loadJob(p.job_id).catch(() => null);
    if (!j) { if (Date.now() - p.reserved_at > 15 * 60_000) wheelReleasePrize(p); continue; }
    if (j.status === "done") p.status = "used";
    else if (j.status === "failed") wheelReleasePrize(p);
  }
}

/** the page's wheel_<action> calls */
export async function wheelApi(action, body, { loadJob }) {
  const a = acct(body?.mockUser);
  if (action === "access") return { allowed: true, local: true };
  if (action === "state") {
    await settle(a, loadJob);
    const lv = levelOf(a.spent);
    const newLevels = [];
    if (a.awarded == null) a.awarded = lv.level; // first look: the baseline, no backlog spins
    for (let n = a.awarded + 1; n <= lv.level; n++) { a.spins.push({ id: randomUUID(), source: `level:${n}`, prize: null, created_at: new Date().toISOString() }); newLevels.push(n); }
    a.awarded = Math.max(a.awarded, lv.level);
    const hasOnboarding = a.spins.some((s) => s.source === "onboarding");
    return {
      allowed: true,
      level: { level: lv.level, progress: Math.round(lv.progress * 100) / 100 },
      newLevels,
      spins: a.spins.filter((s) => !s.prize && !(s.expires_at && Date.parse(s.expires_at) <= Date.now())).map((s) => ({ id: s.id, source: s.source, expiresAt: s.expires_at ?? null })),
      prizes: a.prizes.filter((p) => p.status !== "used").map(view),
      onboarding: hasOnboarding ? "has" : keyOf(body?.mockUser) === "paid" ? "no" : "earn",
      odds: activePrizes(TOWN_ON()).map((p) => ({ id: p.id, name: p.name, bp: p.bp, grand: p.grand === true })),
      townPrize: TOWN_ON(),
    };
  }
  if (action === "earn") {
    if (body.source !== "onboarding") throw Object.assign(new Error("Bad request."), { status: 400, code: "BAD_INPUT" });
    let s = a.spins.find((x) => x.source === "onboarding");
    if (!s) { s = { id: randomUUID(), source: "onboarding", prize: null, created_at: new Date().toISOString() }; a.spins.push(s); }
    return { spin: { id: s.id, source: s.source, spun: Boolean(s.prize) } };
  }
  if (action === "spin") {
    const s = a.spins.find((x) => x.id === body.spinId);
    if (!s) throw Object.assign(new Error("That spin was not found."), { status: 404, code: "NO_SPIN" });
    if (s.prize) return { prize: view(a.prizes.find((p) => p.id === s.prize)), fresh: false }; // the first result stays
    if (s.expires_at && Date.parse(s.expires_at) <= Date.now()) throw Object.assign(new Error("This spin has expired."), { status: 410, code: "SPIN_EXPIRED" });
    const def = a.force ? prizeById(a.force) : prizeForRoll(secureRoll(cryptoUint32), activePrizes(TOWN_ON()));
    a.force = null;
    const p = { id: randomUUID(), prize: def.id, template: def.template, length_sec: def.length, status: "ready", job_id: null, created_at: new Date().toISOString() };
    a.prizes.push(p); s.prize = p.id;
    return { prize: view(p), fresh: true };
  }
  if (action === "dev") {
    if (body.reset) users.delete(keyOf(body?.mockUser));
    const b = acct(body?.mockUser);
    if (Number(body.spend) > 0) b.spent += Number(body.spend);
    if (body.force && prizeById(body.force)) b.force = body.force;
    // (LAUNCH 2026-12-10) a gift spin like the email one (expires in 7 days, or giftDays)
    if (body.giftSpin) b.spins.push({ id: randomUUID(), source: "email-launch-dec", prize: null, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + Number(body.giftDays ?? 7) * 86_400_000).toISOString() });
    return { spent: b.spent, level: levelOf(b.spent), force: b.force };
  }
  throw Object.assign(new Error("Unknown action."), { status: 400, code: "BAD_INPUT" });
}
