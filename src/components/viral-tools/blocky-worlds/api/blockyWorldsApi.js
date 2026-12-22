// Blocky Worlds: the page's side of the blocky-worlds-api contract (supabase/functions/_shared/blockyWorlds/contract.js).
// "server" mode: every build, and localhost by default. "dev" mode: local dev only (?mock=1), the whole flow in the browser
// from the same mock steps the server's mock mode uses (dev/devApi.js); a production build never reaches it.
import { ERRORS, FAILED_MESSAGE, STATUSES, STATUS_LABELS } from "../../../../../supabase/functions/_shared/blockyWorlds/contract.js";
import { STAGES, stageOf } from "../../../../../supabase/functions/_shared/blockyWorlds/render.js";
import { STUDIO_STAGES, studioEtaText, studioStageOf } from "../../../../../supabase/functions/_shared/blockyWorlds/studioStages.js";
export { studioEtaText };
export { ERRORS, FAILED_MESSAGE, STATUSES, STATUS_LABELS };

// localhost talks to the REAL server by default (owner, 2026-11-05); ?mock=1 runs the free in-browser mock instead (fake
// ideas, fake video, nothing charged; the page shows a big TEST MODE bar). Read once when this module loads, so the
// mode stays put while the app navigates. import.meta.env.DEV is false in every build, so the mock never ships.
import { LOCAL_TEST } from "../../../../lib/localTest";
export const DEV_MOCK = Boolean(import.meta.env.DEV) && new URLSearchParams(window.location.search).get("mock") === "1";

/** An error from blocky-worlds-api, with the contract's code and the extras some codes carry. */
export class BlockyWorldsError extends Error {
  constructor(code, message, extra = {}) {
    super(message || ERRORS[code]?.message || ERRORS.SERVER.message);
    this.name = "BlockyWorldsError";
    this.code = code;
    this.status = extra.status ?? ERRORS[code]?.status ?? 0;
    this.credits = Number.isFinite(extra.credits) ? extra.credits : null;
    this.problems = Array.isArray(extra.problems) ? extra.problems : [];
    this.retryAfterSec = Number.isFinite(extra.retryAfterSec) ? extra.retryAfterSec : null;
    this.debug = extra.debug && typeof extra.debug === "object" ? extra.debug : null; // the owner only
    // (2026-11-29) the live API refused a start from a localhost page (code OFF, localPage): only an explicit choice re-sends it
    this.localPage = extra.localPage === true;
  }
}

function codeFrom(status, message = "") {
  if (status === 401) return "SIGN_IN";
  if (status === 402) return /paid plan|upgrade/i.test(message) ? "UPGRADE" : "CREDITS";
  if (status === 403) return "OFF";
  if (status === 404) return "NOT_FOUND";
  if (status === 422) return "NOT_READY";
  if (status === 429) return "LIMIT";
  if (status === 502) return "WRITER";
  if (status === 503) return "BUSY";
  if (status === 400) return "BAD_INPUT";
  return "SERVER";
}
export function errorFromReply(body, status = 0) {
  const message = typeof body?.error === "string" ? body.error : typeof body?.message === "string" ? body.message : "";
  const code = typeof body?.code === "string" && ERRORS[body.code] ? body.code : codeFrom(status, message);
  return new BlockyWorldsError(code, message || ERRORS[code].message, { status, credits: Number(body?.credits), problems: body?.problems, retryAfterSec: Number(body?.retryAfterSec), debug: body?.debug, localPage: body?.localPage === true || body?.extra?.localPage === true });
}

// LOCAL DEV ONLY: when the blocky-worlds-api runs on this laptop (scripts/blockyWorlds/localApi.mjs, http://localhost:8000)
// the page uses it AUTOMATICALLY (one quick probe per page load), with the signed-in user's token, so the owner clicks
// through server code that is not deployed yet; not running -> the live API. ?api=live forces live. Production builds
// (import.meta.env.DEV false) never probe and never use it.
const DEV_LOCAL_API = "http://localhost:8000";
let backendOnce = null;
/** "mock" | "local" | "live": which server this page talks to */
export function whichBackend() {
  if (DEV_MOCK) return Promise.resolve("mock");
  if (!import.meta.env.DEV || new URLSearchParams(window.location.search).get("api") === "live") return Promise.resolve("live");
  backendOnce ??= fetch(DEV_LOCAL_API, { method: "OPTIONS", signal: AbortSignal.timeout(900) }).then((r) => (r.ok ? "local" : "live")).catch(() => "live");
  return backendOnce;
}

async function localCall(action, body) {
  const { supabase } = await import("../../../../lib/supabaseClient");
  const { data } = await supabase.auth.getSession();
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
  let res, reply;
  try {
    res = await fetch(DEV_LOCAL_API, { method: "POST", headers: { "content-type": "application/json", apikey: anon, Authorization: `Bearer ${data?.session?.access_token ?? anon}` }, body: JSON.stringify({ action, ...body }) });
    reply = await res.json().catch(() => ({}));
  } catch {
    throw new BlockyWorldsError("SERVER", "The local blocky-worlds-api is not running (node scripts/blockyWorlds/localApi.mjs).");
  }
  if (!res.ok || (reply?.error && reply?.code)) throw errorFromReply(reply ?? {}, res.status);
  return reply;
}

/** LOCAL TEST: the engine chat's local test API only (never the live one; down = a plain error, nothing sent live) */
async function localTestCall(action, body) {
  const { LOCAL_URLS, LOCAL_ENGINE_DOWN } = await import("../../../../lib/localTest");
  const { supabase } = await import("../../../../lib/supabaseClient");
  const { data } = await supabase.auth.getSession();
  let res, reply;
  try {
    res = await fetch(LOCAL_URLS.worlds, { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${data?.session?.access_token ?? ""}` }, body: JSON.stringify({ action, ...body, localTest: true }) });
    reply = await res.json().catch(() => ({}));
  } catch {
    throw new BlockyWorldsError("SERVER", LOCAL_ENGINE_DOWN);
  }
  if (!res.ok || (reply?.error && reply?.code)) throw errorFromReply(reply ?? {}, res.status);
  return reply;
}

// "credits ran out" (owner 2026-12-22): the first time per account, in the funnel event log. Loaded lazily, like the
// supabase client, so this file still loads in Node.
const noted = (e) => {
  if (e?.code === "CREDITS") import("../../../../lib/siteEvents").then((m) => m.noteCreditsShort("in_this_town", e.credits), () => {});
  return e;
};

/** One blocky-worlds-api action. Throws BlockyWorldsError. */
export async function worldsCall(action, body = {}) {
  if (LOCAL_TEST) return localTestCall(action, body);
  if (DEV_MOCK) {
    const { devCall } = await import("../dev/devApi");
    return devCall(action, body);
  }
  if (import.meta.env.DEV && (await whichBackend()) === "local") return localCall(action, body);
  const { supabase } = await import("../../../../lib/supabaseClient");
  let data, error;
  try {
    ({ data, error } = await supabase.functions.invoke("blocky-worlds-api", { body: { action, ...body } }));
  } catch {
    throw new BlockyWorldsError("SERVER", "We couldn't reach the server. Check your connection and try again.");
  }
  if (error) {
    const res = error.context;
    if (res && typeof res.clone === "function") throw noted(errorFromReply((await res.clone().json().catch(() => null)) ?? {}, res.status ?? 0));
    throw new BlockyWorldsError("SERVER", "We couldn't reach the server. Check your connection and try again.");
  }
  if (data?.error && data?.code) throw noted(errorFromReply(data, ERRORS[data.code]?.status ?? 0));
  return data;
}

/** A video is still being made (the page polls `status` while this is true). */
export const isWorking = (run) => Boolean(run) && !["done", "failed"].includes(run.status);
/** The steps a run goes through, for the progress list. */
export const RUN_STEPS = STATUSES.filter((s) => !["done", "failed"].includes(s));
/**
 * The server's progress stages (render.js STAGES: queued, voice, storyboard, plan, prompts, checks, stills, mix, render,
 * finish) and a run's stage: the server sends run.stage; an older reply (or the mock) is read from its status and %.
 */
export { STAGES };
/** a Studio run (studio.js, 2026-11-13: the director engine) has its own stages; the server sends run.engine */
export { STUDIO_STAGES };
export const isStudioRun = (run) => run?.engine === "studio";
export const stagesFor = (run) => (isStudioRun(run) ? STUDIO_STAGES : STAGES);
export const runStage = (run) => (run ? run.stage ?? (isStudioRun(run) ? studioStageOf(run) : stageOf(run.status, run.pct ?? 0)) : null);

/** "1:30" */
export const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
