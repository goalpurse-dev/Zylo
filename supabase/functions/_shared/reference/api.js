// REFERENCE-API's logic (owner 2026-11-26), over injected deps so the Node tests run it end to end:
//   store    reference_scans rows: insert, update, get, findDoneByHash, countToday, dueForCleanup
//   files    signDownload(path) (the user's upload, user-assets), signUpload(path) / sign(path) (scan files, reference-scans),
//            remove(entries): entries are "user-assets:<path>" or "reference-scans:<path>"
//   machine  start(job) -> { ok, id } (a render-app machine with the scan image)
//   user     (userId) -> { paid }
//   secret   the HMAC secret for the machine's reports; callbackUrl: this function's URL
// Actions: start, status (the page), scan_report (the machine), cleanup (the hourly cron).
import { REFERENCE, cardSummary, referenceLink, scanAllowance } from "./breakdown.js";
import { SCAN_STEPS, scanToken, scanTokenOk, stepPct } from "./job.js";

export class ReferenceError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const UUID = /^[0-9a-f-]{36}$/i;
const HASH = /^[0-9a-f]{64}$/i;
const USER_PATH = /^[0-9a-f-]{36}\/(references|director|maestro)\/[\w.-]{1,200}$/i;
const THUMBS_MAX = 30;

export function makeReferenceApi({ store, files, machine, user, secret, callbackUrl, now = () => Date.now() }) {
  const dayAgo = () => new Date(now() - 86_400_000).toISOString();

  async function view(row, withBreakdown = true) {
    const card = row.breakdown ? cardSummary(row.breakdown) : null;
    if (card) card.thumbs = (await Promise.all(card.thumbs.map((p) => files.sign(p).catch(() => null)))).filter(Boolean);
    return {
      id: row.id, status: row.status, step: row.step, pct: row.status === "done" ? 100 : stepPct(row.step),
      label: SCAN_STEPS.find((s) => s.id === row.step)?.label ?? null, error: row.status === "failed" ? friendly(row.error) : null,
      card, ...(withBreakdown && row.breakdown ? { breakdown: row.breakdown } : {}),
    };
  }
  const friendly = (e) => (/TOO_LONG/.test(e) ? `That video is longer than ${REFERENCE.maxVideoSec / 60} minutes.` : /TOO_BIG/.test(e) ? "That video file is too big (100 MB at most)." : /LINK_IMPORT/.test(e) ? "We couldn't get that post. Is it public? You can also upload the file." : /NO_VIDEO/.test(e) ? "That file has no video in it." : "The scan didn't work this time. Nothing was counted. Try again.");

  const actions = {
    async start(userId, b) {
      const link = b.link ? referenceLink(b.link) : null;
      const path = b.path ? String(b.path) : null;
      if (!link && !(path && USER_PATH.test(path) && path.startsWith(`${userId}/`))) throw new ReferenceError("BAD_INPUT", b.link ? "Paste a public TikTok, YouTube Shorts or Instagram link." : "Upload a video first.");
      // the same file scanned before: its breakdown at once, free, and it doesn't count toward the day
      const hash = HASH.test(String(b.sha256 ?? "")) ? String(b.sha256).toLowerCase() : null;
      if (hash) {
        const hit = await store.findDoneByHash(hash);
        if (hit) {
          const row = await store.insert({ user_id: userId, hash, source: link ? { kind: "link", ...link } : { kind: "upload", path }, status: "done", step: "done", breakdown: hit.breakdown, cost_usd: 0, cached_from: hit.id, files: path ? [`user-assets:${path}`] : [], finished_at: new Date(now()).toISOString() });
          return { scan: await view(row), cached: true };
        }
      }
      const u = await user(userId);
      const allow = scanAllowance({ paid: u.paid, scansToday: await store.countToday(userId, dayAgo()) });
      if (!allow.ok) throw new ReferenceError("DAILY_LIMIT", u.paid ? `That's today's ${allow.limit} video scans. More tomorrow.` : `Free accounts can scan ${allow.limit} videos a day. More tomorrow, or with a plan.`, 429);
      const row = await store.insert({ user_id: userId, hash, source: link ? { kind: "link", ...link } : { kind: "upload", path }, status: "queued", step: "queued", files: path ? [`user-assets:${path}`] : [] });
      const thumbs = [];
      for (let k = 0; k < THUMBS_MAX; k++) { const p = `${userId}/${row.id}/shot${String(k + 1).padStart(2, "0")}.jpg`; thumbs.push({ path: p, uploadUrl: await files.signUpload(p) }); }
      const sheetPath = `${userId}/${row.id}/sheet.jpg`;
      const job = {
        scanId: row.id,
        source: link ? { kind: "link", url: link.url, site: link.site } : { kind: "upload", url: await files.signDownload(path) },
        uploads: { thumbs, sheet: { path: sheetPath, uploadUrl: await files.signUpload(sheetPath) } },
        callbackUrl, token: await scanToken(secret, row.id),
      };
      const started = await machine.start(job);
      if (!started.ok) {
        await store.update(row.id, { status: "failed", step: "done", error: `machine: ${started.error ?? "no start"}`, finished_at: new Date(now()).toISOString() });
        throw new ReferenceError("BUSY", "The scanner is busy. Try again in a minute.", 503);
      }
      const next = await store.update(row.id, { status: "scanning", started_at: new Date(now()).toISOString(), files: [...(path ? [`user-assets:${path}`] : []), ...thumbs.map((t) => `reference-scans:${t.path}`), `reference-scans:${sheetPath}`] });
      return { scan: await view(next), left: allow.left - 1 };
    },

    async status(userId, b) {
      if (!UUID.test(String(b.id ?? ""))) throw new ReferenceError("BAD_INPUT", "That scan id isn't right.");
      const row = await store.get(b.id);
      if (!row || row.user_id !== userId) throw new ReferenceError("NOT_FOUND", "We couldn't find that scan.", 404);
      return { scan: await view(row) };
    },
  };

  // the machine's progress and result (no user: the token proves it is the machine that got this job)
  async function scanReport(b) {
    if (!UUID.test(String(b.scanId ?? "")) || !(await scanTokenOk(secret, b.scanId, b.token))) throw new ReferenceError("FORBIDDEN", "Bad token.", 403);
    const row = await store.get(b.scanId);
    if (!row || row.status === "done" || row.status === "failed") return { ok: true, ignored: true };
    if (b.step !== "done") { await store.update(row.id, { step: SCAN_STEPS.some((s) => s.id === b.step) ? b.step : row.step }); return { ok: true }; }
    if (!b.ok || !b.breakdown?.stats) { await store.update(row.id, { status: "failed", step: "done", error: String(b.error ?? "no breakdown").slice(0, 300), finished_at: new Date(now()).toISOString() }); return { ok: true }; }
    const breakdown = { ...b.breakdown, source: { ...(b.breakdown.source ?? {}), kind: row.source?.kind ?? null } };
    await store.update(row.id, { status: "done", step: "done", breakdown, hash: breakdown.source?.hash ?? row.hash, cost_usd: Number(breakdown.cost?.usd ?? 0), finished_at: new Date(now()).toISOString() });
    return { ok: true };
  }

  // the hourly cron: the files of scans older than 72 h (the upload, thumbnails, sheet); the breakdown stays
  async function cleanup() {
    const due = await store.dueForCleanup(new Date(now() - REFERENCE.keepFilesHours * 3600_000).toISOString());
    let removed = 0;
    for (const row of due) {
      const paths = (row.files ?? []).filter(Boolean);
      if (paths.length) await files.remove(paths).catch(() => {});
      await store.update(row.id, { files_deleted_at: new Date(now()).toISOString() });
      removed += paths.length;
    }
    return { ok: true, scans: due.length, files: removed };
  }

  return {
    async handle(userId, body) {
      const action = String(body?.action ?? "");
      if (!Object.hasOwn(actions, action)) throw new ReferenceError("BAD_INPUT", "Unknown action.");
      return actions[action](userId, body ?? {});
    },
    scanReport, cleanup,
  };
}
