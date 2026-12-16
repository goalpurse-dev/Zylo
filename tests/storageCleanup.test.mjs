// The storage cleanup allow-list + decisions (owner 2026-12-16): what may go, what must never go.
import test from "node:test";
import assert from "node:assert/strict";
import { ruleFor, decide, bucketsToScan, OWNER_USER_IDS } from "../supabase/functions/_shared/storageCleanup/rules.js";
import { runCleanup, pgArray } from "../supabase/functions/_shared/storageCleanup/run.js";
import { isOwnClipUpload, clipKey, r2Key, isR2Path } from "../supabase/functions/_shared/clipping/r2.js";

const U = "11111111-2222-4333-8444-555555555555", J = "66666666-7777-4888-9999-aaaaaaaaaaaa", OWNER = OWNER_USER_IDS[0];
const rule = (bucket, p) => ruleFor({ bucket })(p)?.rule.id ?? null;

test("allow-list: outputs and temp files are matched to the right rule", () => {
  assert.equal(rule("generated", `runware/images/${J}.png`), "runware-output");
  assert.equal(rule("generated", `runware/images/${J}.png.thumb.webp`), "runware-output"); // the WebP thumbnail goes with it
  assert.equal(rule("generated", `long-form/scenes/${J}/001-v2.jpg.thumb.webp`), "long-form-assets");
  assert.equal(rule("generated", "long-form/qa/proof-3-1.jpg"), "long-form-qa");
  assert.equal(rule("generated", `long-form/scenes/${J}/1-v2.jpg`), "long-form-assets");
  assert.equal(rule("cutaway-renders", `prod/${U}/${J}/final.mp4`), "cutaway-output");
  assert.equal(rule("blocky-worlds-renders", `prod/${U}/${J}/review-pack.tgz`), "town-packs");
  assert.equal(rule("blocky-worlds-renders", `prod/${U}/${J}/final.mp4`), "town-output");
  assert.equal(rule("long-form-renders", `${J}/${U}/chunks/chunk-1.mp4`), "long-form-render-temp");
  assert.equal(rule("long-form-renders", `${J}/${U}/output/final.mp4`), "long-form-render-output");
  assert.equal(rule("clipping", `${U}/${J}/editor-source.mp4`), "clip-editor-source");
  assert.equal(rule("clipping", `${U}/${J}/c3/source.mp4`), "clip-editor-source");
  assert.equal(rule("clipping", `${U}/${J}/video.mp4`), "clip-output");
  assert.equal(rule("clipping", `${U}/${J}/thumb.webp`), "clip-output");
  assert.equal(rule("clipping", `${U}/${J}/c3/clip.mp4`), "clip-output");
  assert.equal(rule("clipping", `${U}/uploads/${J}/source.mp4`), "clip-upload");
  assert.equal(rule("reference-images", `${U}/${J}.png`), "reference-images-free");
  assert.equal(ruleFor({ r2Key: `clipping/${U}/${J}/video.mp4` })?.rule.id, "clip-output");
});

test("allow-list: system assets, owner tools and unknown folders are never matched", () => {
  for (const [b, p] of [
    ["generated", "assets/fonts/LilitaOne-Regular.ttf"], ["generated", "blocky/showcase/a.mp4"], ["generated", "fruit/examples/x.mp4"],
    ["generated", "long-form/style-previews/abc.png"], ["generated", "blocky-worlds-test/blender-kit/x.tgz"], ["generated", "blocky-worlds-test/threejs-pod/x/res_1_1.bin"],
    ["generated", "new-feature/whatever.png"], ["public-assets", `published/${U}/a.mp4`], ["showcase", "community/a.mp4"], ["content-machine", "studio/x/video.mp4"],
    ["user-assets", `${U}/director/a.png`], ["clipping-gameplay", "city-runner.mp4"], ["clipping-showcase", "doc-eiffel/a.mp4"], ["reference-images", `ref-${J}.png`],
    ["cutaway-renders", "premade/x.mp4"], ["blocky-worlds-renders", `threejs-live/${J}/shot_1_v1.jpg`], ["clipping", `${U}/${J}/unknown.bin`],
  ]) assert.equal(rule(b, p), null, `${b}/${p}`);
  assert.equal(ruleFor({ r2Key: `other/${U}/${J}/video.mp4` }), null);
  assert.ok(bucketsToScan().every((b) => !["public-assets", "showcase", "content-machine", "user-assets"].includes(b.bucket)));
});

test("decide: owner and unknown users keep everything; paid 30 / free 7 for clips; refs only for never-paid", () => {
  const clip = ruleFor({ bucket: "clipping" })(`${U}/${J}/video.mp4`).rule;
  const ref = ruleFor({ bucket: "reference-images" })(`${U}/${J}.png`).rule;
  const src = ruleFor({ bucket: "clipping" })(`${U}/${J}/editor-source.mp4`).rule;
  assert.equal(decide(clip, 400, { userId: OWNER, everPaid: false }).del, false);
  assert.equal(decide(clip, 400, { userId: null, everPaid: false }).del, false);
  assert.equal(decide(clip, 8, { userId: U, everPaid: false }).del, true);
  assert.equal(decide(clip, 8, { userId: U, everPaid: true }).del, false);
  assert.equal(decide(clip, 31, { userId: U, everPaid: true }).del, true);
  assert.equal(decide(src, 3.1, { userId: U, everPaid: true }).del, true);
  assert.equal(decide(src, 2.9, { userId: U, everPaid: false }).del, false);
  assert.equal(decide(ref, 90, { userId: U, everPaid: true }).del, false);
  assert.equal(decide(ref, 16, { userId: U, everPaid: false }).del, true);
  assert.equal(decide(ref, 14, { userId: U, everPaid: false }).del, false);
});

test("runCleanup (dry, fake db): Long Form files of the owner or of nobody known are kept", async () => {
  const P = "99999999-9999-4999-8999-999999999999", OP = "88888888-8888-4888-8888-888888888888";
  const old = Date.now() - 40 * 86_400_000;
  const objects = {
    generated: [`long-form/scenes/${P}/1-v1.jpg`, `long-form/scenes/${OP}/1-v1.jpg`, `long-form/scenes/${J}/1-v1.jpg`, `runware/images/${J}.png`],
  };
  const query = async (sql, params) => {
    if (/from storage\.objects/.test(sql)) return (objects[params[0]] ?? []).map((name) => ({ name, t: old, size: 10 }));
    if (/from public\.long_form_projects where id/.test(sql)) return [{ id: P, u: U }, { id: OP, u: OWNER }];
    if (/from public\.jobs/.test(sql)) return []; // the runware job has no row -> unknown -> kept
    return [];
  };
  const sum = await runCleanup({ query, storage: null, r2: null, dry: true, log: () => {} });
  assert.equal(sum.files, 1);
  assert.deepEqual(Object.keys(sum.byRule), ["long-form-assets"]);
  assert.equal(sum.kept["site-owner"], 1);
  assert.equal(sum.kept["owner-unknown"], 2);
});

test("runCleanup pages past files that are kept forever (keyset on created_at, name)", async () => {
  // 7 old reference images: 5 of the site owner first, then 2 of a never-paid user; pages of 2 rows
  const base = Date.now() - 40 * 86_400_000;
  const rows = [...Array(5)].map((_, i) => `${OWNER}/a${i}.png`).concat([`${U}/b0.png`, `${U}/b1.png`])
    .map((name, i) => ({ name, c: new Date(base + i * 1000).toISOString(), t: base + i * 1000, size: 100 }));
  let reads = 0;
  const query = async (sql, params) => {
    if (/from storage\.objects/.test(sql)) {
      if (params[0] !== "reference-images") return [];
      reads++;
      const [c, n, lim] = [params[3], params[4], params[5]];
      return rows.filter((r) => c === "-infinity" || r.c > c || (r.c === c && r.name > n)).slice(0, lim);
    }
    return [];
  };
  const sum = await runCleanup({ query, storage: null, r2: null, dry: true, log: () => {}, page: 2 });
  assert.equal(sum.files, 2);
  assert.equal(sum.kept["site-owner"], 5);
  assert.equal(reads, 4);
  assert.equal(sum.stoppedEarly, false);
});

test("r2 paths and upload ownership", () => {
  assert.equal(clipKey(`${U}/uploads/${J}/source.mp4`), `clipping/${U}/uploads/${J}/source.mp4`);
  assert.ok(isR2Path(`r2:clipping/${U}/x`) && r2Key(`r2:clipping/${U}/x`) === `clipping/${U}/x`);
  assert.ok(isOwnClipUpload(`${U}/uploads/${J}/source.mp4`, U));
  assert.ok(isOwnClipUpload(`r2:clipping/${U}/uploads/${J}/source.mp4`, U));
  assert.ok(!isOwnClipUpload(`r2:clipping/${J}/uploads/${U}/source.mp4`, U));
  assert.equal(pgArray(['a"b', "c"]), '{"ab","c"}');
});
