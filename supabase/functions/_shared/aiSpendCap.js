// THE AI SPEND CAP for Maestro and the Director together (owner 2026-12-17). The numbers live in the database
// (ai_spend_settings: free_daily_usd, total_daily_usd, alert_pct; migration 20261217200000), so the owner changes them
// without a code change. Today's spend comes from the existing cost logging (maestro_usage / director_usage cost_usd)
// through ai_spend_today(). Plain JS: the edge functions and the Node tests use the same rules.
//   free accounts, all together, over free_daily_usd  -> "Maestro is taking a break, back tomorrow" + the upgrade button
//   everyone, over total_daily_usd                    -> a clear outage message (hard stop, the owner too)
//   either at alert_pct                               -> one email to the owner that day

export const SPEND_COPY = Object.freeze({
  free: "Maestro is taking a break, back tomorrow. Upgrade to keep going today.",
  total: "Maestro and the Director are paused for the rest of today because of very high demand. They're back tomorrow, sorry about that.",
});

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** the row ai_spend_today() returns, made safe: { day, freeUsd, totalUsd, freeCap, totalCap, alertPct } */
export function readSpend(raw) {
  const r = raw ?? {};
  return { day: String(r.day ?? ""), freeUsd: num(r.free_usd), totalUsd: num(r.total_usd), freeCap: num(r.free_cap), totalCap: num(r.total_cap), alertPct: num(r.alert_pct) || 80 };
}

/** null = go ahead. Otherwise { code, message, status, extra } to refuse with, before any model call. */
export function spendVerdict(s, { paid = false, owner = false } = {}) {
  if (!s) return null;
  if (s.totalUsd >= s.totalCap) return { code: "SPEND_PAUSED", message: SPEND_COPY.total, status: 503, extra: { reason: "total_cap" } };
  if (!paid && !owner && s.freeUsd >= s.freeCap) return { code: "DAILY_LIMIT", message: SPEND_COPY.free, status: 429, extra: { reason: "free_cap", upgrade_url: "/pricing" } };
  return null;
}

/** the 80% alerts due now: [{ key, subject, text }] (the caller sends each once a day) */
export function spendAlerts(s) {
  if (!s) return [];
  const out = [];
  const share = (used, cap) => (cap > 0 ? used / cap : 1);
  const line = (used, cap) => `$${used.toFixed(2)} of $${cap.toFixed(2)} (${Math.round(share(used, cap) * 100)}%)`;
  const change = "Change the caps without a code change: update ai_spend_settings set free_daily_usd = 5, total_daily_usd = 20 where id = 1;";
  if (share(s.freeUsd, s.freeCap) * 100 >= s.alertPct) out.push({ key: `ai-spend-free-${s.day}`, subject: `Maestro + Director: free accounts at ${line(s.freeUsd, s.freeCap)} today`, text: `Free accounts together have used ${line(s.freeUsd, s.freeCap)} of today's Maestro + Director cap. At 100% they see "Maestro is taking a break, back tomorrow" with the upgrade button; paying accounts keep working.\n\n${change}` });
  if (share(s.totalUsd, s.totalCap) * 100 >= s.alertPct) out.push({ key: `ai-spend-total-${s.day}`, subject: `Maestro + Director: ${line(s.totalUsd, s.totalCap)} of today's hard stop`, text: `Everyone together has used ${line(s.totalUsd, s.totalCap)} of today's Maestro + Director hard stop. At 100% everyone sees the outage message until midnight (Finnish time).\n\n${change}` });
  return out;
}
