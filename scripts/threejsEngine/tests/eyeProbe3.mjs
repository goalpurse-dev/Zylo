// debug: the eye with replacement materials
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const E = await openEngine(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
const r = await E.page.evaluate(async () => {
  const THREE = await import("three");
  const S = window.ENGINE.scene; let eye; S.traverse((o) => { if (o.name === "Me_eyeR") eye = o; });
  const mean = () => { window.ENGINE.frame(3.5); const d = document.getElementById("out").getContext("2d").getImageData(140, 440, 60, 80).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return Math.round(s / (d.length / 4)); };
  const m0 = eye.material, out = {};
  for (const [k, m] of Object.entries({ basicBlack: new THREE.MeshBasicMaterial({ color: 0 }), stdBlackR1: new THREE.MeshStandardMaterial({ color: 0, roughness: 1 }), stdEyeColR012: new THREE.MeshStandardMaterial({ color: m0.color, roughness: 0.12 }), lambert: new THREE.MeshLambertMaterial({ color: m0.color }) })) { eye.material = m; out[k] = mean(); }
  eye.material = m0;
  out.normals = !!eye.geometry.attributes.normal; out.det = eye.matrixWorld.determinant().toExponential(2);
  out.attrs = Object.keys(eye.geometry.attributes);
  return out;
});
console.log(JSON.stringify(r));
await E.close();
