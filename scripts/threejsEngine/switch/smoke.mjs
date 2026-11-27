// THE IMAGE SMOKE for the Three.js engine (worker.mjs --smoke runs it at docker build): one still of a tiny studio job in
// this machine's Chromium (THREEJS_GPU, swiftshader on the worker). A blank or failed still exits 1 = the build fails.
//   node scripts/threejsEngine/switch/smoke.mjs
import { openEngine } from "../render/run.mjs";
import { matchPart } from "../parts/indexParts.mjs";

// the planner's parts lookup reads the parts index of THIS image (owner run 5dfdce00 failed on a laptop path there)
const chair = matchPart("a chair");
if (!chair?.part?.id) { console.error("smoke FAILED: the parts index gave no part for 'a chair'"); process.exit(1); }
console.log(`parts ok: "a chair" -> ${chair.part.id}`);

const job = { width: 270, height: 480, fps: 30, duration: 1, assets: {}, things: {}, recipes: { _box: { prims: [{ t: "box", at: [0, 0, 0.6], s: [1.2, 1.2, 1.2], c: "#C0392B" }], states: [] } }, monsters: {},
  set: { kind: "studio", time: "day" }, words: [], captions: false,
  shots: [{ t0: 0, t1: 1, size: "wide", light: "lit", cam: { loc: [0, -6, 2.2], tgt: [0, 0, 0.6], lens: 30, move: "locked" }, actors: [], props: [{ recipe: "_box", pos: [0, 0, 0] }], things: [], monsters: [] }] };
const E = await openEngine(job, { log: (m) => console.log(m) });
try {
  await E.page.evaluate(() => window.ENGINE.frame(0.5));
  const png = await E.page.evaluate(() => window.ENGINE.capture("png"));
  const bytes = Buffer.from(png.slice(png.indexOf(",") + 1), "base64").length;
  const renderer = await E.page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const e = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "webgl2") : "none"; });
  if (bytes < 2000) { console.error(`smoke FAILED: blank still (${bytes} bytes)`); process.exitCode = 1; }
  else console.log(`smoke ok: a still rendered (${bytes} bytes, ${renderer})`);
} finally { await E.close(); }
