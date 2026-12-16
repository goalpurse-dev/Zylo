// the planner's row schema stays inside the API's structured-output limit (2026-11-29: "The Knock at Midnight" failed because
// a new optional field made it 26 optional fields; the API allows 24). Counted with every optional extra switched on.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export async function plannerRowSchema({ extras = true } = {}) {
  const R = new URL("../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const lines = fs.readFileSync(R + "scripts/threejsEngine/port/storyV2.mjs", "utf8").split("\n");
  const a = lines.findIndex((l) => l.startsWith("const rowSchema = ")), b = lines.findIndex((l, i) => i > a && l.startsWith("  effect: "));
  const src = lines.slice(a, b + 1).join("\n");
  const { buildCatalogue } = await import(pathToFileURL(R + "scripts/threejsEngine/v2src/catalogue.mjs").href);
  const C = await buildCatalogue();
  const A_ = (it) => ({ type: "array", items: it }), S_ = { type: "string" }, I_ = { type: "integer" };
  const f = new Function("A_", "S_", "I_", "usedPlaces", "C", "STAGE_PAIRS", "POSE_ENUM", "FACES_OK", "OBJS", "GIANT_IDS", "SCARE_IDS", "CAMMOVE_IDS", `${src}\nreturn rowSchema;`);
  return f(A_, S_, I_, ["suburb"], C, ["none"], ["stand"], ["neutral"], [{ id: "x", kind: "object", via: "object" }], extras ? ["giant"] : [], extras ? ["under_bed"] : [], extras ? ["push_in"] : []);
}
export function optionalCount(s) {
  let n = 0;
  const walk = (x) => {
    if (!x || typeof x !== "object") return;
    if (x.type === "object" && x.properties) { const req = new Set(x.required ?? []); for (const [k, v] of Object.entries(x.properties)) { if (!req.has(k)) n++; walk(v); } }
    if (x.items) walk(x.items); for (const k of ["anyOf", "oneOf", "allOf"]) (x[k] ?? []).forEach(walk);
  };
  walk(s); return n;
}
test("the planner's row schema has at most 24 optional fields, every extra on", async () => {
  const n = optionalCount(await plannerRowSchema({ extras: true }));
  assert.ok(n <= 24, `${n} optional fields (the API allows 24)`);
});
