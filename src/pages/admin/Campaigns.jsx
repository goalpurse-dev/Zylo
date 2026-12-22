// /admin/campaigns — every email campaign and flow on one page: sent, clicked, paid, money. The owner's page: the server
// (campaigns-dashboard) decides who may see it; anyone else gets "not allowed" and no data. Made to read on a phone.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { campaignsCsv, pct } from "../../../supabase/functions/_shared/campaignStats.js";

const PERIODS = [{ key: "7", label: "7 days", days: 7 }, { key: "30", label: "30 days", days: 30 }, { key: "all", label: "All", days: null }];
const PAGES = [["Checkout emails", "/admin/checkout-reminders"], ["Funnel", "/admin/funnel"], ["Ops", "/admin/ops"], ["Affiliates", "/admin/affiliates"], ["Rewards", "/admin/rewards"], ["Content Machine", "/admin/content-machine"], ["Feedback", "/admin/feedback"]];
const GHOST = "inline-flex min-h-[36px] items-center rounded-lg border border-white/15 px-3 text-[12.5px] font-bold text-white/80 hover:bg-white/10";

const num = (n) => Number(n).toLocaleString("en-GB");
const cash = (amount, currency = "eur") => { try { return new Intl.NumberFormat("en-GB", { style: "currency", currency: currency.toUpperCase() }).format(amount); } catch { return `${amount} ${currency.toUpperCase()}`; } };
const day = (iso, year = false) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }) : "");
const paidIn = (m) => m.byCurrency.map((c) => cash(c.amount, c.currency)).join(" + ");
const TONE = { On: "bg-lime-300/15 text-lime-200", "Sending now": "bg-lime-300/15 text-lime-200", Scheduled: "bg-sky-300/15 text-sky-200", "Waiting for your go": "bg-amber-300/15 text-amber-200", "Stopped early": "bg-amber-300/15 text-amber-200" };

function dateOf(r, allTime) {
  if (!r.date) return "Nothing sent yet";
  if (r.group === "automatic") return allTime ? `Since ${day(r.date)}` : `Last sent ${day(r.lastSent)}`;
  return day(r.date);
}

const Status = ({ s }) => <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-bold ${TONE[s] ?? "bg-white/10 text-white/65"}`}>{s}</span>;

// one number with its share of the emails it could be measured on; null = "not tracked", never 0
function Count({ n, base, dim, bad }) {
  if (n == null) return <span className="whitespace-nowrap text-[12px] text-white/40">not tracked</span>;
  const p = pct(n, base);
  return <span className={`whitespace-nowrap ${dim ? "text-white/45" : bad && n > 0 ? "text-red-200" : "text-white"}`}><b className="font-bold">{num(n)}</b>{p != null && <span className="ml-1 text-[12px] font-medium text-white/50">{p}%</span>}</span>;
}
const Money = ({ r }) => (r.eur == null ? <span className="whitespace-nowrap text-[12px] text-white/40">not tracked</span> : <b className={`whitespace-nowrap font-bold ${r.eur > 0 ? "text-lime-200" : "text-white"}`}>{cash(r.eur)}</b>);

const COLS = [
  ["Sent", (r) => <b className="font-bold">{num(r.sent)}</b>],
  ["Clicked", (r) => <Count n={r.clicked} base={r.base.clicks} />],
  ["Paid", (r) => <Count n={r.paid} base={r.base.clicks} />],
  ["Money", (r) => <Money r={r} />],
  ["Discounts used", (r) => <Count n={r.discounts} />],
  ["Came back", (r) => <Count n={r.cameBack} base={r.base.clicks} />],
  ["Unsubscribed", (r) => (r.sent ? <Count n={r.unsubscribed} base={r.sent} /> : "–")],
  ["Bounced", (r) => (r.sent ? <Count n={r.bounced} base={r.base.events} /> : "–")],
  ["Spam complaints", (r) => (r.sent ? <Count n={r.complained} base={r.base.events} bad /> : "–")],
  ["Opened*", (r) => (r.sent ? <Count n={r.opened} base={r.base.opens} dim /> : "–")],
];
const cellOf = (col, r) => (r.sent ? col[1](r) : col[0] === "Sent" ? "0" : "–");

function Split({ title, rows, note }) {
  if (!rows?.length) return null;
  return (
    <div className="min-w-0">
      <h4 className="text-[12.5px] font-bold text-white/70">{title}</h4>
      <ul className="mt-1.5 grid gap-1">
        {rows.map((x) => (
          <li key={x.label} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[13px]">
            <span className="min-w-0 break-words font-semibold text-white/85">{x.label}</span>
            <span className="tabular-nums text-white/60">
              {[x.sent != null && `${num(x.sent)} sent`, x.clicked != null && `${num(x.clicked)} clicked`, x.paid != null && `${num(x.paid)} paid`, x.eur > 0 && cash(x.eur), x.cameBack > 0 && `${num(x.cameBack)} came back`].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
      {note && <p className="mt-1 text-[11.5px] leading-snug text-white/45">{note}</p>}
    </div>
  );
}

function Details({ r }) {
  const tracked = r.clicked != null;
  return (
    <div className="grid gap-4 text-[13px] text-white/75" data-testid={`details-${r.id}`}>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-[12px] text-white/50">Subject</dt><dd className="break-words font-semibold text-white">{r.subject ?? "Not noted"}</dd></div>
        <div className="min-w-0"><dt className="text-[12px] text-white/50">Who it went to</dt><dd className="break-words font-semibold text-white">{r.audience ?? "Not noted"}</dd></div>
        {r.stopReason && <div className="min-w-0 sm:col-span-2"><dt className="text-[12px] text-white/50">Why it stopped</dt><dd className="break-words">{r.stopReason}</dd></div>}
      </dl>
      {r.sent > 0 && !tracked && <p className="rounded-lg bg-white/[0.05] px-3 py-2 leading-snug">Clicks were not recorded for this email, so who clicked, paid or came back is not known.</p>}
      {tracked && r.base.clicks < r.sent && <p className="text-[12px] leading-snug text-white/50">Clicks are recorded for {num(r.base.clicks)} of the {num(r.sent)} emails; the percentages count only those.</p>}
      {r.payments.length > 0 && (
        <div>
          <h4 className="text-[12.5px] font-bold text-white/70">Payments after a click</h4>
          <ul className="mt-1.5 grid gap-1">
            {r.payments.map((p, i) => (
              <li key={`${p.at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-white/[0.05] px-2.5 py-1.5">
                <span>{day(p.at, true)}{p.discounted ? " · with a discount" : ""}{p.refunded ? " · refunded" : ""}</span>
                <span className="tabular-nums font-semibold text-white">{p.paid ? <>{p.eur != null ? cash(p.eur) : "Not converted"}{p.paid.currency !== "eur" && <span className="font-medium text-white/55"> (paid {cash(p.paid.amount, p.paid.currency)})</span>}</> : "Stripe didn't answer"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Split title="Which button was clicked" rows={r.buttons} />
        <Split title="Versions" rows={r.versions} />
        <Split title="By plan" rows={r.plans} note={r.id.startsWith("checkout_") ? "The plan they were about to buy." : "The plan they have today, not on the day of the email."} />
        <Split title="By country" rows={r.countries} note="Known only for people who opened a checkout since 22 December 2026." />
      </div>
    </div>
  );
}

function Table({ rows, open, setOpen, allTime }) {
  return (
    <div className="hidden overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.04] lg:block">
      <table className="w-full text-left text-[13px] tabular-nums">
        <thead><tr className="border-b border-white/10 text-[12px] text-white/50"><th className="px-3 py-2.5 font-semibold">Campaign</th>{COLS.map(([h]) => <th key={h} className="px-2 py-2.5 text-right font-semibold">{h}</th>)}</tr></thead>
        {rows.map((r) => (
          <tbody key={r.id} className="border-b border-white/[0.07] last:border-0">
            <tr className="cursor-pointer hover:bg-white/[0.04]" onClick={() => setOpen(open === r.id ? null : r.id)}>
              <td className="px-3 py-2.5">
                <button type="button" aria-expanded={open === r.id} className="flex items-center gap-1.5 text-left font-bold text-white"><ChevronDown className={`h-3.5 w-3.5 shrink-0 text-white/50 transition ${open === r.id ? "rotate-180" : ""}`} />{r.name}</button>
                <div className="mt-0.5 flex items-center gap-2 pl-5 text-[12px] text-white/50"><span className="whitespace-nowrap">{dateOf(r, allTime)}</span><Status s={r.status} /></div>
              </td>
              {COLS.map((c) => <td key={c[0]} className="px-2 py-2.5 text-right">{cellOf(c, r)}</td>)}
            </tr>
            {open === r.id && <tr><td colSpan={COLS.length + 1} className="px-8 pb-5 pt-1"><Details r={r} /></td></tr>}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function PhoneList({ rows, open, setOpen, allTime }) {
  return (
    <ul className="grid gap-2.5 lg:hidden">
      {rows.map((r) => (
        <li key={r.id} className="rounded-2xl border border-white/10 bg-white/[0.04]">
          <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className="block w-full p-3.5 text-left">
            <span className="flex items-start justify-between gap-2"><span className="min-w-0 text-[15px] font-bold leading-snug text-white">{r.name}</span><ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-white/50 transition ${open === r.id ? "rotate-180" : ""}`} /></span>
            <span className="mt-1 flex items-center gap-2 text-[12.5px] text-white/50">{dateOf(r, allTime)} <Status s={r.status} /></span>
            {r.sent > 0 && (
              <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[14px] tabular-nums">
                {COLS.map((c) => <span key={c[0]} className="min-w-0"><span className="block text-[12px] text-white/50">{c[0]}</span>{c[1](r)}</span>)}
              </span>
            )}
          </button>
          {open === r.id && <div className="border-t border-white/10 p-3.5"><Details r={r} /></div>}
        </li>
      ))}
    </ul>
  );
}

function MoneyCard({ label, m }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <div className="text-[12.5px] text-white/55">{label}</div>
      <div className="mt-0.5 text-[26px] font-black tabular-nums text-white">{cash(m.eur)}</div>
      <div className="text-[12.5px] leading-snug text-white/50">{m.payments === 0 ? "No payments after an email click" : <>{m.payments} {m.payments === 1 ? "payment" : "payments"}, paid as {paidIn(m)}</>}</div>
      {m.unread > 0 && <div className="text-[12.5px] text-amber-200">{m.unread} not counted: Stripe didn't answer</div>}
      {m.unconverted > 0 && <div className="text-[12.5px] text-amber-200">{m.unconverted} not in the euro sum: Stripe gave no euro amount</div>}
    </div>
  );
}

function download(rows, key) {
  const url = URL.createObjectURL(new Blob([campaignsCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `zyvo-campaigns-${key === "all" ? "all" : `${key}-days`}-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function Campaigns() {
  const [period, setPeriod] = useState("all");
  const [state, setState] = useState({ status: "loading" });
  const [open, setOpen] = useState(null);
  const seen = useRef({}); // periods already read on this visit
  const latest = useRef(period);

  const load = useCallback(async (key, fresh = false) => {
    latest.current = key;
    if (!fresh && seen.current[key]) { setState({ status: "ready", data: seen.current[key] }); return; }
    setState((s) => ({ ...s, status: "loading" }));
    const { data, error } = await supabase.functions.invoke("campaigns-dashboard", { body: { days: PERIODS.find((p) => p.key === key).days } });
    if (latest.current !== key) return; // another period was picked meanwhile
    if (error || !data?.rows) { setState((s) => ({ status: [401, 404].includes(error?.context?.status) ? "denied" : "error", data: s.data })); return; }
    seen.current[key] = data;
    setState({ status: "ready", data });
  }, []);
  useEffect(() => { document.title = "Campaigns | Zyvo"; }, []);
  useEffect(() => { load(period); }, [load, period]);

  if (state.status === "denied") return <div className="grid min-h-[100dvh] place-items-center bg-[#090A0A] text-[15px] text-white/70">Not allowed.</div>;
  const d = state.data;
  const groups = d ? [["Automatic", d.rows.filter((r) => r.group === "automatic")], ["One-time", d.rows.filter((r) => r.group !== "automatic")]] : [];
  return (
    <div className="min-h-[100dvh] bg-[#090A0A] px-4 pb-16 pt-5 text-white" data-testid="admin-campaigns">
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-4">
        <header>
          <h1 className="text-[24px] font-black tracking-tight">Email campaigns</h1>
          <nav className="mt-2 flex flex-wrap gap-2">{PAGES.map(([label, to]) => <Link key={to} to={to} className={GHOST}>{label}</Link>)}</nav>
        </header>

        {state.status === "error" && <p className="text-[14px] text-red-300">Couldn't load the numbers. <button type="button" onClick={() => load(period, true)} className="underline">Try again</button></p>}
        {!d && state.status === "loading" && <p className="text-[14px] text-white/55">Loading…</p>}
        {d && (
          <>
            <section className="grid grid-cols-2 gap-3 md:grid-cols-3" data-testid="campaign-totals">
              <MoneyCard label="Money from emails, last 7 days" m={d.last7} />
              <MoneyCard label="Money from emails, last 30 days" m={d.last30} />
              <div className="col-span-2 rounded-2xl border border-white/10 bg-white/[0.04] p-4 md:col-span-1">
                <div className="text-[12.5px] text-white/55">Best campaign, money per 100 emails</div>
                <div className="mt-0.5 text-[20px] font-black leading-tight text-white">{d.best?.name ?? "None yet"}</div>
                <div className="mt-1 text-[12.5px] leading-snug text-white/50">{d.best ? `${cash(d.best.per100)} per 100 sent (${cash(d.best.eur)} from ${num(d.best.of)} emails). ` : "No campaign in this period has brought in money. "}Compared: the {d.comparable} with recorded clicks.</div>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2" role="group" aria-label="Emails sent in">
                {PERIODS.map((p) => <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)} data-testid={`period-${p.key}`} className={`min-h-[40px] rounded-full border px-3.5 text-[13.5px] font-bold transition ${period === p.key ? "border-lime-300 bg-lime-300 text-[#11150D]" : "border-white/15 text-white/80"}`}>{p.label}</button>)}
              </div>
              <button type="button" disabled={state.status !== "ready"} onClick={() => download(d.rows, period)} data-testid="download-csv" className="min-h-[40px] rounded-xl border border-white/15 px-4 text-[13.5px] font-bold text-white/85 hover:bg-white/10 disabled:opacity-50">Download for Sheets</button>
            </div>

            <div className={`grid grid-cols-[minmax(0,1fr)] gap-5 transition-opacity ${state.status === "loading" ? "opacity-50" : ""}`}>
              {groups.map(([title, rows]) => (
                <section key={title}>
                  <h2 className="mb-2 text-[15px] font-bold">{title}</h2>
                  {rows.length === 0 ? <p className="text-[13px] text-white/45">Nothing sent in this period.</p> : <><Table rows={rows} open={open} setOpen={setOpen} allTime={!d.days} /><PhoneList rows={rows} open={open} setOpen={setOpen} allTime={!d.days} /></>}
                </section>
              ))}
              {d.neverSent.length > 0 && <p className="text-[12.5px] leading-snug text-white/45">Planned but never sent: {d.neverSent.join(", ")}.</p>}
            </div>

            <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-[13px] leading-relaxed text-white/65">
              <h2 className="text-[15px] font-bold text-white">How to read this</h2>
              <ul className="mt-2 grid list-disc gap-1.5 pl-4">
                <li><b className="text-white/85">*Opens are unreliable.</b> Mail apps open emails by themselves. Never judge a campaign by them; the best campaign above doesn't use them.</li>
                <li><b className="text-white/85">Period:</b> emails sent in that time, and everything that happened to them since. The two money cards always go by the day of the payment.</li>
                <li><b className="text-white/85">Clicked:</b> the person reached Zyvo from the email. For most emails it counts once they are signed in. Percentages are shares of the emails sent.</li>
                <li><b className="text-white/85">Paid:</b> paid within 7 days after the click. A payment counts once, for the last email clicked before it. Automatic renewals don't count.</li>
                <li><b className="text-white/85">Money:</b> what Stripe charged after discounts, minus refunds, before Stripe's fee. Euros use Stripe's own exchange rate on the day of the payment.</li>
                <li><b className="text-white/85">Came back:</b> made a video within 7 days after the click, free previews included.</li>
                <li><b className="text-white/85">Unsubscribed:</b> counted for the last email they got before it. People who came back on the list are not counted.</li>
                <li><b className="text-white/85">Not tracked:</b> we didn't record it at the time. It is not zero.</li>
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
