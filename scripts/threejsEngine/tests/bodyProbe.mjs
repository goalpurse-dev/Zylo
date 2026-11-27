// debug: the actor's whole-body box and its screen extent at time t; the 3 biggest meshes in it
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const [job, t] = process.argv.slice(2);
const E = await openEngine(JSON.parse(fs.readFileSync(job, "utf8")));
console.log(JSON.stringify(await E.page.evaluate(async (t) => {
  const THREE = await import("three");
  const EN = window.ENGINE; EN.frame(t);
  const A = Object.values(EN.actors).find((a) => a.group.visible), b = new THREE.Box3().setFromObject(A.group);
  const pts = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(x, y, z).project(EN.cam); pts.push([+((v.x + 1) / 2).toFixed(2), +((1 - v.y) / 2).toFixed(2)]); }
  const big = []; A.group.traverse((o) => { if (o.isMesh) { const bb = new THREE.Box3().setFromObject(o); const s = bb.getSize(new THREE.Vector3()); big.push([o.name, +s.length().toFixed(2)]); } });
  big.sort((a, b) => b[1] - a[1]);
  return { size: b.getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(2)), pts, big: big.slice(0, 3) };
}, Number(t))));
await E.close();
