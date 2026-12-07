// Where to go after signing in (owner 2026-12-07: the Nightmare Wheel page is open to signed-out visitors and asks
// them to sign in when they press make; after the sign-in they land back on that page, not on Home).
// Remembered for 30 minutes in this browser; only paths on this site ("/..." but not "//...").
const KEY = "zyvo_after_login";
const TTL_MS = 30 * 60 * 1000;

export function rememberAfterLogin(path) {
  try { if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* no storage */ }
}

/** the remembered path (once: it is forgotten when read), or the fallback */
export function takeAfterLogin(fallback = "/") {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    localStorage.removeItem(KEY);
    if (v && typeof v.path === "string" && v.path.startsWith("/") && !v.path.startsWith("//") && Date.now() - Number(v.at) < TTL_MS) return v.path;
  } catch { /* no storage */ }
  return fallback;
}
