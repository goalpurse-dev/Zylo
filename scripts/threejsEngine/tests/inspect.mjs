// debug: print the live materials of meshes whose names match a pattern
import fs from "node:fs";
import { openEngine } from "../render/run.mjs";
const [job, pat] = process.argv.slice(2);
const E = await openEngine(JSON.parse(fs.readFileSync(job, "utf8")));
console.log(JSON.stringify(await E.page.evaluate((p) => { const out = []; window.ENGINE.scene.traverse((o) => { if (o.isMesh && new RegExp(p).test(o.name)) { const m = o.material; out.push({ o: o.name, type: m.type, name: m.name, color: m.color?.getHexString(), rough: m.roughness, metal: m.metalness, cc: m.clearcoat, spec: m.specularIntensity, specC: m.specularColor?.getHexString(), sheen: m.sheen, transp: m.transparent, opac: m.opacity, side: m.side, emissive: m.emissive?.getHexString(), ei: m.emissiveIntensity, vc: m.vertexColors, ior: m.ior, trans: m.transmission }); } }); return out; }, pat), null, 0).replace(/\},\{/g, "},\n{"));
await E.close();
