// PORT: stills through THE FRAMING GATE. <dir>/job.json (one place / time / states), <dir>/gate.json [{t, meta}] ->
// a PNG per entry + <dir>/gate_out.json [{t, png, fails}]. Free (the laptop GPU).
//   node scripts/threejsEngine/port/gateStills.mjs <dir>
import fs from "node:fs";
import path from "node:path";
import { openEngine } from "../render/run.mjs";

const dir = path.resolve(process.argv[2]);
const job = JSON.parse(fs.readFileSync(path.join(dir, "job.json"), "utf8")), list = JSON.parse(fs.readFileSync(path.join(dir, "gate.json"), "utf8"));
const E = await openEngine(job, { log: () => {} });
const out = [];
for (const [k, g] of list.entries()) {
  const r = await E.page.evaluate(([t, m]) => window.ENGINE.gateAt(t, m), [g.t, g.meta]);
  const png = await E.page.evaluate(() => window.ENGINE.capture("png"));
  const f = path.join(dir, `still_${k + 1}.png`);
  fs.writeFileSync(f, Buffer.from(png.slice(png.indexOf(",") + 1), "base64"));
  out.push({ t: g.t, png: f, fails: r.fails });
}
fs.writeFileSync(path.join(dir, "gate_out.json"), JSON.stringify(out, null, 1));
await E.close();
