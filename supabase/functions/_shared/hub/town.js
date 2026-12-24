// In This Town has no preview: after the payment its own function (blocky-worlds-api) writes and starts the video, with
// every rule, limit and charge of its own page. These are the steps, one after the other, each kept on the hub row, so
// a stopped machine goes on where it was and nothing is ever started or paid for twice. Pure: the calls are passed in.
export const TOWN_MAX_TRIES = 12;
const WAIT_MIN = [2, 3, 5, 5, 10, 10, 15, 15, 30, 30, 60, 60];
export const waitMs = (tries) => WAIT_MIN[Math.min(Math.max(0, tries - 1), WAIT_MIN.length - 1)] * 60000;
const FINAL = new Set(["BAD_INPUT", "NOT_FOUND"]);

/**
 * v: the taken hub row; call(action body) -> the function's answer (throws with .code / .extra); runOf(draftId) -> the
 * draft's own run that is not failed, or null; keep(step) saves the progress.
 * -> { started: { id, price } } | { retry: ms, why } | { failed: why }
 */
export async function townStep(v, { call, runOf, keep }) {
  let step = { ...(v.step ?? {}) };
  const save = async (more) => { step = { ...step, ...more }; await keep(step); };
  try {
    if (step.draftId) { const r = await runOf(step.draftId); if (r) return { started: { id: r.id, price: r.credits_charged ?? 0 } }; } // started, only the answer got lost
    if (!step.ideaId) {
      const r = await call({ action: "topicIdeas", topic: v.job.topic, mood: v.job.mood });
      const idea = r?.ideas?.[0]?.id;
      if (!idea) throw Object.assign(new Error("no idea came back"), { code: "WRITER" });
      await save({ ideaId: idea });
    }
    if (!step.draftId) {
      const d = await call({ action: "writeScript", ideaId: step.ideaId, lengthSec: v.job.length });
      const id = d?.id ?? d?.draftId;
      if (!id) throw Object.assign(new Error("no script came back"), { code: "WRITER" });
      await save({ draftId: id });
    }
    const run = await call({ action: "start", draftId: step.draftId, review: false });
    const id = run?.id ?? run?.runId;
    if (!id) throw Object.assign(new Error("no run came back"), { code: "SERVER" });
    const kept = await runOf(step.draftId);
    return { started: { id, price: kept?.credits_charged ?? 0 } };
  } catch (e) {
    const code = e?.code ?? "SERVER", rewrites = step.rewrites ?? 0;
    // the script did not pass its own check: a new one, twice at most
    if (code === "NOT_READY" && rewrites < 2) { await save({ draftId: null, ideaId: null, rewrites: rewrites + 1 }); return { retry: 60000, why: code }; }
    if (FINAL.has(code) || code === "NOT_READY" || v.tries >= TOWN_MAX_TRIES) return { failed: code };
    if (code === "DAILY_LIMIT") return { retry: 3 * 3600000, why: code };
    return { retry: waitMs(v.tries), why: code };
  }
}
