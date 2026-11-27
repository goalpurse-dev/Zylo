// debug: the projected head-box corners at time t (x, y in 0..1, z)
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const [job, t] = process.argv.slice(2);
const E = await openEngine(JSON.parse(fs.readFileSync(job, "utf8")));
console.log(JSON.stringify(await E.page.evaluate(async (t) => {
  const THREE = await import("three");
  const EN = window.ENGINE; EN.frame(t);
  const A = Object.values(EN.actors).find((a) => a.group.visible), g = A.J.head.geometry, b = g.boundingBox, out = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(x, y, z).applyMatrix4(A.J.head.matrixWorld).project(EN.cam); out.push([+((v.x + 1) / 2).toFixed(3), +((1 - v.y) / 2).toFixed(3)]); }
  const c = new THREE.Vector3().setFromMatrixPosition(A.J.head.matrixWorld); return { out, head: [c.x, -c.z, c.y].map((x) => +x.toFixed(2)), cam: EN.cam.position.toArray().map((x) => +x.toFixed(2)), shot: EN.shotAt(t), hs: A.J.head.matrixWorld.getMaxScaleOnAxis().toFixed(3), bb: [b.min.toArray(), b.max.toArray()] };
}, Number(t))));
await E.close();
