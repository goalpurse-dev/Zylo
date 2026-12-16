// debug: what covers the eye? hide it / paint it, then list meshes whose screen boxes overlap the eye
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const E = await openEngine(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
const r = await E.page.evaluate(async () => {
  const THREE = await import("three");
  const S = window.ENGINE.scene; let eye;
  S.traverse((o) => { if (o.name === "Me_eyeR") eye = o; });
  const mean = () => { window.ENGINE.frame(3.5); const d = document.getElementById("out").getContext("2d").getImageData(140, 440, 60, 80).data; let s = 0, r = 0; for (let i = 0; i < d.length; i += 4) { s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; r += d[i]; } return [Math.round(s / (d.length / 4)), Math.round(r / (d.length / 4))]; };
  const out = { base: mean() };
  const m0 = eye.material; eye.material = new THREE.MeshBasicMaterial({ color: 0xff0000 }); out.red = mean(); eye.material = m0;
  eye.visible = false; out.hidden = mean(); eye.visible = true;
  // who is near the eye in world space
  eye.updateWorldMatrix(true, false);
  const c = new THREE.Box3().setFromObject(eye).getCenter(new THREE.Vector3()), near = [];
  S.traverse((o) => { if (o.isMesh && o.visible && o !== eye) { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty() && b.distanceToPoint(c) < 0.05) near.push([o.name, o.material.name, b.getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(3))]); } });
  out.near = near; out.eyeSize = new THREE.Box3().setFromObject(eye).getSize(new THREE.Vector3()).toArray().map((x) => +x.toFixed(3));
  return out;
});
console.log(JSON.stringify(r, null, 0));
await E.close();
