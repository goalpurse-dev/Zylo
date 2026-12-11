// Clipping Studio v2: the AI clip finder's searches ("folders") on the page. Polls while a search runs.
import { useCallback, useEffect, useRef, useState } from "react";
import { clipCall } from "./clippingApi";

export const busy = (s) => s === "queued" || s === "running";

/** one job until it is done or failed -> the finished job (throws on failure). onTick(job) on every poll. */
export async function waitJob(id, onTick = () => {}, every = 2000) {
  for (;;) {
    const { job } = await clipCall("status", { id });
    if (!job) throw new Error("The job disappeared. Try again.");
    onTick(job);
    if (job.status === "done") return job;
    if (job.status === "failed") throw Object.assign(new Error(job.error ?? "FAILED"), { code: String(job.error ?? "").split(":")[0] });
    await new Promise((r) => setTimeout(r, every));
  }
}

/** one search (a folder of clips), refreshed every 3 s while it runs */
export function useFind(id) {
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  const alive = useRef(true);
  const load = useCallback(async () => {
    try { const { job: j } = await clipCall("status", { id }); if (alive.current) { setJob(j); setError(j ? null : "We couldn't find this folder."); } return j; }
    catch (e) { if (alive.current) setError(e.message); return null; }
  }, [id]);
  useEffect(() => {
    alive.current = true;
    let t;
    const loop = async () => { const j = await load(); if (alive.current && (!j || busy(j.status))) t = setTimeout(loop, 3000); };
    loop();
    return () => { alive.current = false; clearTimeout(t); };
  }, [load]);
  return { job, error, reload: load };
}

/** the account's searches, newest first */
// kinds (owner 2026-12-09): ["find", "render"] = every Clipping video (searches + story videos), newest first
/** (owner 2026-12-11) a finished video's "Ready to post" page (x = an edited export of it) */
export const postPath = (findId, clipId, exportId = null) => `/create/clipping?find=${findId}&post=${encodeURIComponent(clipId)}${exportId ? `&x=${exportId}` : ""}`;

export function useFinds(enabled = true, kinds = null) {
  const [jobs, setJobs] = useState(null);
  const want = kinds ? kinds.join(",") : "";
  const load = useCallback(() => clipCall("finds", want ? { kinds: want.split(",") } : {}).then((r) => setJobs(r.jobs ?? [])).catch(() => setJobs([])), [want]);
  useEffect(() => {
    if (!enabled) return undefined;
    load();
    const t = setInterval(() => { load(); }, 8000);
    return () => clearInterval(t);
  }, [enabled, load]);
  return { jobs, reload: load };
}

/** the stage of a running search, in plain words */
export const STAGES = {
  audio: "Getting the sound",
  transcribe: "Listening to every word",
  spikes: "Finding the loud moments",
  ranking: "Picking the best moments",
  clips: "Making your clips",
  zip: "Packing your clips",
  // story videos (owner 2026-12-09)
  voice: "Recording the voice",
  card: "Drawing the post",
  document: "Laying out the page",
  encode: "Putting it together",
};
