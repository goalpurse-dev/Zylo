// STATUS POLLING RULES (owner 2026-12-16: Edge Function calls over the plan's 2M/month):
//   at most every 5 s · paused while the tab is hidden (asks once when it is visible again) · stopped when the job
//   is done or failed (the check returns false) · after an error it waits longer each time (up to 60 s), never hammers.
//
//   const stop = pollWhileVisible(async () => { const r = await status(); ...; return !finished; }, 5000);
//   return stop; // in a useEffect cleanup
export const MIN_POLL_MS = 5000;

/** runs check() now and then every `ms` (min 5 s) while the page is visible, until check() returns false */
//   immediate: false = the first check after `ms` (for effects that restart whenever the polled state changes)
export function pollWhileVisible(check, ms = MIN_POLL_MS, { maxErrorMs = 60_000, immediate = true } = {}) {
  const every = Math.max(MIN_POLL_MS, ms);
  let stopped = false, timer = null, running = false, waitMs = every;
  const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
  const schedule = (delay) => { clearTimeout(timer); if (!stopped && !hidden()) timer = setTimeout(run, delay); };
  async function run() {
    if (stopped || running) return;
    if (hidden()) return; // the visibility listener starts it again
    running = true;
    try {
      const more = await check();
      waitMs = every;
      if (more === false) { stop(); return; }
    } catch {
      waitMs = Math.min(maxErrorMs, waitMs * 2);
    } finally { running = false; }
    schedule(waitMs);
  }
  const onVisible = () => { if (!hidden()) { clearTimeout(timer); run(); } };
  function stop() {
    stopped = true; clearTimeout(timer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
  }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
  if (immediate) run(); else schedule(every);
  return stop;
}
