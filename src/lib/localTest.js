// LOCAL TEST mode (owner 2026-11-29): `npm run dev:local` (scripts/dev/localTest.mjs) runs the site in Vite mode
// "localtest" with VITE_LOCAL_TEST=1 set by the launcher. Only then, and only on localhost, in a dev build:
//   - Maestro and the Director talk to their servers on this laptop (127.0.0.1:8801 / 8802, run from this folder)
//   - In This Town orders go ONLY to the engine chat's local test API (127.0.0.1:8787, body.localTest = true): never the
//     live engine, even when the local one is down (the call fails with a plain sentence)
//   - every page shows a LOCAL TEST badge
// A production build has import.meta.env.DEV = false, so all of this is off there.
const host = typeof window !== "undefined" ? window.location.hostname : "";
export const LOCAL_TEST = Boolean(import.meta.env?.DEV) && import.meta.env?.VITE_LOCAL_TEST === "1" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);
export const LOCAL_URLS = Object.freeze({
  maestro: import.meta.env?.VITE_LOCAL_MAESTRO_API || "http://127.0.0.1:8801",
  director: import.meta.env?.VITE_LOCAL_DIRECTOR_API || "http://127.0.0.1:8802",
  // (owner 2026-12-07) Clipping Studio's local test API (scripts/clipping/localServer.mjs): renders on the laptop
  clipping: import.meta.env?.VITE_LOCAL_CLIPPING_API || "http://127.0.0.1:8803",
  worlds: import.meta.env?.VITE_LOCAL_WORLDS_API || "http://127.0.0.1:8787/functions/v1/blocky-worlds-api",
});
export const LOCAL_ENGINE_DOWN = "The local test engine isn't running (the engine chat's local API on 127.0.0.1:8787). Nothing was sent to the live engine.";
