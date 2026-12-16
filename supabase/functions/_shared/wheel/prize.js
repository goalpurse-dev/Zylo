// A WHEEL PRIZE used by a video start (owner 2026-12-09): clipping-api (Reddit / Document Story), scary-api,
// nightmare-wheel-api, blocky-worlds-api. The start passes body.prizeId; the prize must be this account's, ready, and for
// this template. Then the video starts with 0 credits charged, and the prize follows the job (wheel_settle: done = used,
// failed = back in the inbox). Only while REWARDS_ACCESS lets the account in.
import { REWARDS } from "./config.js";
import { studioV2Allowed } from "../studioV2/access.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const env = (k) => { try { return globalThis.Deno?.env.get(k) ?? undefined; } catch { return undefined; } };
// (LAUNCH 2026-12-10) default "all": the project is at Supabase's 100-secret limit, so the launch value is the code
// default; REWARDS_ACCESS (owner | all | off) still wins when set (a rollback needs a free secret slot first)
export const rewardsMode = () => env("REWARDS_ACCESS") ?? "all";
/** (LAUNCH 2026-12-10) WHEEL_TOWN_PRIZE = on | off (default): may the wheel award the In This Town grand prize? */
export const townPrizeOn = () => ["on", "all", "true", "1"].includes(String(env("WHEEL_TOWN_PRIZE") ?? "off").trim().toLowerCase());
export const prizesPerDay = () => Math.max(0, Number(env("REWARDS_PRIZES_PER_DAY") ?? REWARDS.prizesPerDayDefault));
export const rewardsAllowed = ({ user, owners = [], testers = [] }) => studioV2Allowed({ mode: rewardsMode(), user, owners, testers });

export class PrizeError extends Error {
  constructor(code, message, status = 409) { super(message); this.code = code; this.status = status; }
}
const MESSAGES = {
  NO_PRIZE: ["That prize was not found.", 404],
  PRIZE_OTHER_TEMPLATE: ["That prize is for another template.", 409],
  PRIZE_USED: ["That prize is already used (or a video is being made with it).", 409],
  PRIZE_BUSY: ["Prize videos are busy today. Your prize stays in your inbox and works tomorrow.", 503],
};

/**
 * take the prize for a start: returns the prize row (status reserved) or null when no prizeId was sent.
 * admin = a service-role supabase client; user = the auth user (for the switch)
 */
export async function takePrize(admin, { user, owners, testers, prizeId, template }) {
  if (!prizeId) return null;
  if (!UUID.test(String(prizeId)) || !rewardsAllowed({ user, owners, testers })) throw new PrizeError("NO_PRIZE", MESSAGES.NO_PRIZE[0], 404);
  const { data, error } = await admin.rpc("wheel_reserve_prize", { p_user: user.id, p_prize: prizeId, p_template: template, p_cap: prizesPerDay() });
  if (error) {
    const code = /(NO_PRIZE|PRIZE_OTHER_TEMPLATE|PRIZE_USED|PRIZE_BUSY)/.exec(String(error.message))?.[1] ?? "NO_PRIZE";
    throw new PrizeError(code, MESSAGES[code][0], MESSAGES[code][1]);
  }
  return data;
}
/** the start made its job: the prize follows it */
export async function attachPrize(admin, prize, table, jobId) {
  if (!prize) return;
  const { error } = await admin.rpc("wheel_attach_prize", { p_prize: prize.id, p_table: table, p_job: jobId });
  if (error) console.error("[wheel] attach failed (the prize goes back after 15 min):", prize.id, error.message);
}
/** the start failed before making a job: the prize goes straight back */
export async function releasePrize(admin, prize) {
  if (!prize) return;
  const { error } = await admin.rpc("wheel_release_prize", { p_prize: prize.id });
  if (error) console.error("[wheel] release failed (it goes back after 15 min):", prize.id, error.message);
}
