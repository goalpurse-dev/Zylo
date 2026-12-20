import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";

// (owner 2026-12-20: "fix the creator count in the pre-built pages so it shows the real number") a build asks the database
// once for "Join N+ creators" (public_creator_count: accounts rounded down to the thousand, the same call the page makes),
// so the pre-rendered HTML carries the real number (src/lib/creatorCount.js __CREATOR_COUNT__). The client build and the
// SSR build share one answer for 15 minutes (node_modules/.cache), so the hydrated pages match. No answer: the last
// known number in creatorCount.js.
const COUNT_CACHE = "node_modules/.cache/zyvo-creator-count.json";
async function creatorCountAtBuild(env) {
  try {
    if (existsSync(COUNT_CACHE)) {
      const c = JSON.parse(readFileSync(COUNT_CACHE, "utf8"));
      if (Date.now() - c.at < 15 * 60 * 1000 && c.count > 0) return c.count;
    }
    const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) return null;
    const r = await fetch(`${url}/rest/v1/rpc/public_creator_count`, {
      method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(5000),
    });
    const count = Number(await r.json());
    if (!r.ok || !(count > 0)) return null;
    try { mkdirSync("node_modules/.cache", { recursive: true }); writeFileSync(COUNT_CACHE, JSON.stringify({ count, at: Date.now() })); } catch { /* no cache: each build asks */ }
    return count;
  } catch { return null; }
}

// Vercel's deployment kind ("production", "preview") at build time, for build switches such as
// VITE_CUTAWAY_ENABLED (src/data/cutawayExplainer.js). Unset outside Vercel.
if (process.env.VERCEL_ENV && !process.env.VITE_VERCEL_ENV) process.env.VITE_VERCEL_ENV = process.env.VERCEL_ENV;

export default defineConfig(async ({ command, mode }) => ({
  define: { __CREATOR_COUNT__: JSON.stringify(command === "build" ? await creatorCountAtBuild(loadEnv(mode, process.cwd(), "VITE_")) : null) },
  // LOCAL TEST (npm run dev:local) keeps its own pre-bundle cache, so it never clashes with the normal dev server
  ...(process.env.ZYVO_VITE_CACHE ? { cacheDir: process.env.ZYVO_VITE_CACHE } : {}),
  plugins: [react()],

  css: {
    transformer: "none", // ensure Tailwind v3 uses PostCSS and NOT Lightning CSS
  },

  // Browser code can never be truly secret, but production output should expose
  // no readable source maps and should ship only minified, content-hashed files.
  build: {
    minify: "esbuild",
    sourcemap: false,
  },

  server: {
    proxy: {
      // Cutaway M2 owner testing: the local runner (scripts/cutaway/proto3d/m2/localServer.mjs), localhost only
      "/m2api": { target: "http://127.0.0.1:8787", changeOrigin: true },
    },
    watch: {
      ignored: [
        "**/dist/**",
        "**/dist-ssr/**",
        "**/src/assets/**",
        "**/.tmp.driveupload/**",
        "**/.tmp.drivedownload/**",
        "**/.tmp.**",
        // (2026-12-06) big output folders (research 16 GB, reference 8 GB, artifacts 1.8 GB): never watched,
        // otherwise the first localhost load takes minutes
        "**/artifacts/**",
        "**/research/**",
        "**/reference/**",
        "**/art-backup/**",
        "**/art-review/**",
        "**/content/**",
        "**/render-worker/**",
        "**/scripts/**",
        "**/assets/nightmare-wheel/**", // (round 8) rebuilt by the Nightmare Wheel scripts: a crash while Vite scanned it
        "**/supabase/.temp/**",
      ],
    },
  },

  optimizeDeps: {
    // (2026-12-06) only the app's own entry is scanned for dependencies (not every .html under artifacts/research)
    entries: ["index.html"],
    // @ffmpeg/ffmpeg spins up a Web Worker internally — Vite's dev-time
    // dependency pre-bundling rewrites that worker import in a way that
    // 404s at runtime, which leaves ffmpeg.load() hanging forever waiting
    // on a worker that never came up. Excluding both from pre-bundling
    // lets the package's own worker URL resolution work unmodified.
    exclude: ["react-icons", "@ffmpeg/ffmpeg", "@ffmpeg/util"],
  },
}));
