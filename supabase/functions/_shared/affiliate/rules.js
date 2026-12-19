// Pure helpers for the affiliate program (no database, no network): codes, money, the funnel, the
// activity feed. Used by affiliate-api, stripe-webhook and the pages; tests/affiliate.test.mjs covers them.
import { AFFILIATE } from "./config.js";

/** A candidate code from any text: A-Z and 0-9 only, upper case, cut to the maximum length. */
export function cleanCode(raw, cfg = AFFILIATE) {
  return String(raw ?? "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toUpperCase().replace(/[^A-Z0-9]/g, "")
    .slice(0, cfg.codeMaxLength);
}

const RESERVED_PARTS = ["zyvo", "admin", "support", "official", "refund", "stripe"];

/** Why a code can't be used ("too_short", "too_long", "invalid", "reserved"), or null when it can. */
export function codeProblem(code, cfg = AFFILIATE) {
  const c = String(code ?? "");
  if (!/^[A-Z0-9]*$/i.test(c)) return "invalid";
  if (c.length < cfg.codeMinLength) return "too_short";
  if (c.length > cfg.codeMaxLength) return "too_long";
  const lower = c.toLowerCase();
  if (cfg.reservedCodes.includes(lower)) return "reserved";
  // these may not appear anywhere in a code (ZYVOFREE, ADMIN2, OFFICIALSUPPORT…)
  if (RESERVED_PARTS.some((w) => lower.includes(w))) return "reserved";
  return null;
}

/* ---------- brand look-alikes (owner, 2026-12-19, after ZYLOAII took 130 sign-ups meant for ZYLOAI) ----------
 * Nobody may REGISTER a code that contains or closely resembles the brand: ZYVO, ZYLO, ZYVOAI, ZYLOAI, TRYZYVO,
 * or one of them with a letter added, doubled, swapped or changed. Only for new codes (join, the suggestion, a code
 * change, the admin's edit): claims and lookups keep codeProblem, so the owner's own ZYLOAI keeps working. */
const BRAND_TERMS = ["ZYVO", "ZYLO", "ZYVOAI", "ZYLOAI", "TRYZYVO"];
const LOOKALIKE_DIGITS = { 0: "O", 1: "I", 3: "E", 4: "A", 5: "S", 7: "T", 8: "B" };

/** Edit distance with adjacent swaps (optimal string alignment): 1 = one letter added, removed, changed or swapped. */
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** true when the code is the brand or a look-alike of it (ZYLOAII, ZYLAOI, ZYV0, XZYLOAI, ZIVO, TRYZYVO2…). */
export function brandLookalike(code) {
  const raw = String(code ?? "").toUpperCase().replace(/[0-9]/g, (d) => LOOKALIKE_DIGITS[d] ?? d).replace(/[^A-Z0-9]/g, "");
  for (const s of new Set([raw, raw.replace(/(.)\1+/g, "$1")])) { // as typed, and with doubled letters made single
    if (!s) continue;
    for (const term of BRAND_TERMS) {
      if (s.includes(term)) return true;
      if (editDistance(s, term) <= 1) return true; // the whole code is one edit away
      // a part of the code one edit away: ZYVOAI / ZYLOAI / TRYZYVO anywhere; ZYVO / ZYLO with a swap or an added letter
      // (not a changed letter inside a longer code: LAZYBOY must stay allowed)
      for (let len = term.length - 1; len <= term.length + 1; len++) {
        for (let i = 0; i + len <= s.length; i++) {
          const part = s.slice(i, i + len);
          if (term.length >= 6 ? editDistance(part, term) <= 1 : len !== term.length - 1 && editDistance(part, term) <= 1 && (len > term.length || [...part].sort().join("") === [...term].sort().join(""))) return true;
        }
      }
    }
  }
  return false;
}

/** codeProblem, plus "brand" for a look-alike of the brand: for a NEW code only (see brandLookalike). */
export function newCodeProblem(code, cfg = AFFILIATE) {
  return codeProblem(code, cfg) ?? (brandLookalike(code) ? "brand" : null);
}

/** "1 free credit" / "5 free credits": the creator-code bonus in words. */
export const freeCreditsText = (n) => `${n} free credit${Number(n) === 1 ? "" : "s"}`;

export const CODE_PROBLEM_TEXT = {
  brand: "Codes can't contain or look like the Zyvo name. Try another.",
  too_short: `At least ${AFFILIATE.codeMinLength} letters or numbers.`,
  too_long: `At most ${AFFILIATE.codeMaxLength} letters or numbers.`,
  invalid: "Only letters A–Z and numbers 0–9.",
  reserved: "That word is reserved. Try another.",
  taken: "Someone already has that code.",
  edit_used: "You've already changed your code once.",
};

/* ---------- the affiliate's channels ("Where do you post?") ---------- */
export const HANDLE_PLATFORMS = ["tiktok", "youtube", "instagram", "other"];
export const PLATFORM_LABEL = { tiktok: "TikTok", youtube: "YouTube", instagram: "Instagram", other: "Other" };
const PROFILE_HOSTS = { tiktok: /(?:^|\.)tiktok\.com$/i, youtube: /(?:^|\.)youtube\.com$/i, instagram: /(?:^|\.)instagram\.com$/i };
const MAX_HANDLES = 6;

/**
 * One channel, cleaned: { platform, handle } or null. TikTok / YouTube / Instagram take "@name", "name" or the
 * profile link and keep just the name (letters, numbers, . _ -, 2-40). "Other" keeps a link (https) or a short name.
 */
export function normalizeHandle(platform, raw) {
  if (!HANDLE_PLATFORMS.includes(platform)) return null;
  let v = String(raw ?? "").trim();
  if (!v) return null;
  if (platform === "other") {
    if (/^https?:\/\//i.test(v)) {
      try { const u = new URL(v); return u.protocol === "https:" || u.protocol === "http:" ? { platform, handle: u.href.slice(0, 200) } : null; } catch { return null; }
    }
    v = v.replace(/^@/, "").slice(0, 60);
    return /^[\p{L}\p{N} ._@-]{2,60}$/u.test(v) ? { platform, handle: v } : null;
  }
  if (/^(https?:\/\/)?(www\.|m\.)?[a-z]+\.com\//i.test(v)) {
    try {
      const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
      if (!PROFILE_HOSTS[platform].test(u.hostname)) return null;
      v = u.pathname.split("/").filter(Boolean).find((p) => p.startsWith("@")) ?? u.pathname.split("/").filter(Boolean)[0] ?? "";
    } catch { return null; }
  }
  v = v.replace(/^@/, "");
  return /^[A-Za-z0-9._-]{2,40}$/.test(v) ? { platform, handle: v } : null;
}

/** All valid channels from a list of { platform, handle }, no duplicates, at most 6. */
export function normalizeHandles(list) {
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const h = normalizeHandle(item?.platform, item?.handle);
    if (h && !out.some((o) => o.platform === h.platform && o.handle.toLowerCase() === h.handle.toLowerCase())) out.push(h);
    if (out.length >= MAX_HANDLES) break;
  }
  return out;
}

/** The public profile a channel points at, or null ("Other" without a link). */
export function profileUrl({ platform, handle }) {
  if (platform === "tiktok") return `https://www.tiktok.com/@${handle}`;
  if (platform === "youtube") return `https://www.youtube.com/@${handle}`;
  if (platform === "instagram") return `https://www.instagram.com/${handle}`;
  return /^https?:\/\//i.test(handle) ? handle : null;
}

/** The handle a code is made from: the name part (a link's last part for "Other"). */
function handleBase(h, cfg) {
  if (!h) return "";
  const name = h.platform === "other" && /^https?:\/\//i.test(h.handle)
    ? (() => { try { const u = new URL(h.handle); return u.pathname.split("/").filter(Boolean).pop() ?? u.hostname.split(".")[0]; } catch { return ""; } })()
    : h.handle;
  return cleanCode(name, cfg);
}

/**
 * Code candidates for a new affiliate, best first: their first channel's handle, their name, their email's
 * name, then those with numbers, then a random one. The server takes the first that is valid and free.
 */
export function codeCandidates({ fullName, email, userId, handles }, cfg = AFFILIATE) {
  const out = [];
  // never a brand look-alike (a channel called "zyloaii" gets one of the numbered or CREATOR codes below instead)
  const add = (c) => { if (c && !newCodeProblem(c, cfg) && !out.includes(c)) out.push(c); };
  const fromHandle = handleBase(normalizeHandles(handles)[0], cfg);
  const fromName = cleanCode(fullName, cfg);
  const fromEmail = cleanCode(String(email ?? "").split("@")[0], cfg);
  const first = cleanCode(String(fullName ?? "").trim().split(/\s+/)[0], cfg);
  for (const base of [fromHandle, fromName, first, fromEmail]) add(base);
  const seed = String(userId ?? "").replace(/[^0-9a-f]/gi, "");
  for (const base of [fromHandle || first || fromName || fromEmail].filter(Boolean)) {
    for (let i = 0; i < 6; i++) {
      const n = seed ? parseInt(seed.slice(i * 2, i * 2 + 4) || "0", 16) % 1000 : Math.floor(Math.random() * 1000);
      add(`${base.slice(0, cfg.codeMaxLength - 3)}${n}`);
    }
  }
  const tail = (seed || Math.random().toString(16).slice(2)).toUpperCase().slice(0, 6);
  add(`CREATOR${tail.slice(0, 4)}`);
  add(`C${tail}`);
  return out;
}

/** The public name shown when someone types this affiliate's code: a first name, never an email. */
export function publicName({ fullName }, code) {
  const first = String(fullName ?? "").trim().split(/\s+/)[0] ?? "";
  const clean = first.replace(/[^\p{L}\p{N}'-]/gu, "").slice(0, 24);
  return clean.length >= 2 ? clean : code;
}

/**
 * The commission for one payment. amountCents: what the referred user paid, before tax, in cents.
 * Cash: rate × amount, in cents. Credits: rate × amount ÷ the credit's value, whole credits (rounded
 * down), with its euro value in cents.
 */
export function commissionFor({ amountCents, type, cashRate, creditRate }, cfg = AFFILIATE) {
  const amount = Math.max(0, Math.round(Number(amountCents) || 0));
  if (type === "credits") {
    const valueCents = Math.round(amount * Number(creditRate ?? cfg.creditRate));
    const credits = Math.floor(valueCents / Math.round(cfg.creditValueEur * 100));
    return { type: "credits", amountCents: credits * Math.round(cfg.creditValueEur * 100), credits };
  }
  return { type: "cash", amountCents: Math.round(amount * Number(cashRate ?? cfg.cashRate)), credits: 0 };
}

/** When a commission made at `at` becomes available. */
export function availableAt(at, cfg = AFFILIATE) {
  return new Date(new Date(at).getTime() + cfg.holdDays * 86400_000).toISOString();
}

export const eur = (cents, { sign = false, decimals } = {}) => {
  const v = (Number(cents) || 0) / 100;
  const d = decimals ?? (Number.isInteger(v) ? 0 : 2);
  const s = `€${Math.abs(v).toFixed(d)}`;
  return sign ? `${v < 0 ? "−" : "+"}${s}` : v < 0 ? `−${s}` : s;
};

/** Conversion share as a whole percent string, or "–" without a base. */
export function pct(part, whole) {
  if (!whole) return "–";
  const p = (part / whole) * 100;
  return `${p >= 10 || p === 0 ? Math.round(p) : p.toFixed(1)}%`;
}

/** "2h ago", "yesterday", "3 days ago", "12 Nov" — the feed's times. */
export function ago(iso, now = Date.now()) {
  const t = new Date(iso).getTime();
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const days = Math.floor(s / 86400);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export const PLAN_LABEL = { starter: "Starter", pro: "Pro", generative: "Generative", topup: "Credit pack" };

/**
 * One activity line, with no personal data in it: what happened, never who.
 * item: { kind: "signup" | "buyer" | "unlocked" | "reversed" | "paid", at, plan?, cents?, credits?, type?, status? }
 */
export function activityText(item) {
  const money = item.type === "credits" ? `+${Number(item.credits || 0).toLocaleString("en")} credits` : eur(item.cents, { sign: true });
  if (item.kind === "signup") return "New sign-up";
  if (item.kind === "buyer") return `New buyer · ${PLAN_LABEL[item.plan] ?? "Purchase"} · ${money} ${item.status === "reversed" ? "reversed" : item.status === "pending" ? "pending" : item.status === "paid" && item.type === "credits" ? "added" : item.status ?? ""}`.trim();
  if (item.kind === "payout") return item.type === "credits" ? `${Number(item.credits || 0).toLocaleString("en")} credits added to your account` : `Payout sent · ${eur(item.cents)}`;
  return "Update";
}

/** The 30-day chart: one bucket per day (UTC dates), oldest first. */
export function dailySeries(events, days = 30, now = Date.now()) {
  const out = [];
  const end = new Date(now); end.setUTCHours(0, 0, 0, 0);
  const index = new Map();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86400_000).toISOString().slice(0, 10);
    index.set(d, out.length);
    out.push({ day: d, signups: 0, buyers: 0 });
  }
  for (const e of events) {
    const k = String(e.at ?? "").slice(0, 10);
    if (!index.has(k)) continue;
    out[index.get(k)][e.kind === "buyer" ? "buyers" : "signups"]++;
  }
  return out;
}

/** Hash an IP (and a server-only salt) with SHA-256; the raw IP is never stored. */
export async function hashIp(ip, salt) {
  if (!ip) return null;
  const data = new TextEncoder().encode(`${salt}|${String(ip).trim().toLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

/** The visitor's IP from the platform's headers (first hop of x-forwarded-for). */
export function clientIp(headers) {
  const get = (k) => headers?.get?.(k) ?? null;
  return (get("cf-connecting-ip") || get("x-real-ip") || String(get("x-forwarded-for") ?? "").split(",")[0] || "").trim() || null;
}
