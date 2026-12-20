// The logged-out Home, studio tutorials, Maestro's face and the light posters (owner 2026-11-26).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const exists = (p) => fs.existsSync(new URL(`../public${p}`, import.meta.url));
const size = (p) => fs.statSync(new URL(`../public${p}`, import.meta.url)).size;

test("Home: visitors who aren't signed in get the landing page; the server render is the landing page", () => {
  const home = read("src/pages/workspace/HomeV2.jsx");
  assert.match(home, /return signedIn \? <SignedInHome \/> : <LandingHome \/>;/);
  assert.match(home, /const signedIn = mounted && /, "the first render is the landing page (same as the server's)");
  const landing = read("src/components/landing-home/LandingHome.jsx");
  for (const id of ["BuildScroll", "OldWayNewWay", "SeeItMakeYours", "TrendingTemplates", "ClaudeCards", "ToolBento", "RewardsStrip", "TutorialsRow", "FinalCta"]) assert.ok(landing.includes(`<${id}`), id);
  assert.ok(landing.indexOf("<StudioCards") < landing.indexOf("<BuildScroll"), "studios right under the hero");
});

test("Home landing copy stays true after the engine switch: no tool name, no made-up time", () => {
  const all = ["LandingHero", "BuildScroll", "OldWayNewWay", "SeeItMakeYours", "LandingExtras"].map((f) => read(`src/components/landing-home/${f}.jsx`)).join("\n");
  const visible = all.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(visible, /Blender/);
  assert.doesNotMatch(visible, /30.45 minutes/);
  assert.match(all, /Not AI slop\.<br \/>Real 3D worlds\./);
  for (let i = 1; i <= 6; i++) for (const shape of ["16x9", "9x16"]) assert.ok(exists(`/media/how-its-built/steps/${shape}-${i}.webp`), `${shape}-${i}`);
  // example prompts are marked as examples (no saved prompt exists for these videos)
  assert.match(read("src/components/landing-home/SeeItMakeYours.jsx"), />Example prompt</);
});

test("the creator count is the real one (the database), never a made-up number", () => {
  assert.match(read("src/components/landing-home/LandingHero.jsx"), /const creators = useCreatorCount\(\);/);
  assert.match(read("src/lib/creatorCount.js"), /supabase\.rpc\("public_creator_count"\)/);
});

test("a guest's idea waits through sign-up and lands in the tool's box", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.window ??= {};
  const { savePendingPrompt, peekPendingPrompt, clearPendingPrompt } = await import("../src/lib/pendingPrompt.js");
  savePendingPrompt("maestro", "a kid who grows when he laughs");
  assert.equal(peekPendingPrompt("create"), "", "only the tool it was sent to");
  assert.equal(peekPendingPrompt("maestro"), "a kid who grows when he laughs");
  assert.equal(peekPendingPrompt("maestro"), "a kid who grows when he laughs", "peeking twice is safe (React may call an initializer twice)");
  clearPendingPrompt("maestro");
  assert.equal(peekPendingPrompt("maestro"), "");
  for (const [f, tool] of [["src/pages/maestro/MaestroPage.jsx", "maestro"], ["src/components/create/PromptBar.jsx", "create"], ["src/pages/create/QuickGenerate.jsx", "quick"]]) {
    assert.ok(read(f).includes(`peekPendingPrompt("${tool}")`), f);
    assert.ok(read(f).includes(`clearPendingPrompt("${tool}")`), f);
  }
});

test("studio pages: tutorials from the one list, each studio as the owner asked", async () => {
  const { tutorialsForStudio } = await import("../src/lib/tutorials.js");
  const tools = (id) => tutorialsForStudio(id).map((t) => t.tool).sort().join(",");
  assert.equal(tools("short-form"), "in_this_town");
  assert.equal(tools("3d"), "cutaway,in_this_town");
  assert.equal(tools("explainer"), "cutaway");
  assert.equal(tools("long-form"), "long_form");
  const page = read("src/pages/create/StudioPage.jsx");
  assert.match(page, /<StudioTutorials studioId=\{studio\.id\} \/>/);
  const row = read("src/components/create/StudioTutorials.jsx");
  assert.match(row, /youtube-nocookie\.com\/embed/);
  assert.match(row, /Watch on YouTube/);
  assert.match(row, /\{on \? \(/, "the player loads only after a tap");
});

test("Maestro's face is the owner's AI Zyvo robot, on the greeting, next to its messages and in the side menu", () => {
  assert.match(read("src/components/maestro/avatar.js"), /"\/assets\/ai\/robot\.webp"/);
  assert.ok(exists("/assets/ai/robot.webp"));
  const page = read("src/pages/maestro/MaestroPage.jsx");
  assert.ok((page.match(/src=\{MAESTRO_AVATAR\}/g) || []).length >= 3);
  assert.match(read("src/components/workspace/toolshellStudio.jsx"), /src=\{MAESTRO_AVATAR\}/);
});

test("every template picture the cards load is web-sized (some originals were 2-10 MB)", async () => {
  const { STYLES, STUDIOS } = await import("../supabase/functions/_shared/director/styles.js");
  const posters = new Set();
  for (const s of STYLES) { posters.add(s.poster); for (const e of s.examples ?? []) posters.add(e.poster); for (const v of s.variants ?? []) posters.add(v.poster); }
  for (const s of STUDIOS) { posters.add(s.poster); for (const c of s.covers ?? []) posters.add(c.poster); }
  for (const p of [...posters].filter(Boolean)) {
    assert.ok(exists(p), p);
    assert.ok(size(p) < 250 * 1024, `${p} is ${Math.round(size(p) / 1024)} KB`);
  }
});

test("Quick Generate: the text on the left, then Start from an image, then Generate", () => {
  const q = read("src/pages/create/QuickGenerate.jsx");
  const text = q.indexOf('id="quick-prompt"'), pic = q.indexOf("Start from an image\" className"), go = q.indexOf('data-testid="quick-generate-go"');
  assert.ok(text > 0 && pic > text && go > pic, "order: text, picture, Generate");
});

test("Recent hides Long Form's idea-grid thumbnails (they belong to a Long Form draft)", () => {
  assert.match(read("src/components/create/useRecent.js"), /\.or\(`tool_key\.is\.null,tool_key\.neq\.\$\{THUMBNAIL_IMAGE_TOOL_KEY\}`\)/);
});

test("cold load: Supabase, the SEO data and every route but Home stay out of the first download", () => {
  const app = read("src/App.jsx");
  assert.doesNotMatch(app, /^import .*supabaseClient/m, "App does not pull the client in");
  for (const eager of ["/PublicContentLayout.jsx", "/StickmanVideoLanding.jsx", "seo/WorkspaceRouteSeo.jsx", "public-gallery/gallery", "/AuthCallback.jsx", "/LongFormScriptReadyNotifier"]) {
    assert.ok(!new RegExp(`^import [^;]*${eager.replace(/[./]/g, "\$&")}`, "m").test(app), `${eager} is not a static import`);
  }
  assert.match(read("src/lib/supabaseClient.ts"), /import\("\.\/supabaseReal"\)/);
  assert.match(read("src/pages/workspace/layout.jsx"), /LazyWorkspaceRouteSeo\.jsx/);
  // hydrated pages get their split-off code BEFORE hydrating (same result as before the split)
  const main = read("src/main.jsx");
  assert.match(main, /preloadHydrationChunks\(window\.location\.pathname\)\.then\(hydrate, hydrate\)/);
  const split = read("src/lib/splitChunks.js");
  assert.match(split, /\? \[WorkspaceLayout\.preload\(\), LayoutStudio\.preload\(\), HomeV2\.preload\(\)\]/, "Home preloads only its own code (its layout included: 2026-12-20)");
});

test("Home hydrates in place: nothing renders differently in the browser's first pass, nothing jumps", () => {
  assert.match(read("src/components/workspace/CreateMenu.jsx"), /if \(import\.meta\.env\.SSR \|\| !mounted\) return null;/);
  assert.match(read("src/components/landing-home/LandingHome.jsx"), /isHydratingFirstRender\(\)/);
  assert.match(read("src/components/workspace/toprowStudio.jsx"), /if \(loading\) return <section [^>]*data-testid="toprow-space"/, "the top bar keeps its height while loading");
  assert.match(read("src/components/launch/AnnouncementBar.jsx"), /data-testid="launch-bar-space"/, "the launch bar keeps its space");
  const hero = read("src/components/landing-home/LandingHero.jsx");
  assert.match(hero, /useCountUp\(creators, onScreen && settled\)/, "the count waits until the page has settled");
  assert.match(hero, /<PromptTabs typing=\{settled\}/);
});

test("the chat demo: everything mounted from the start, a real small clip, the card never grows", () => {
  const demo = read("src/components/landing-home/OldWayNewWay.jsx");
  assert.match(demo, /src="\/in-this-town\/clips\/milo-a\.mp4"/);
  assert.ok(size("/in-this-town/clips/milo-a.mp4") < 1.5 * 1024 * 1024);
  assert.doesNotMatch(demo, /\{stage >= \d && \(/, "no step mounts or unmounts the chat");
  assert.match(demo, /data-demo-step=\{STEPS\[step\]\}/);
});

test("Free credits for guests: sign-up first, then Rewards; only the real amounts", async () => {
  const top = read("src/components/workspace/toprowStudio.jsx");
  assert.match(top, /title="Sign up and earn free credits"/);
  assert.match(top, /returnTo=\{REWARDS_PATH\}/);
  assert.match(top, /REWARDS\.videoTiers\.at\(-1\)\.credits/);
  assert.match(top, /REWARDS\.invite\.inviterCredits/);
  assert.match(top, /SIGNUP_BONUS\.credits/);
  const guest = top.slice(top.indexOf("NOT LOGGED IN"), top.indexOf("{/* ══ LOGGED IN ══ */}"));
  assert.match(guest, /data-testid="topbar-free-credits-guest"/);
  assert.doesNotMatch(guest, /giftRef/, "the guest header no longer opens the old gift menu");
});
