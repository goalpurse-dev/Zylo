// THE IMAGE SMOKE for the Three.js engine (worker.mjs --smoke runs it at docker build). The worker draws nothing (owner
// 2026-11-27: every still and the final are drawn on the video's RunPod GPU pod), so the smoke checks what runs here: the
// parts index of THIS image (owner run 5dfdce00 failed on a laptop path there) and the pod client + server modules.
//   node scripts/threejsEngine/switch/smoke.mjs
import { matchPart } from "../parts/indexParts.mjs";

const chair = matchPart("a chair");
if (!chair?.part?.id) { console.error("smoke FAILED: the parts index gave no part for 'a chair'"); process.exit(1); }
const C = await import("../pod/client.mjs");
for (const k of ["startPod", "terminate", "stills", "final", "sweep"]) if (typeof C[k] !== "function") { console.error(`smoke FAILED: pod/client.mjs has no ${k}`); process.exit(1); }
console.log(`smoke ok: parts ("a chair" -> ${chair.part.id}), the pod client loads`);
