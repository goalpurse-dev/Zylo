// The pricing-page emails on /admin/checkout-reminders: their own switch, dry run, proof copies and short numbers. The
// server (pricing-emails) decides who may see it: the owner only. Money and payments: /admin/campaigns.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabaseClient";

const call = (body) => supabase.functions.invoke("pricing-emails", { body }).then(({ data, error }) => {
  if (error) throw new Error(error.context?.status === 404 ? "not live yet (the pricing-emails function isn't deployed)" : error.message || "request failed");
  if (data?.error) throw new Error(data.error);
  return data;
});
const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const BTN = "inline-flex min-h-[40px] items-center justify-center rounded-xl px-4 text-[13.5px] font-bold transition disabled:opacity-50";
const NAMES = { "24h_a": "24 h, looked at the prices", "24h_b": "24 h, ran out of credits", "4d_a": "4 days, 10% (prices)", "4d_b": "4 days, 10% (credits)" };
const WORDS = {
  checkout: "opened checkout", paid: "paid", unsubscribed: "emails turned off", winback: "in the 25 Dec win-back", account_deleted: "account deleted", owner: "your own account", gate: "address blocked", switched_off: "switched off meanwhile", done: "got everything",
  had_discount: "had a discount email in the last 30 days", too_late: "a limit or offer was in the way for 48 h", unengaged: "opened none of our emails", already_sent: "already sent",
};
const listOf = (items) => items.map((x) => `${WORDS[x.reason] ?? x.reason}: ${x.n}`).join(" · ");

export default function PricingEmailsCard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null);
  const load = useCallback(() => call({ action: "stats" }).then((d) => { setData(d); setError(null); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const run = async (key, body, after) => {
    setBusy(key); setNote(null);
    try { setNote(after(await call(body))); await load(); } catch (e) { setNote(`Failed: ${e.message}`); } finally { setBusy(null); }
  };
  const s = data?.settings;

  return (
    <section className="rounded-2xl border border-lime-300/25 bg-white/[0.04] p-4" data-testid="pricing-emails-card">
      <h2 className="text-[15px] font-bold text-white">Pricing-page emails{s ? `: ${s.on ? "switched ON" : "switched OFF"}` : ""}</h2>
      {error && <p className="mt-1 text-[13px] text-white/60">{`Couldn't load: ${error}`}</p>}
      {!data && !error && <p className="mt-1 text-[13px] text-white/50">Loading…</p>}
      {data && (
        <>
          <p className="mt-0.5 text-[12px] leading-snug text-white/50">
            For people who looked at the prices or ran out of credits and didn&apos;t open checkout. {s.startsAt ? `Counts only what happened after ${when(s.startsAt)}.` : "Never switched on."} Every time it goes on, the clock starts again. At most {s.perTick} emails every 10 minutes and {s.dailyCap} a day.
            {data.siteOffer ? " A site offer is running now: the 10% email waits until it is over." : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy != null} onClick={() => run("switch", { action: "switch", on: !s.on }, (r) => (r.on ? "Switched on." : "Switched off."))}
              className={`${BTN} ${s.on ? "border border-white/20 text-white/80" : "bg-lime-300 text-[#11150D]"}`} data-testid="pricing-emails-switch">{busy === "switch" ? "…" : s.on ? "Switch off" : "Switch on"}</button>
            <button type="button" disabled={busy != null} onClick={() => run("dry", { action: "dry" }, (r) => `Dry run (nothing sent): ${r.new.a} new from the pricing page, ${r.new.b} new from running out of credits, ${r.due.length} email(s) due now, ${r.waiting} waiting.${s.on ? "" : " (As if it had been switched on 3 days ago.)"}`)}
              className={`${BTN} border border-white/20 text-white/80`}>{busy === "dry" ? "…" : "Dry run"}</button>
            <button type="button" disabled={busy != null} onClick={() => run("test", { action: "test" }, (r) => `Test copies to ${r.to}: ${r.sent.map((x) => `${x.step} ${x.ok ? "sent" : x.error ?? "failed"}`).join(", ")}.`)}
              className={`${BTN} border border-white/20 text-white/80`}>{busy === "test" ? "…" : "Send me every version (10 test emails)"}</button>
          </div>
          {note && <p className="mt-3 text-[13px] text-lime-200" role="status">{note}</p>}
          <table className="mt-4 w-full text-left text-[13px] tabular-nums">
            <thead className="text-white/50"><tr>{["Email", "Sent", "Opened", "Clicked"].map((h, i) => <th key={h} className={`py-1 font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>
              {data.emails.map((r) => (
                <tr key={r.version} className="border-t border-white/10">
                  <td className="py-1.5 pr-2 text-white/80">{NAMES[r.version]}</td>
                  <td className="py-1.5 text-right font-bold">{r.sent}</td>
                  <td className="py-1.5 text-right">{r.opened}</td>
                  <td className="py-1.5 text-right">{r.clicked}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[12.5px] leading-relaxed text-white/60">
            People: {data.people.a} from the pricing page, {data.people.b} from running out of credits, {data.people.running} still running.
            {data.stops.length ? ` Ended: ${listOf(data.stops)}.` : ""}{data.skips.length ? ` Emails skipped: ${listOf(data.skips)}.` : ""} Payments: <Link to="/admin/campaigns" className="text-lime-300 underline">Campaigns</Link>.
          </p>
        </>
      )}
    </section>
  );
}
