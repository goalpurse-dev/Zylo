// SCARY STORIES API (owner 2026-12-03): users make their own episodes. Plain JS so tests run it with fakes; the edge
// function (scary-api/index.ts) wires the database, the worker wake-up and the access switch.
//   access                       -> { allowed, perEpisode, freeFirst }
//   (owner 2026-12-03) freeFirst: an account that has never paid gets its FIRST episode 1 free (scary_start_free; the
//   worker reuses a library script, so it costs us ~$0.01). One per account; a failed one can be made again.
//   quote   { episodes }         -> { perEpisode, total, episodes }
//   start   { scenario, twist, idea, episodes }  a NEW series and its episode 1
//   start   { seriesId }         the NEXT episode of one of your series (the previous one must be done)
//   status  { runId }            -> { run, series, video (signed URL when done), next (the popup's offer) }
//   list                         -> your series, newest first, with their episodes
// The price is checked BEFORE anything is created, and charged by scary_start BEFORE the run is queued; a run that
// fails is refunded in full by the worker (scary_refund).
import { OFFERED_SCENARIOS, SCARY_COUNTRIES } from "../director/scaryScenarios.js";
import { WITNESS_EPISODES } from "../director/styles.js";

export class ScaryError extends Error {
  constructor(code, message, status = 400, extra = {}) { super(message); this.code = code; this.status = status; this.extra = extra; }
}

const IDEA_MAX = 200;
// the free first episode: the most free episodes started in 24 h, everyone together (at ~$0.01 each, 200 = ~$2 a day)
export const SCARY_FREE = Object.freeze({ dailyCap: 200 });
const FREE_MESSAGES = Object.freeze({
  BUSY: "Free episodes are busy right now. Please try again a little later.",
  USED: "You've already made your free episode.",
  PAID: "The free episode is for new accounts.",
  UNCONFIRMED: "Confirm your email first, then your free episode is ready.",
});
const clean = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** db: { price(), balance(userId), createSeries(row), deleteSeries(id), series(userId, id), start(userId, seriesId, episode, credits),
 *        run(userId, id), runs(userId, seriesId), listSeries(userId), signedUrl(path) }; wake(): starts the worker */
export function makeScary({ db, wake = async () => {} }) {
  async function priceOrFail(userId) {
    const perEpisode = await db.price();
    if (!Number.isInteger(perEpisode) || perEpisode <= 0) throw new ScaryError("PRICE", "Scary Stories is not available right now.", 503);
    const balance = await db.balance(userId);
    if (balance < perEpisode) throw new ScaryError("INSUFFICIENT_CREDITS", `One episode costs ${perEpisode} credits and you have ${balance}.`, 402, { price: perEpisode, balance, buy_url: "/billing" });
    return perEpisode;
  }

  /** 'OK' when this account's next new story may start free (never paid, not used yet); fails closed */
  async function freeStatus(userId) {
    if (!userId || !db.freeStatus) return "OFF";
    try { return String(await db.freeStatus(userId)); } catch { return "OFF"; }
  }

  const actions = {
    async access(userId) {
      const [perEpisode, free] = await Promise.all([db.price(), freeStatus(userId)]);
      return { allowed: true, perEpisode, freeFirst: free === "OK" };
    },

    async quote(_userId, b) {
      const perEpisode = await db.price();
      const episodes = WITNESS_EPISODES.includes(Number(b.episodes)) ? Number(b.episodes) : 3;
      return { perEpisode, episodes, total: perEpisode * episodes };
    },

    async start(userId, b) {
      if (b.seriesId) {
        // the next episode of an existing series (the popup)
        const series = await db.series(userId, String(b.seriesId));
        if (!series) throw new ScaryError("NOT_FOUND", "That story was not found.", 404);
        const runs = await db.runs(userId, series.id);
        const done = runs.filter((r) => r.status === "done").map((r) => r.episode);
        const next = done.length ? Math.max(...done) + 1 : 1;
        if (next > series.episodes) throw new ScaryError("SERIES_DONE", "Every episode of this story is made.", 409);
        if (runs.some((r) => ["queued", "writing", "rendering"].includes(r.status))) throw new ScaryError("BUSY", "An episode of this story is already being made.", 409);
        const price = await priceOrFail(userId);
        const run = await db.start(userId, series.id, next, price);
        await wake().catch(() => {});
        return { run, series, price };
      }
      const scenario = OFFERED_SCENARIOS.find((s) => s.id === b.scenario);
      if (!scenario) throw new ScaryError("BAD_INPUT", "Pick a story from the list.");
      const twist = scenario.twists.some((t) => t.id === b.twist) ? b.twist : "surprise";
      const episodes = Number(b.episodes);
      if (!WITNESS_EPISODES.includes(episodes)) throw new ScaryError("BAD_INPUT", "Choose 2 to 5 episodes.");
      const idea = clean(b.idea, IDEA_MAX) || null;
      const country = SCARY_COUNTRIES.some((c) => c.code === b.country) ? b.country : "US";
      // the free first episode (never paid, not used): nothing is charged; the server checks it again when it starts
      if (b.free !== false && (await freeStatus(userId)) === "OK") {
        const series = await db.createSeries({ user_id: userId, scenario: scenario.id, twist, idea, episodes, title: scenario.title, country });
        try {
          const run = await db.startFree(userId, series.id, SCARY_FREE.dailyCap);
          await wake().catch(() => {});
          return { run, series, price: 0, free: true };
        } catch (e) {
          await db.deleteSeries(series.id).catch(() => {});
          const code = /FREE_([A-Z]+)/.exec(String(e?.message))?.[1];
          if (code && FREE_MESSAGES[code]) throw new ScaryError(code === "BUSY" ? "FREE_BUSY" : "FREE_USED", FREE_MESSAGES[code], code === "BUSY" ? 503 : 409);
          throw e;
        }
      }
      // credits are checked BEFORE anything is created
      const price = await priceOrFail(userId);
      const series = await db.createSeries({ user_id: userId, scenario: scenario.id, twist, idea, episodes, title: scenario.title, country });
      try {
        const run = await db.start(userId, series.id, 1, price);
        await wake().catch(() => {});
        return { run, series, price };
      } catch (e) {
        await db.deleteSeries(series.id).catch(() => {});
        if (/INSUFFICIENT_CREDITS/.test(String(e?.message))) throw new ScaryError("INSUFFICIENT_CREDITS", `One episode costs ${price} credits.`, 402, { price, buy_url: "/billing" });
        throw e;
      }
    },

    async status(userId, b) {
      const run = await db.run(userId, String(b.runId ?? ""));
      if (!run) throw new ScaryError("NOT_FOUND", "That episode was not found.", 404);
      const series = await db.series(userId, run.series_id);
      const video = run.status === "done" && run.video_path ? await db.signedUrl(run.video_path) : null;
      const next = run.status === "done" && run.episode < series.episodes ? { episode: run.episode + 1, price: await db.price(), title: series.title } : null;
      return {
        run: { id: run.id, episode: run.episode, status: run.status, progress: run.progress, error: run.status === "failed" ? "This episode could not be made. Your credits are back." : null, refunded: Boolean(run.refunded_at), duration: run.duration_sec },
        series: { id: series.id, title: series.title, scenario: series.scenario, episodes: series.episodes },
        video, next,
      };
    },

    /** the story so far, for Maestro's next-episode card (nothing re-watches the video: the saved story) */
    async series(userId, b) {
      const series = await db.series(userId, String(b.seriesId ?? ""));
      if (!series) throw new ScaryError("NOT_FOUND", "That story was not found.", 404);
      const runs = await db.runs(userId, series.id);
      const done = runs.filter((r) => r.status === "done").map((r) => r.episode);
      const next = done.length ? Math.max(...done) + 1 : 1;
      const eps = Array.isArray(series.memory?.episodes) ? series.memory.episodes : [];
      const last = eps.at(-1) ?? null;
      return {
        series: { id: series.id, title: series.title, scenario: series.scenario, episodes: series.episodes },
        nextEpisode: next <= series.episodes ? next : null,
        price: await db.price(),
        previously: last ? { episode: last.episode, happened: (last.happened ?? []).slice(-3), cliffhanger: last.cliffhanger ?? "", characters: (last.characters ?? []).map((c) => c.name).filter(Boolean) } : null,
      };
    },

    async list(userId) {
      return { series: await db.listSeries(userId) };
    },
  };

  return {
    async handle(userId, body) {
      const fn = actions[body?.action];
      if (!fn) throw new ScaryError("BAD_INPUT", "Unknown action.");
      return fn(userId, body ?? {});
    },
  };
}
