// (owner 2026-12-11, PRIVACY) what this browser keeps belongs to ONE account. The site remembers whose it is
// (zyvo:storage-owner); when a different account signs in, or the account signs out, everything the site kept for the
// last account is wiped from localStorage AND sessionStorage (drafts, "Your videos", recent lists, caches), and every
// in-memory list that registered with onAccountSwitch() is emptied. AuthProvider also remounts the whole page then, so
// no component keeps the last account's state either.
// Kept: the sign-in itself (sb-*), where to go after login, the referral / invite / first-visit tags and the browser id
// (not account data). A guest who signs in keeps what they typed as a guest (it is theirs).

const OWNER_KEY = "zyvo:storage-owner";
const KEEP_EXACT = new Set([
  OWNER_KEY,
  "zyvo:browser-id",
  "zyvo:first-touch",
  "zyvo:ref",
  "zyvo:signup-code",
  "zyvo:invite",
  "zyvo_after_login",
  "zyvo:post-auth-return",
  "zyvo_global_flags_v1",
]);
const KEEP_PREFIX = ["sb-", "_"];
const keep = (k) => KEEP_EXACT.has(k) || KEEP_PREFIX.some((p) => k.startsWith(p));

const resets = new Set();
/** an in-memory cache registers how to empty itself when the account changes; returns the unregister function */
export function onAccountSwitch(fn) { resets.add(fn); return () => resets.delete(fn); }

function wipe(store) {
  try {
    const gone = [];
    for (let i = 0; i < store.length; i += 1) { const k = store.key(i); if (k != null && !keep(k)) gone.push(k); }
    gone.forEach((k) => store.removeItem(k));
  } catch { /* storage blocked: nothing was kept either */ }
}

/** wipe everything the site kept for the last account (both storages + registered in-memory caches) */
export function clearAccountBrowserData() {
  if (typeof window === "undefined") return;
  wipe(window.localStorage);
  wipe(window.sessionStorage);
  resets.forEach((f) => { try { f(); } catch { /* one cache failing must not stop the rest */ } });
}

/**
 * Called on every sign-in state the page learns (first load, sign in, sign out, switch). userId null = signed out.
 * Returns true when the browser held another account's data (or an unknown owner: browsers from before this fix) and it
 * was wiped. A guest becoming an account is not a switch.
 */
export function claimBrowserFor(userId) {
  if (typeof window === "undefined") return false;
  const now = userId ?? "";
  let prev;
  try { prev = window.localStorage.getItem(OWNER_KEY); } catch { return false; }
  const switched = prev === null || (prev !== "" && prev !== now);
  if (switched) clearAccountBrowserData();
  try { window.localStorage.setItem(OWNER_KEY, now); } catch { /* blocked */ }
  return switched;
}
