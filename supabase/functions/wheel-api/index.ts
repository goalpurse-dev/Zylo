// deno-lint-ignore-file no-explicit-any
// WHEEL-API: SPIN THE WHEEL + LEVELS (owner 2026-12-09). The rules: _shared/wheel/config.js. The tables and the one-
// result-per-spin promise: migration 20270102110000_rewards_wheel.sql (NOT RUN yet).
// WHO: REWARDS_ACCESS = owner (default: the Blocky owner list + STUDIO_V2_TESTERS) | all | off. Everyone else gets
// { allowed: false } for access and a 404 for anything else, before anything is read or written.
//   access                 -> { allowed }
//   state                  -> { allowed, level: { level, progress }, newLevels: [n...], spins: [{ id, source }],
//                               prizes: [{ id, prize, template, label, status }], onboarding: "earn" | "has" | "no" }
//                             (settles taken prizes first: a made video uses its prize, a failed one gives it back)
//   earn { source: "onboarding" } -> { spin }   one per account, new accounts only (owners always)
//   spin { spinId }        -> { prize, fresh }  the server rolls ONCE (crypto); asking again returns the same prize
// (LAUNCH 2026-12-10) WHEEL_TOWN_PRIZE off (default): In This Town is never rolled (activePrizes), state says
// townPrize: false so the wheel greys that slice. A spin may expire (wheel_spins.expires_at: email spins, 7 days): an
// expired unspun spin is not listed and can't be spun (SPIN_EXPIRED).
// Never returns credit numbers: the level is a level and a bar.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, ok, err } from "../shared/cors.ts";
import { requireUser } from "../shared/auth.ts";
import { blockyOwners } from "../_shared/blockyWorlds/gate.js";
import { studioV2Testers } from "../_shared/studioV2/access.js";
import { isAdmin } from "../_shared/contentMachine/adminGuard.js";
import { REWARDS, activePrizes, cryptoUint32, levelOf, prizeById, prizeForRoll, secureRoll } from "../_shared/wheel/config.js";
import { rewardsAllowed, townPrizeOn } from "../_shared/wheel/prize.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNERS = blockyOwners(Deno.env.get("BLOCKY_WORLDS_OWNER_EMAILS")).map((e: string) => e.toLowerCase());
const TESTERS = studioV2Testers(Deno.env.get("STUDIO_V2_TESTERS"));
const UUID = /^[0-9a-f-]{36}$/i;

const prizeView = (p: any) => {
  const def = prizeById(p.prize);
  return { id: p.id, prize: p.prize, template: p.template, length: p.length_sec, label: def?.label ?? "Free video", name: def?.name ?? p.template, grand: def?.grand === true, status: p.status, createdAt: p.created_at };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return err(req, "Method not allowed", 405);
  let body: any = {};
  try { body = JSON.parse((await req.text()) || "{}"); } catch { return err(req, "Bad request.", 400, { code: "BAD_INPUT" }); }
  const { user: u, authError } = await requireUser(req);
  if (authError || !u) return body?.action === "access" ? ok(req, { allowed: false, guest: true }) : err(req, "Sign in first.", 401, { code: "SIGN_IN" });
  const allowed = rewardsAllowed({ user: u, owners: OWNERS, testers: TESTERS });
  if (body?.action === "access") return ok(req, { allowed });
  if (!allowed) return err(req, "Requested function was not found", 404, { code: "NOT_FOUND" });
  const userId = u.id;
  const owner = isAdmin(u, OWNERS);
  try {
    if (body.action === "state") {
      await admin.rpc("wheel_settle", { p_user: userId });
      const { data: lv } = await admin.from("wheel_levels").select("spent").eq("user_id", userId).maybeSingle();
      const level = levelOf(Number(lv?.spent ?? 0));
      const { data: newLevels } = await admin.rpc("wheel_award_levels", { p_user: userId, p_level: level.level });
      const [{ data: spins }, { data: prizes }] = await Promise.all([
        admin.from("wheel_spins").select("id, source, prize, created_at, expires_at").eq("user_id", userId).order("created_at", { ascending: true }).limit(50),
        admin.from("wheel_prizes").select("*").eq("user_id", userId).neq("status", "used").order("created_at", { ascending: true }).limit(50),
      ]);
      const hasOnboarding = (spins ?? []).some((s: any) => s.source === "onboarding");
      const young = Date.now() - new Date(u.created_at ?? 0).getTime() < REWARDS.onboardingMaxAgeDays * 86_400_000;
      const townOn = townPrizeOn();
      const live = (s: any) => !s.prize && !(s.expires_at && new Date(s.expires_at).getTime() <= Date.now());
      return ok(req, {
        allowed: true,
        level: { level: level.level, progress: Math.round(level.progress * 100) / 100 },
        newLevels: newLevels ?? [],
        spins: (spins ?? []).filter(live).map((s: any) => ({ id: s.id, source: s.source, expiresAt: s.expires_at ?? null })),
        prizes: (prizes ?? []).map(prizeView),
        onboarding: hasOnboarding ? "has" : young || owner ? "earn" : "no",
        odds: activePrizes(townOn).map((p: any) => ({ id: p.id, name: p.name, bp: p.bp, grand: p.grand === true })),
        townPrize: townOn,
      });
    }
    if (body.action === "earn") {
      if (body.source !== "onboarding") return err(req, "Bad request.", 400, { code: "BAD_INPUT" });
      const young = Date.now() - new Date(u.created_at ?? 0).getTime() < REWARDS.onboardingMaxAgeDays * 86_400_000;
      if (!young && !owner) return err(req, "This spin is for new accounts.", 409, { code: "NOT_NEW" });
      const { data, error } = await admin.rpc("wheel_earn_spin", { p_user: userId, p_source: "onboarding" });
      if (error) throw new Error(error.message);
      return ok(req, { spin: { id: data.id, source: data.source, spun: Boolean(data.prize) } });
    }
    if (body.action === "spin") {
      const spinId = String(body.spinId ?? "");
      if (!UUID.test(spinId)) return err(req, "That spin was not found.", 404, { code: "NO_SPIN" });
      // the roll happens here, with secure randomness; the database keeps only the FIRST result for this spin
      const roll = secureRoll(cryptoUint32);
      const p = prizeForRoll(roll, activePrizes(townPrizeOn()));
      const { data, error } = await admin.rpc("wheel_spin", { p_user: userId, p_spin: spinId, p_prize: p.id, p_template: p.template, p_length: p.length, p_roll: roll });
      if (error) {
        if (/NO_SPIN/.test(error.message)) return err(req, "That spin was not found.", 404, { code: "NO_SPIN" });
        if (/SPIN_EXPIRED/.test(error.message)) return err(req, "This spin has expired.", 410, { code: "SPIN_EXPIRED" });
        throw new Error(error.message);
      }
      return ok(req, { prize: prizeView(data.prize), fresh: data.fresh === true });
    }
    return err(req, "Unknown action.", 400, { code: "BAD_INPUT" });
  } catch (e: any) {
    console.error("[wheel-api]", e?.message ?? e);
    return err(req, "Something went wrong, try again in a minute.", 500, { code: "SERVER" });
  }
});
