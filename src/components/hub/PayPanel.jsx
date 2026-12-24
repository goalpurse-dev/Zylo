// "Preview and pay" (owner's design, 2026-12-24): Starter or Pro, what is paid today, one pay button. The amounts come
// from hub-api, which follows checkout's own rules; checkout itself applies any discount. No countdown.
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatMoney } from "../../lib/planPrices";
import { startCheckout } from "../../lib/payments";
import { hubCall, hubDemo, hubPath, hubTrack, readDraft, useWide, writeDraft } from "../../lib/creatorHub";
import { visitorCountry } from "../../lib/siteEvents";
import usePaymentAction from "../../hooks/usePaymentAction";
import { hubTemplate } from "../../../supabase/functions/_shared/hub/settings.js";
import { paysInEuro } from "../../../supabase/functions/_shared/hub/payAmount.js";
import { Bar, Button, LinkButton, MUTED, TextButton } from "./parts";

const NAMES = { starter: "Starter", pro: "Pro" };
const WHAT = { "scary-stories": ["episode", "episodes"], "nightmare-wheel": ["video", "videos"], "in-this-town": ["video", "videos"], "clipping-reddit": ["story", "stories"] };
const WHY = { xmas: "20% off your first month", checkout15: "15% off your first payment", pricing10: "10% off your first payment" };

/** everyone who can't pay for the video with what they have: choose a plan */
export default function PayPanel({ template, price, hasPreview, reload }) {
  const t = hubTemplate(template), navigate = useNavigate(), pay = usePaymentAction(), wide = useWide();
  const [plan, setPlan] = useState(() => readDraft().plan);
  const [offer, setOffer] = useState(null);     // null = loading, false = could not be read
  const [country, setCountry] = useState(undefined); // undefined = asking, null = unknown
  const seen = useRef(false);
  useEffect(() => {
    let live = true;
    hubCall("offer", { template }).then((o) => live && setOffer(o), () => live && setOffer(false));
    if (hubDemo()) setCountry("FI"); else visitorCountry().then((c) => live && setCountry(c ?? null));
    if (!seen.current) { seen.current = true; hubTrack("hub_pay_seen", { template, preview: hasPreview }); }
    return () => { live = false; };
  }, [template, hasPreview]);

  const p = offer?.plans?.[plan], euro = country ? paysInEuro(country) : false;
  const money = (c, cents = false) => formatMoney(c / 100, offer.currency, { cents });
  const sure = p?.pay && euro; // exactly this amount, in this buyer's own currency
  const known = Boolean(offer?.plans) && country !== undefined;
  const pick = (id) => { setPlan(id); writeDraft({ plan: id }); };
  const go = () => pay.run("pay", async () => {
    hubTrack("hub_plan_chosen", { template, plan });
    await hubCall("want", { template, plan }); // kept on the server first: the video is finished also when this browser closes
    const to = (step, extra) => `${window.location.origin}${hubPath(step, template)}${extra}`;
    if (import.meta.env.DEV && hubDemo()) { await hubCall("demo_paid", { plan }); navigate(`${hubPath("video", template)}&paid=1`); return true; }
    return startCheckout({ type: "subscription", planId: plan, billing: "monthly", successUrl: to("video", "&paid=1"), cancelUrl: to("preview", "") });
  });
  const notNow = () => { hubTrack("hub_not_now", { template }); hubCall("not_now").then(reload, () => {}); navigate("/workspace/creations"); };
  const verb = hasPreview ? "finish" : "make";
  const button = (
    <Button full busy={pay.busy === "pay"} disabled={!known && offer !== false} onClick={go} className="min-h-[50px] text-[16px]" data-testid="hub-pay-button">
      {sure ? `Pay ${money(p.pay.today)} and ${verb} my video` : `Pay and ${verb} my video`}
    </Button>
  );

  return (
    <div data-testid="hub-pay">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] lg:text-[30px] lg:[@media(max-height:680px)]:text-[25px]">{hasPreview ? "Unlock the full video" : t.preview ? "Make your full video" : `Unlock ${t.name}`}</h1>
      <p className={`mt-2 text-[16px] lg:mt-1.5 lg:text-[15px] lg:[@media(max-height:680px)]:mt-1 lg:[@media(max-height:680px)]:text-[14px] ${MUTED}`}>{hasPreview ? "The first 5 seconds are done. Choose a plan and we finish the rest of your video." : t.preview ? "Choose a plan and we make your video with the settings you picked." : "This template is part of every paid plan. Choose one and we make your video."}</p>
      <div role="radiogroup" aria-label="Plan" className="mt-6 grid gap-2.5 lg:mt-4 lg:gap-2 lg:[@media(max-height:680px)]:mt-3">
        {["starter", "pro"].map((id) => {
          const x = offer?.plans?.[id], on = plan === id, n = x && price ? Math.floor(x.credits / price) : null;
          return (
            <label key={id} data-testid={`hub-plan-${id}`} className={`relative flex min-h-[76px] cursor-pointer items-center gap-3.5 rounded-[14px] border px-4 py-3.5 lg:min-h-0 lg:py-2.5 lg:[@media(max-height:680px)]:py-1.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#bff264] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[#0c0c0d] motion-reduce:transition-none ${on ? "border-[#ededf0] bg-[#141416]" : "border-[#29292e] hover:bg-[#141416]"}`}>
              <input type="radio" name="hub-plan" value={id} checked={on} onChange={() => pick(id)} className="absolute inset-0 cursor-pointer opacity-0" />
              <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${on ? "bg-[#bff264]" : "border border-[#a3a3ad]"}`}>{on && <span className="h-2 w-2 rounded-full bg-[#111408]" />}</span>
              <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{NAMES[id]}</span>
                <span className={`block text-[14.5px] ${MUTED}`}>{x ? `${x.credits.toLocaleString("en-US")} credits${n ? `, about ${n} ${WHAT[template][n === 1 ? 0 : 1]}` : ""}` : offer === null ? "Loading" : ""}</span></span>
              {x && <span className="text-right"><span className="block text-[18px] font-semibold tabular-nums">{money(x.full)}</span><span className={`block text-[14px] ${MUTED}`}>per month</span></span>}
            </label>
          );
        })}
      </div>
      <div className="mt-6 border-t border-[#29292e] pt-6 lg:mt-4 lg:pt-4 lg:[@media(max-height:680px)]:mt-3 lg:[@media(max-height:680px)]:pt-3" aria-live="polite" aria-busy={!known && offer !== false}>
        <div className="flex items-baseline justify-between gap-4">
          <span className="font-semibold">Pay today</span>
          {sure ? <span className="text-[24px] font-semibold tabular-nums" data-testid="hub-pay-today">{p.pay.percentOff > 0 && <s className={`mr-2 text-[16px] font-normal ${MUTED}`}>{money(p.pay.full, true)}</s>}{money(p.pay.today, true)}</span>
            : known || offer === false ? <span className="text-right font-semibold" data-testid="hub-pay-today">Shown at checkout</span> : <span className="h-7 w-24 animate-pulse rounded bg-[#1f1f23] motion-reduce:animate-none"><span className="sr-only">Loading</span></span>}
        </div>
        {p?.pay?.percentOff > 0 && <p className="mt-1 text-[14.5px] text-[#bff264]" data-testid="hub-discount">{WHY[p.pay.why] ?? `${p.pay.percentOff}% off your first payment`}. Then {money(p.pay.full)} a month.</p>}
        {known && !sure && <p className={`mt-1 text-[14.5px] ${MUTED}`}>{p.pay ? `The price is ${money(p.pay.today, true)}. Checkout shows the exact amount in your currency before you pay.` : "Checkout shows the exact amount, with any discount you have, before you pay."}</p>}
      </div>
      {wide ? <div className="mt-4 lg:[@media(max-height:680px)]:mt-3">{button}</div> : <Bar>{button}</Bar>}
      <p className={`mt-4 text-center lg:mt-2.5 lg:[@media(max-height:680px)]:mt-1.5 text-[14px] ${MUTED}`}>Secure payment with Stripe. Renews monthly, cancel anytime.</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 lg:mt-1 lg:[@media(max-height:680px)]:mt-0 lg:[@media(max-height:680px)]:[&>*]:min-h-[34px]">
        <Link to="/pricing" className="inline-flex min-h-[44px] items-center rounded font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bff264]">Compare all plans</Link>
        <Button look="text" onClick={notNow}>Not now</Button>
      </div>
    </div>
  );
}

/** an account that already paid: its own credits finish the video */
export function CreditsPanel({ template, price, credits, hasPreview, reload }) {
  const navigate = useNavigate(), pay = usePaymentAction(), wide = useWide(), enough = price != null && credits >= price;
  const button = enough
    ? <Button full busy={pay.busy === "go"} className="min-h-[50px] text-[16px]" onClick={() => pay.run("go", async () => { await hubCall("finish", { template }); await reload(); navigate(hubPath("video", template)); })}>{hasPreview ? "Finish" : "Make"} my video for {price} credits</Button>
    : <LinkButton full to="/pricing" className="min-h-[50px]">Get credits</LinkButton>;
  return (
    <div data-testid="hub-credits">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] lg:text-[32px]">{hasPreview ? "Finish the full video" : "Make your full video"}</h1>
      <p className={`mt-2 text-[16px] ${MUTED}`}>{enough ? `It takes ${price} of your ${credits.toLocaleString("en-US")} credits.` : `It takes ${price ?? "more"} credits and you have ${credits.toLocaleString("en-US")}.`}</p>
      {wide ? <div className="mt-6">{button}</div> : <Bar>{button}</Bar>}
      <p className="mt-5 text-center"><TextButton className={`py-3 no-underline ${MUTED}`} onClick={() => navigate("/workspace/creations")}>Not now</TextButton></p>
    </div>
  );
}
