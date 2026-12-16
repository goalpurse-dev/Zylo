// debug: black eye + bloom off / glints hidden / look pass off; and which meshes a ray from the camera to the eye hits
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const E = await openEngine(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
const r = await E.page.evaluate(async () => {
  const THREE = await import("three");
  const EN = window.ENGINE, S = EN.scene; let eye; const glints = [];
  S.traverse((o) => { if (o.name === "Me_eyeR") eye = o; if (/glint/.test(o.name) && o.isMesh) glints.push(o); });
  const mean = () => { EN.frame(3.5); const d = document.getElementById("out").getContext("2d").getImageData(140, 440, 60, 80).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return Math.round(s / (d.length / 4)); };
  eye.material = new THREE.MeshBasicMaterial({ color: 0 });
  const out = { black: mean() };
  EN.bloom.enabled = false; out.noBloom = mean();
  glints.forEach((g) => (g.visible = false)); out.noBloomNoGlint = mean();
  EN.look.enabled = false; out.noLook = mean();
  // ray: camera -> eye centre, every hit
  EN.frame(3.5);
  const c = new THREE.Box3().setFromObject(eye).getCenter(new THREE.Vector3()), o = EN.cam.position.clone();
  const rc = new THREE.Raycaster(o, c.clone().sub(o).normalize());
  out.hits = rc.intersectObjects(S.children, true).slice(0, 6).map((h) => [h.object.name, h.object.material?.name, h.object.material?.transparent, +h.distance.toFixed(3)]);
  return out;
});
console.log(JSON.stringify(r));
await E.close();
