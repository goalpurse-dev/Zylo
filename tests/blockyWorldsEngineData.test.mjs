// (owner 2026-12-17) The worker build reads the Three.js engine data from the bucket or a data folder and refuses unless
// all 3,239 files of the live list are present with the live sha256 and nothing else is.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { checkData, dataKeep, engineData, liveDataList } from "../scripts/blockyWorlds/studioWorker/buildContext.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");

test("the committed live list: 3,239 engine data files, each a data file the build keeps, no repeats", () => {
  const list = liveDataList();
  assert.equal(list.length, 3239);
  assert.equal(new Set(list.map((f) => f.file)).size, 3239);
  for (const f of list) { assert.ok(dataKeep(f.file), f.file); assert.match(f.sha256, /^[0-9a-f]{64}$/); }
});

test("checkData: all present and equal passes; a missing, changed or extra file refuses", () => {
  const list = [{ file: "parts/index.json", sha256: sha("a") }, { file: "cast2/x.glb", sha256: sha("b") }];
  const files = { "parts/index.json": "a", "cast2/x.glb": "b", "notes.txt": "ignored (not a data file)" };
  const run = (fs_) => checkData(list, Object.keys(fs_), (f) => sha(fs_[f]));
  assert.equal(run(files).ok, true);
  const miss = run({ "parts/index.json": "a" });
  assert.equal(miss.ok, false); assert.deepEqual(miss.missing, ["cast2/x.glb"]);
  const chg = run({ ...files, "cast2/x.glb": "B" });
  assert.equal(chg.ok, false); assert.deepEqual(chg.changed, ["cast2/x.glb"]);
  const extra = run({ ...files, "library/new.json": "c" });
  assert.equal(extra.ok, false); assert.deepEqual(extra.extra, ["library/new.json"]);
});

test("engineData: a folder missing files is refused; a complete folder passes; bucket without R2 settings is refused", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zyvo-data-test-"));
  try {
    const list = [{ file: "parts/index.json", bytes: 1, sha256: sha("a") }, { file: "learned/rules.json", bytes: 1, sha256: sha("b") }];
    fs.mkdirSync(path.join(dir, "parts"), { recursive: true });
    fs.writeFileSync(path.join(dir, "parts/index.json"), "a");
    const r1 = await engineData({ env: { THREEJS_DATA_DIR: dir }, list });
    assert.equal(r1.ok, false); assert.match(r1.problems[0], /1 of 2 engine data files missing: learned\/rules\.json/);
    fs.mkdirSync(path.join(dir, "learned"), { recursive: true });
    fs.writeFileSync(path.join(dir, "learned/rules.json"), "b");
    const r2 = await engineData({ env: { THREEJS_DATA_DIR: dir }, list });
    assert.equal(r2.ok, true); assert.equal(r2.files.length, 2);
    const r3 = await engineData({ env: { THREEJS_DATA_BUCKET_PREFIX: "engine-data/x" }, list });
    assert.equal(r3.ok, false); assert.match(r3.problems[0], /R2 is not/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
