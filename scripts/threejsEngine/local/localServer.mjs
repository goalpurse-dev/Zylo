// LOCAL TEST MODE, the server (owner 2026-11-29): orders tested on this laptop before anything is deployed.
//   1. the chat's blocky-worlds-api for LOCAL orders: http://127.0.0.1:8787/functions/v1/blocky-worlds-api (the owner's real
//      session token, checked once against Supabase auth, read only; only the owner's account). Orders, drafts, the live feed,
//      stills and the review live in files here (local_runs/), never in the live database or storage.
//   2. for the LOCAL worker only (its SUPABASE_URL is this server, its key the local key): the few database tables and the
//      storage the worker uses (/rest/v1, /storage/v1). So the live workers never see a local order and the local worker
//      never sees a real one.
//   3. no credits, no daily limit; each run's real AI and voice cost is logged (local_runs/costs.jsonl).
// Started / stopped by local.mjs. The writer calls (ideas, write a script, fix a line ...) and the free showCheck are passed to
// the live API unchanged (they make no order).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LR = path.join(ROOT, "reference/blocky-worlds/threejs/local_runs"), STORE = path.join(LR, "storage"), DBF = path.join(LR, "db.json");
const CFG = JSON.parse(fs.readFileSync(path.join(LR, "config.json"), "utf8"));
const PORT = CFG.port ?? 8787, BASE = `http://127.0.0.1:${PORT}`;
const ENV = Object.fromEntries(fs.readFileSync("C:/Users/Public/Zylo/.env.local", "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const LIVE = ENV.SUPABASE_URL.replace(/\/$/, ""), ANON = ENV.VITE_SUPABASE_ANON_KEY ?? ENV.SUPABASE_ANON_KEY, SERVICE = ENV.SUPABASE_SERVICE_ROLE_KEY;
const SH = (p) => import(pathToFileURL(path.join(ROOT, "supabase/functions/_shared/blockyWorlds", p)).href);
const [{ paidGate }, { checkScript, narrationOf }, OC, { NARRATOR }, { studioStageOf, studioEtaText, progressView }, { failReason, FAILED_MESSAGE }, DR] = await Promise.all(
  ["paidGate.js", "script.js", "ownerChecks.js", "config.js", "studioStages.js", "contract.js", "director.js"].map(SH));

// ------------------------------------------------------------------ the local store (one JSON file + a storage folder)
fs.mkdirSync(STORE, { recursive: true });
const db = fs.existsSync(DBF) ? JSON.parse(fs.readFileSync(DBF, "utf8")) : { runs: [], drafts: [], ledger: [], workers: {}, logs: [] };
let saveT = null; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFileSync(DBF, JSON.stringify(db, null, 1)), 150); };
const now = () => new Date().toISOString();
const sp = (bucket, p) => { const f = path.resolve(STORE, bucket, ...String(p).split("/").filter(Boolean)); if (!f.startsWith(path.resolve(STORE))) throw new Error("bad path"); return f; };
const readStore = (bucket, p) => { try { return fs.readFileSync(sp(bucket, p)); } catch { return null; } };
const writeStore = (bucket, p, buf) => { const f = sp(bucket, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); };
const fileUrl = (p, download) => (p ? `${BASE}/files/blocky-worlds-renders/${p}${download ? `?download=${encodeURIComponent(download)}` : ""}` : null);
const say = (m) => console.log(`[local ${now().slice(11, 19)}] ${m}`);

// ------------------------------------------------------------------ http helpers
const cors = (req) => { const o = req.headers.origin ?? ""; return { "Access-Control-Allow-Origin": /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : "http://localhost:5173", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-upsert, cache-control, prefer", "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS", Vary: "Origin" }; };
const send = (req, res, code, body, type = "application/json") => { res.writeHead(code, { "Content-Type": type, ...cors(req) }); res.end(type === "application/json" ? JSON.stringify(body) : body); };
const bodyOf = (req) => new Promise((ok) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => ok(Buffer.concat(c))); });
const json = (buf) => { try { return JSON.parse(buf.toString("utf8") || "null"); } catch { return null; } };
class ApiErr extends Error { constructor(status, code, msg, extra = {}) { super(msg); Object.assign(this, { status, code, extra }); } }

// ------------------------------------------------------------------ 2. the worker's database and storage (local key only)
const TERMINAL = new Set(["done", "failed"]);
function filt(rows, q) {
  return rows.filter((r) => [...q.entries()].every(([k, v]) => {
    if (["select", "order", "limit", "on_conflict", "offset"].includes(k)) return true;
    const val = r[k];
    if (v.startsWith("eq.")) return String(val ?? "") === decodeURIComponent(v.slice(3));
    if (v.startsWith("neq.")) return String(val ?? "") !== decodeURIComponent(v.slice(4));
    if (v === "is.null") return val == null;
    if (v.startsWith("not.in.")) return !v.slice(8, -1).split(",").includes(String(val));
    if (v.startsWith("in.")) return v.slice(4, -1).split(",").includes(String(val));
    if (v.startsWith("gte.")) return String(val ?? "") >= decodeURIComponent(v.slice(4));
    return true;
  }));
}
function costLine(r) {
  const rows = db.ledger.filter((x) => x.run_id === r.id), by = {};
  for (const x of rows) { const k = `${x.stage}:${x.provider}`; by[k] = +((by[k] ?? 0) + Number(x.usd || 0)).toFixed(5); }
  const line = { at: now(), run: r.id, title: r.title, status: r.status, usd: +Number(r.cost_usd ?? 0).toFixed(4), by };
  fs.appendFileSync(path.join(LR, "costs.jsonl"), JSON.stringify(line) + "\n");
  say(`run ${r.id.slice(0, 8)} "${r.title}" ${r.status}: real cost $${line.usd.toFixed(3)} ${JSON.stringify(by)}`);
}
async function workerApi(req, res, u) {
  if ((req.headers.apikey ?? "") !== CFG.key) return send(req, res, 401, { message: "local key only" });
  const body = await bodyOf(req), q = u.searchParams, p = u.pathname;
  if (p.startsWith("/storage/v1/object/list/")) { const b = p.split("/")[5], pre = json(body)?.prefix ?? ""; const d = sp(b, pre); let out = []; try { out = fs.readdirSync(d, { withFileTypes: true }).map((e) => ({ name: e.name, metadata: e.isFile() ? { size: fs.statSync(path.join(d, e.name)).size } : null })); } catch { /* */ } return send(req, res, 200, out); }
  if (p.startsWith("/storage/v1/object/")) {
    const parts = p.split("/").slice(4).map(decodeURIComponent), auth = parts[0] === "authenticated" || parts[0] === "public" || parts[0] === "sign", bucket = auth ? parts[1] : parts[0], key = (auth ? parts.slice(2) : parts.slice(1)).join("/");
    if (req.method === "GET") { const b = readStore(bucket, key); return b ? send(req, res, 200, b, "application/octet-stream") : send(req, res, 404, { message: "not found" }); }
    if (req.method === "DELETE") { try { fs.rmSync(sp(bucket, key), { force: true }); } catch { /* */ } return send(req, res, 200, {}); }
    writeStore(bucket, key, body); return send(req, res, 200, { Key: `${bucket}/${key}` });
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const fn = p.slice(13), a = json(body) ?? {};
    if (fn === "blocky_worlds_claim_studio_run") { const r = db.runs.filter((x) => x.status === "queued" && !x.worker_id && x.engine === "studio" && !x.deleted_at).sort((x, y) => x.created_at.localeCompare(y.created_at))[0]; if (!r) return send(req, res, 200, []); Object.assign(r, { worker_id: a.p_worker, claimed_at: now(), heartbeat_at: now(), updated_at: now() }); save(); say(`local worker took ${r.id.slice(0, 8)} "${r.title}"`); return send(req, res, 200, [r]); }
    if (fn === "blocky_worlds_guard") return send(req, res, 200, { spent_24h: 0, user_running: 0, user_starts_1h: 0, user_ideas_today: 0, user_scripts_today: 0 });
    if (fn === "blocky_worlds_add_cost") { const r = db.runs.find((x) => x.id === a.p_run); if (r) { r.cost_usd = +(Number(r.cost_usd ?? 0) + Number(a.p_usd || 0)).toFixed(6); save(); } return send(req, res, 200, null); }
    if (fn === "blocky_worlds_refund") { const r = db.runs.find((x) => x.id === a.p_run); if (r && !r.refunded_at) { r.refunded_at = now(); save(); } return send(req, res, 200, 0); }
    return send(req, res, 200, null);   // deduct_credits and the rest: nothing to do locally (no credits)
  }
  const table = p.slice(9), rows = table === "blocky_worlds_runs" ? db.runs : table === "blocky_worlds_cost_ledger" ? db.ledger : null;
  if (table === "blocky_worlds_settings") return send(req, res, 200, [{ id: 1, paid_calls: true, daily_cap_usd: 50, user_max_running: 3, user_starts_per_hour: 100 }]);
  if (table === "blocky_worlds_workers") { if (req.method === "DELETE") delete db.workers[(q.get("id") ?? "").slice(3)]; else for (const w of [].concat(json(body) ?? [])) db.workers[w.id] = w; save(); return send(req, res, 200, []); }
  if (table === "system_logs") { db.logs.push({ ...json(body), at: now() }); db.logs = db.logs.slice(-200); save(); return send(req, res, 200, []); }
  if (!rows) return send(req, res, 200, []);
  if (req.method === "GET") { let out = filt(rows, q); const lim = Number(q.get("limit")) || 0; if (lim) out = out.slice(0, lim); return send(req, res, 200, out); }
  if (req.method === "PATCH") {
    const patch = json(body) ?? {}, hit = filt(rows, q);
    for (const r of hit) { const was = r.status; Object.assign(r, patch); if (!TERMINAL.has(was) && TERMINAL.has(r.status)) { r.finished_at ??= now(); costLine(r); } }
    save(); return send(req, res, 200, hit.map((r) => ({ id: r.id, status: r.status, worker_id: r.worker_id })));
  }
  if (req.method === "POST" && table === "blocky_worlds_cost_ledger") { const added = []; for (const x of [].concat(json(body) ?? [])) if (!db.ledger.some((y) => y.run_id === x.run_id && y.ref === x.ref)) { db.ledger.push({ ...x, at: now() }); added.push(x); } save(); return send(req, res, 200, added); }
  return send(req, res, 200, []);
}

// ------------------------------------------------------------------ 1. the chat's API for local orders
const tokens = new Map();
async function ownerOf(req) {
  const t = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "").trim(); if (!t || t === ANON) throw new ApiErr(401, "SIGN_IN", "Please sign in.");
  const c = tokens.get(t); if (c && c.at > Date.now() - 300_000) return c.id;
  const r = await fetch(`${LIVE}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${t}` } }); const u = r.ok ? await r.json() : null;
  if (!u?.id) throw new ApiErr(401, "SIGN_IN", "Please sign in.");
  if (u.id !== CFG.ownerId) throw new ApiErr(403, "OFF", "Local test mode is for the owner only.");
  tokens.set(t, { id: u.id, at: Date.now() }); return u.id;
}
const proxy = async (req, raw) => { const r = await fetch(`${LIVE}/functions/v1/blocky-worlds-api`, { method: "POST", headers: { "Content-Type": "application/json", apikey: ANON, Authorization: req.headers.authorization ?? `Bearer ${ANON}` }, body: raw }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const doneToday = () => db.runs.filter((r) => r.status === "done" && Date.parse(r.created_at) > Date.now() - 86_400_000).length;
async function draftOf(id, uid) {
  const d = db.drafts.find((x) => x.id === id); if (d) return d;
  const r = await fetch(`${LIVE}/rest/v1/blocky_worlds_drafts?id=eq.${encodeURIComponent(id)}&user_id=eq.${uid}&select=*`, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
  const row = r.ok ? (await r.json())?.[0] : null; if (!row) throw new ApiErr(404, "NOT_FOUND", "We couldn't find that script."); return row;
}
const checkOf = (d, lengthSec) => { const script = { title: d.title, lines: d.lines ?? [], post: d.post ?? {} }; return OC.ownerGate(paidGate({ ...checkScript(script, lengthSec, "own"), kind: "own" }), { lines: script.lines, title: script.title, post: script.post, lengthSec }); };
const draftView = (d) => { const c = d.checks ?? checkOf(d, d.length_sec); return { id: d.id, source: d.source ?? "own", ideaId: d.idea_id ?? null, title: d.title, lengthSec: d.length_sec, lines: d.lines ?? [], post: d.post ?? {}, credits: 0, check: { problems: c.problems ?? [], warnings: c.warnings ?? [], words: c.words ?? 0, seconds: c.seconds ?? 0, spots: [] }, notes: [], ready: !(c.problems ?? []).length, updatedAt: d.updated_at, local: true }; };
function liveFeed(r) {
  const f = json(readStore("blocky-worlds-renders", `threejs-live/${r.id}/feed.json`) ?? Buffer.from("null")); if (!f) return null;
  const shots = (f.shots ?? []).slice(0, 200), url = (x) => (typeof x === "string" && x.startsWith(`threejs-live/${r.id}/`) ? fileUrl(x) : null);
  const view = (rv) => ({ open: Boolean(rv.open), wait: true, flagged: Number(rv.flagged) || 0, fixes: { used: Number(rv.fixes?.used) || 0, max: Number(rv.fixes?.max) || 15 }, fixCredit: 0, help: String(rv.help ?? ""), quick: rv.quick ?? [], aiFix: rv.aiFix ?? null, busy: rv.busy ?? null, notes: (rv.notes ?? []).slice(-40) });
  return { v: 1, runId: r.id, engine: "threejs", local: true, step: f.step ?? {}, count: f.count ?? {},
    shots: shots.map((x, i) => ({ said: String(x?.said ?? x?.text ?? "").slice(0, 200), flag: x?.flag ?? null, ...(Array.isArray(x?.quick) ? { quick: x.quick } : {}), busy: Boolean(x?.busy), stillUrl: url(x?.still), n: Number(x?.n) || i + 1, line: Number(x?.line) || 0, text: String(x?.text ?? "").slice(0, 140), state: String(x?.state ?? "pending"), v: Number(x?.v) || 0, thumbUrl: url(x?.thumb), why: x?.why ?? null, change: x?.change ?? null, at: x?.at ?? null })),
    video: f.video ?? { ready: false }, ...(f.review?.wait ? { review: view(f.review) } : {}), updatedAt: f.updatedAt ?? null };
}
function runView(r) {
  const done = r.status === "done", files = r.files ?? {}, working = !TERMINAL.has(r.status), name = `${(r.title || "blocky-world").replace(/[^\w -]/g, "").slice(0, 60)}.mp4`;
  return { id: r.id, draftId: r.draft_id, title: r.title, lengthSec: r.length_sec, credits: 0, createdAt: r.created_at, doneAt: r.finished_at ?? null, status: r.status, stepAt: Date.parse(r.stage_at ?? r.created_at), pct: r.pct ?? 0, post: done ? r.post : null,
    engine: "studio", stage: studioStageOf(r), ...(working ? { etaText: studioEtaText(r.length_sec) } : {}), ...(working && r.render?.progress ? { progress: progressView(r.render.progress) } : {}), claimedAt: r.claimed_at ?? null,
    finalUrl: done ? fileUrl(files.web ?? files.final, name) : null, downloadUrl: done ? fileUrl(files.final, name) : null, poster: done ? fileUrl(files.poster) : null,
    error: r.status === "failed" ? FAILED_MESSAGE : null, refunded: false, canRetry: false, chargeOnDone: 0,
    ...(r.status === "failed" ? (({ kind, text }) => ({ reason: text, failKind: kind, cause: String(r.error_message ?? "").slice(0, 200), debug: { code: r.error_code, message: r.error_message } }))(failReason(r.error_code, r.error_message)) : {}),
    local: true, costUsd: +Number(r.cost_usd ?? 0).toFixed(4), live: r.render?.engine === "threejs" ? liveFeed(r) : null };
}
async function chatApi(req, res) {
  const raw = (await bodyOf(req)).toString("utf8"), body = json(raw) ?? {}, action = String(body.action ?? "");
  const uid = await ownerOf(req);
  if (action === "access") { const p = await proxy(req, raw); return { ...p.body, local: true, today: { used: doneToday(), max: null } }; }
  if (action === "drafts") { const p = await proxy(req, raw); return { ...p.body, drafts: [...db.drafts.slice(-10).reverse().map(draftView), ...(p.body.drafts ?? [])] }; }
  if (action === "saveScript") {
    const lengthSec = Number(body.lengthSec) || 60, lines = Array.isArray(body.lines) ? body.lines.slice(0, 200).map((l) => ({ part: l?.part ?? "own", text: String(l?.text ?? "").slice(0, 400) })) : String(body.text ?? "").split(/\n+/).map((t) => ({ part: "own", text: t.trim() })).filter((l) => l.text);
    if (!lines.length) throw new ApiErr(400, "BAD_INPUT", "Write or paste a script first.");
    let d = body.draftId ? db.drafts.find((x) => x.id === body.draftId) : null;
    if (!d) { d = { id: crypto.randomUUID(), user_id: uid, source: "own", created_at: now(), from: body.draftId ?? null }; db.drafts.push(d); }
    Object.assign(d, { title: String(body.title ?? d.title ?? lines[0].text.slice(0, 70)), length_sec: lengthSec, lines, post: d.post ?? { title: String(body.title ?? "") }, updated_at: now() });
    d.checks = checkOf(d, lengthSec); save(); return draftView(d);
  }
  if (action === "quote" || action === "start") {
    const d = await draftOf(String(body.draftId ?? ""), uid), lengthSec = Number(body.lengthSec) || d.length_sec, c = checkOf(d, lengthSec);
    if (action === "quote") return { credits: 0, lengthSec, ready: !c.problems.length, problems: c.problems, length: c.length, pace: OC.paceTable(), allowedWords: c.ordinaryWordsAllowed ?? [], message: c.problems[0] ?? (c.length?.verdict === "short" ? `${c.length.plain} ${c.length.fix}` : ""), local: true };
    if (c.problems.length) throw new ApiErr(422, "NOT_READY", c.problems[0], { problems: c.problems });
    if (db.runs.some((r) => r.draft_id === d.id && !TERMINAL.has(r.status))) throw new ApiErr(429, "LIMIT", "This script is already being made. Wait for it to finish.");
    const r = { id: crypto.randomUUID(), user_id: uid, draft_id: d.id, title: d.title, length_sec: lengthSec, lines: d.lines, narration: narrationOf({ title: d.title, lines: d.lines }), post: d.post ?? {}, narrator: NARRATOR, end_card: null, card: d.card ?? null,
      status: "queued", engine: "studio", env: "test", render: {}, files: {}, credits_charged: 0, credits_refunded: 0, cost_usd: 0, pct: 0, created_at: now(), updated_at: now(), stage_at: now(), studio_builds: [], local: true };
    db.runs.push(r); save(); say(`local order ${r.id.slice(0, 8)} "${r.title}" (${lengthSec} s): queued for the local worker`);
    return runView(r);
  }
  if (action === "list") return { runs: db.runs.filter((r) => !r.deleted_at).slice(-20).reverse().map(runView), warnings: [], local: true };
  if (action === "showCheck") return (await proxy(req, raw)).body;
  const r = db.runs.find((x) => x.id === String(body.runId ?? ""));
  if (!r) { if (["status", "event", "reviewContinue", "reviewChange", "reviewScene", "reviewAiFix", "retry"].includes(action)) throw new ApiErr(404, "NOT_FOUND", "We couldn't find that video (local test mode)."); const p = await proxy(req, raw); if (p.status >= 400) throw new ApiErr(p.status, p.body?.code ?? "SERVER", p.body?.error ?? p.body?.message ?? "error", p.body); return p.body; }
  if (action === "status") return { ...runView(r), warnings: [] };
  if (action === "event") return { ok: true };
  if (["reviewContinue", "reviewChange", "reviewScene", "reviewAiFix"].includes(action)) return review(r, action, body);
  throw new ApiErr(400, "BAD_INPUT", `${action} isn't available in local test mode.`);
}
// THE DIRECTOR REVIEW, as the live API does it (no credits locally): each action into threejs-live/<run>/review_in.json + the run back in line
async function review(run, action, body) {
  const base = `threejs-live/${run.id}`, rd = (p) => json(readStore("blocky-worlds-renders", p) ?? Buffer.from("null")), wr = (p, x) => writeStore("blocky-worlds-renders", p, Buffer.from(JSON.stringify(x)));
  const feed = rd(`${base}/feed.json`), rv = feed?.review;
  if (!rv?.wait) throw new ApiErr(400, "BAD_INPUT", "The review is closed: the video is already being made.");
  if (!rv.open) throw new ApiErr(400, "BAD_INPUT", "Your video is already being made.");
  const shots = feed.shots ?? [], total = shots.length, cur = rd(`${base}/review_in.json`) ?? {}; cur.actions = Array.isArray(cur.actions) ? cur.actions : [];
  const shotOf = () => { const n = Number(body.shot); if (!Number.isInteger(n) || n < 1 || n > total) throw new ApiErr(400, "BAD_INPUT", `Pick a shot from 1 to ${total}.`); return n; };
  const saveIn = () => wr(`${base}/review_in.json`, cur);
  const wake = () => { const r0 = run.render ?? {}; if (r0.review?.paused && !r0.review?.resume && run.studio_stage === "review" && !run.worker_id) { run.status = "queued"; run.render = { ...r0, review: { ...r0.review, resume: true } }; run.updated_at = now(); save(); } };
  const view = () => ({ open: true, wait: true, fixes: { used: Number(rv.fixes?.used) || 0, max: Number(rv.fixes?.max) || 15 }, fixCredit: 0, busy: { what: "starting", shots: [] }, notes: rv.notes ?? [] });
  if (action === "reviewContinue") { cur.actions.push({ id: crypto.randomUUID(), kind: "continue", at: now() }); saveIn(); wake(); return { ok: true, reply: "Making your video now.", review: view() }; }
  if (action === "reviewScene") {
    const n = shotOf(), scene = String(body.scene ?? "").trim().slice(0, 400); if (!scene) throw new ApiErr(400, "BAD_INPUT", "Describe the shot you want.");
    const m = rd(`${base}/review_menu.json`)?.[n]; if (!m?.menu) throw new ApiErr(400, "BAD_INPUT", "This shot can't be changed right now. Try again in a minute.");
    const sp0 = shots[n - 1]?.still ?? shots[n - 1]?.thumb, still = sp0 ? readStore("blocky-worlds-renders", sp0)?.toString("base64") ?? null : null;
    const r = await DR.interpretScene({ apiKey: ENV.ANTHROPIC_API_KEY, menu: m.menu, line: m.line, scene, stillB64: still }), sceneId = crypto.randomUUID();
    wr(`${base}/scenes/${sceneId}.json`, { n, words: scene, shows: r.shows, choice: r.row, at: now() }); run.cost_usd = +(Number(run.cost_usd ?? 0) + (r.usd || 0)).toFixed(6); save();
    return { ok: r.ok, shows: String(r.shows ?? "").slice(0, 240), sceneId, ...(r.cant ? { cant: r.cant } : {}), ...(r.offer ? { offer: r.offer } : {}) };
  }
  if (action === "reviewAiFix") {
    const ai = rv.aiFix; if (!ai || ai.state !== "ready" || !(ai.shots ?? []).length) throw new ApiErr(400, "BAD_INPUT", "There are no marked shots for the AI to fix.");
    cur.actions.push({ id: crypto.randomUUID(), kind: "aifix", charged: 0, at: now() }); saveIn(); wake();
    return { ok: true, credits: 0, reply: `Fixing ${ai.shots.length} shot${ai.shots.length === 1 ? "" : "s"} (local test: no credits).`, review: view() };
  }
  const n = shotOf(), quick = body.quick ? String(body.quick) : null, sceneId = body.sceneId ? String(body.sceneId) : null, note = String(body.note ?? "").trim().slice(0, 300);
  let act;
  if (sceneId) { const sc = rd(`${base}/scenes/${sceneId}.json`); if (!sc || sc.n !== n) throw new ApiErr(400, "BAD_INPUT", "That scene has expired. Describe it again."); act = { kind: "scene", n, scene: sc.choice, words: sc.words, shows: sc.shows }; }
  else if (quick) { if (!DR.QUICK.some((q) => q.id === quick)) throw new ApiErr(400, "BAD_INPUT", "Pick one of the quick fixes."); act = { kind: "quick", n, quick }; }
  else if (note) act = { kind: "note", n, note };
  else throw new ApiErr(400, "BAD_INPUT", "Say what to change.");
  cur.actions.push({ id: crypto.randomUUID(), ...act, at: now() }); saveIn(); wake();
  const label = quick ? DR.QUICK.find((q) => q.id === quick).label.toLowerCase() : sceneId ? act.shows : note;
  return { ok: true, reply: `Shooting shot ${n} again: ${String(label).slice(0, 120)}.`, applied: [{ n, note: String(label).slice(0, 300) }], review: view() };
}

// ------------------------------------------------------------------ the server
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, BASE);
    if (req.method === "OPTIONS") { res.writeHead(204, cors(req)); return res.end(); }
    if (u.pathname.startsWith("/files/")) {
      const [bucket, ...rest] = u.pathname.slice(7).split("/").map(decodeURIComponent), b = readStore(bucket, rest.join("/"));
      if (!b) return send(req, res, 404, { message: "not found" });
      const ext = path.extname(rest.at(-1) ?? "").toLowerCase(), type = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".json": "application/json", ".m4a": "audio/mp4" }[ext] ?? "application/octet-stream";
      res.writeHead(200, { "Content-Type": type, ...cors(req), ...(u.searchParams.get("download") ? { "Content-Disposition": `attachment; filename="${u.searchParams.get("download").replace(/"/g, "")}"` } : {}) }); return res.end(b);
    }
    if (u.pathname === "/functions/v1/blocky-worlds-api") {
      if (req.method === "GET") return send(req, res, 200, { ok: true, local: true, engine: "local", worker: Object.values(db.workers).some((w) => Date.now() - Date.parse(w.seen_at ?? 0) < 60_000) });
      try { return send(req, res, 200, await chatApi(req, res)); }
      catch (e) { const st = e.status ?? 500; return send(req, res, st, { error: e.message, code: e.code ?? "SERVER", ...(e.extra ?? {}), local: true }); }
    }
    // (this laptop's own tests, the local key only) an order without the chat, and a review action on it
    if (u.pathname === "/local/order" || u.pathname === "/local/review") {
      if ((req.headers.apikey ?? "") !== CFG.key) return send(req, res, 401, { message: "local key only" });
      const b = json(await bodyOf(req)) ?? {};
      if (u.pathname === "/local/review") { const run = db.runs.find((x) => x.id === b.runId); if (!run) return send(req, res, 404, { error: "no such run" }); try { return send(req, res, 200, await review(run, b.action, b)); } catch (e) { return send(req, res, e.status ?? 500, { error: e.message }); } }
      const d = { id: crypto.randomUUID(), user_id: CFG.ownerId, source: "own", title: String(b.title ?? "Local test"), length_sec: Number(b.lengthSec) || 60, lines: (b.lines ?? []).map((t) => ({ part: "own", text: String(t?.text ?? t) })), post: { title: String(b.title ?? "") }, created_at: now(), updated_at: now() };
      db.drafts.push(d);
      const r = { id: crypto.randomUUID(), user_id: CFG.ownerId, draft_id: d.id, title: d.title, length_sec: d.length_sec, lines: d.lines, narration: narrationOf({ title: d.title, lines: d.lines }), post: d.post, narrator: NARRATOR, end_card: null, card: null,
        status: "queued", engine: "studio", env: "test", render: {}, files: {}, credits_charged: 0, credits_refunded: 0, cost_usd: 0, pct: 0, created_at: now(), updated_at: now(), stage_at: now(), studio_builds: [], local: true };
      db.runs.push(r); save(); say(`local test order ${r.id.slice(0, 8)} "${r.title}" queued (from this laptop)`); return send(req, res, 200, runView(r));
    }
    if (u.pathname.startsWith("/rest/v1/") || u.pathname.startsWith("/storage/v1/")) return workerApi(req, res, u);
    send(req, res, 404, { message: "not found" });
  } catch (e) { say(`error: ${e?.message ?? e}`); try { send(req, res, 500, { error: String(e?.message ?? e) }); } catch { /* */ } }
}).listen(PORT, "127.0.0.1", () => say(`local test mode: ${BASE}/functions/v1/blocky-worlds-api (owner ${CFG.ownerId.slice(0, 8)}), store ${LR}`));
