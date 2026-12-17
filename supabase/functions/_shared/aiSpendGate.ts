// The AI spend cap's database side for maestro-api and director-api (rules: aiSpendCap.js). One RPC per Maestro message
// or Director plan / change, before any model call. If today's spend can't be read (the table missing, a hiccup), the
// call goes ahead and the error is logged: the daily per-user limits still apply.
import { alertOnce } from "./adminAlert.ts";
import { readSpend, spendAlerts, spendVerdict } from "./aiSpendCap.js";

export type SpendVerdict = { code: string; message: string; status: number; extra: Record<string, unknown> } | null;

export function spendGate(admin: any) {
  return async (who: { paid?: boolean; owner?: boolean }): Promise<SpendVerdict> => {
    const { data, error } = await admin.rpc("ai_spend_today");
    if (error || !data) { console.error("[ai-spend] today's spend unreadable, going ahead:", error?.message ?? "no settings row"); return null; }
    const s = readSpend(data);
    // the 80% emails: once a day each (the key carries the day)
    for (const a of spendAlerts(s)) await alertOnce(admin, a.key, 86_400, a.subject, a.text).catch(() => false);
    return spendVerdict(s, who);
  };
}
