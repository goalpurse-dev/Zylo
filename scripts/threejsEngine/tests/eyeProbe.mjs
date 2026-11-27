// debug: eye brightness (mean L of the eye's screen box) with one eye-material property changed at a time
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const E = await openEngine(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
const tests = [{}, { clearcoat: 0 }, { envMapIntensity: 0 }, { specularIntensity: 0 }, { clearcoat: 0, envMapIntensity: 0, specularIntensity: 0 }, { _env: 0 }];
for (const t of tests) {
  const v = await E.page.evaluate((t) => {
    const S = window.ENGINE.scene; let eye;
    S.traverse((o) => { if (o.name === "Me_eyeR") eye = o; });
    const m = eye.material, keep = { clearcoat: m.clearcoat, envMapIntensity: m.envMapIntensity, specularIntensity: m.specularIntensity }, ek = S.environmentIntensity;
    for (const [k, x] of Object.entries(t)) if (k === "_env") S.environmentIntensity = x; else m[k] = x;
    m.needsUpdate = true;
    window.ENGINE.frame(3.5);
    const c = document.getElementById("out").getContext("2d"), d = c.getImageData(140, 440, 60, 80).data;
    let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    Object.assign(m, keep); S.environmentIntensity = ek; m.needsUpdate = true;
    return Math.round(s / (d.length / 4));
  }, t);
  console.log(JSON.stringify(t), "eye mean", v);
}
await E.close();
