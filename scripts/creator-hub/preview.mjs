// The creator hub's free 5-second previews (owner, 2026-12-24), shared by the three render workers (Scary Stories,
// Nightmare Wheel, Clipping): each takes the waiting previews of its own template (hub_claim), makes the first 5
// seconds with the same code as the full video, and says how it went and what it cost (hub_preview_done). `saved` is
// what the full video must start with later. While the hub's migration is not there, this does nothing.
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const PREVIEW_SECONDS = 5;
export const PREVIEW_BUCKET = "creator-hub";

/** make(video, out) -> { saved, usd } and writes the MP4 to out; an error may carry .costUsd (what was already paid) */
export function previews({ db, worker, template, make, usdPerSec, log = () => {} }) {
  let busy = false;
  return {
    busy: () => busy,
    /** every waiting preview, one after the other; resolves to how many were made */
    async drain() {
      if (busy) return 0;
      busy = true;
      let n = 0;
      try {
        for (;;) {
          const { data: v, error } = await db.rpc("hub_claim", { p_worker: worker, p_template: template });
          if (error || !v?.id) { if (error && !/hub_claim/.test(error.message)) log("preview claim failed", error.message); return n; }
          await one(v);
          n++;
        }
      } finally { busy = false; }
    },
  };
  async function one(v) {
    const t0 = Date.now(), out = join(tmpdir(), `hub-${v.id}-${v.attempts}.mp4`);
    const spent = (usd) => Number(((usd ?? 0) + ((Date.now() - t0) / 1000) * usdPerSec).toFixed(4));
    let ok = false, path = null, saved = {}, why = null, usd = 0;
    try {
      const r = await make(v, out);
      usd = r.usd ?? 0; saved = r.saved ?? {};
      path = `${v.user_id}/${v.id}-${v.attempts}.mp4`;
      const { error } = await db.storage.from(PREVIEW_BUCKET).upload(path, await readFile(out), { contentType: "video/mp4", upsert: true });
      if (error) throw new Error(`UPLOAD: ${error.message}`);
      ok = true;
    } catch (e) { usd = Math.max(usd, e?.costUsd ?? 0); why = String(e?.message ?? e).slice(0, 300); }
    finally { await rm(out, { force: true }).catch(() => {}); }
    const cost = spent(usd);
    const answer = { p_video: v.id, p_attempt: v.attempts, p_ok: ok, p_path: path, p_saved: saved, p_usd: cost, p_error: why };
    let { error } = await db.rpc("hub_preview_done", answer);
    if (error) ({ error } = await db.rpc("hub_preview_done", answer)); // once more: the page is waiting for this
    log(`preview ${v.id} ${ok ? "ready" : `FAILED ${why}`} in ${Math.round((Date.now() - t0) / 1000)} s, $${cost}${error ? `, NOT SAVED: ${error.message}` : ""}`);
  }
}

/** renders that take turns (a small machine): await turn(() => render()) */
export function turns() {
  let last = Promise.resolve();
  return (work) => { const p = last.then(work); last = p.catch(() => {}); return p; };
}
