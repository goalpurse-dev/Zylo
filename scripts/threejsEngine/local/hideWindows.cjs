// NO CONSOLE WINDOWS (owner 2026-11-29: "a black console window keeps popping up ~15 times a minute"): the local test
// worker runs detached with no console, so every program it starts (the stills' headless browser, python, ffmpeg, node)
// got a NEW visible console window. Loaded into every node process of local test mode (NODE_OPTIONS --require), this
// makes every child process start hidden (windowsHide: true) unless a caller asks otherwise.
const cp = require("node:child_process");
const opt = (a, idx) => {
  const o = a[idx];
  if (o && typeof o === "object" && !Array.isArray(o)) { if (o.windowsHide === undefined) a[idx] = { ...o, windowsHide: true }; }
  else if (o === undefined || typeof o === "function") a.splice(idx, 0, { windowsHide: true });
  return a;
};
for (const k of ["spawn", "spawnSync", "execFile", "execFileSync", "fork"]) {
  const f = cp[k];
  cp[k] = function (...a) { return f.apply(this, opt(a, Array.isArray(a[1]) ? 2 : 1)); };
}
for (const k of ["exec", "execSync"]) {
  const f = cp[k];
  cp[k] = function (...a) { return f.apply(this, opt(a, 1)); };
}
require("node:module").syncBuiltinESMExports();   // the ESM `import { spawn } from "node:child_process"` sees these too
