import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown } from "lucide-react";
import { startCheckout } from "../../lib/payments";
import { formatMoney } from "../../lib/planPrices";
import KeyButton from "../ui/zyvo/KeyButton";
import { FOCUS, cx } from "../ui/zyvo/styles";
import { DISPLAY_FONT } from "./PlanCards";
import { trackPricing } from "./usePricingTracking";
import { LoadError, Num, usePricingData } from "./PricingData";
import { BILLING_FAQ, FREE_PLAN } from "../../../supabase/functions/_shared/billingPolicy.js";
import { TOWN_STORIES } from "../../data/inThisTownLanding";
import { studioPath } from "../../data/styles";

function Heading({ eyebrow, children, sub }) {
  return (
    <div className="mb-5">
      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-lime-300">{eyebrow}</p>
      <h2 style={DISPLAY_FONT} className="mt-1 text-[32px] font-extrabold uppercase leading-none text-white sm:text-[38px]">{children}</h2>
      {sub && <p className="mt-2 max-w-[65ch] text-[13px] text-white/50">{sub}</p>}
    </div>
  );
}

/**
 * Real example videos, each made with Zyvo (the two Long Form ones are the
 * first 60 s of real finished videos, copied to public-assets/pricing).
 */
const PUB = "https://ilpiwoxubnevmxxikyvx.supabase.co/storage/v1/object/public/";
const MILO = TOWN_STORIES[0];
export const EXAMPLES = {
  town: {
    title: MILO.title, tool: "In This Town", tier: "3D", note: `9:16, 30 s cut of ${MILO.seconds} s`, tag: "Most popular",
    src: MILO.video, poster: MILO.poster,
  },
  wheel: {
    title: "Bloody Mary vs Medusa", tool: "Nightmare Wheel", tier: "9:16", note: "64 s",
    src: "/styles/nightmare-wheel/examples/bloody-mary-vs-medusa.mp4",
    poster: "/styles/nightmare-wheel/examples/bloody-mary-vs-medusa.webp",
  },
  longForm: [
    {
      title: "How did ancient humans hunt", tool: "Long Form", tier: "V3", note: "first 60 s of 9.6 min",
      src: `${PUB}public-assets/pricing/longform-ancient-humans-hunt-60s.mp4`, poster: `${PUB}public-assets/pricing/longform-ancient-humans-hunt-poster.jpg`,
    },
    {
      title: "What did humans do when it rained", tool: "Long Form", tier: "V3", note: "first 60 s of 7.9 min",
      src: `${PUB}public-assets/pricing/longform-humans-rain-60s.mp4`, poster: `${PUB}public-assets/pricing/longform-humans-rain-poster.jpg`,
    },
  ],
};

/** Caption row: fixed height (--c) so the desktop stack math stays exact. */
function ExampleCaption({ e }) {
  return (
    <figcaption className="flex h-14 w-0 min-w-full items-center justify-between gap-3 px-3">
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-bold text-white">{e.title}</span>
        <span className="block truncate text-[11px] text-white/40">{e.tool} · {e.tier} · {e.note}</span>
      </span>
      <span className={cx("shrink-0 rounded-full px-2 py-1 text-[9px] font-black uppercase tracking-wide", e.tag ? "bg-lime-300 text-[#11150D]" : "border border-lime-300/20 bg-lime-300/[0.08] text-lime-300")}>{e.tag ?? "Made with Zyvo"}</span>
    </figcaption>
  );
}

// Desktop: two tall 9:16 cards (In This Town, then Nightmare Wheel) and a right column of width --r with the two Long Form
// cards; each Long Form card = r·9/16 video + --c caption; the stack = 2 cards + --g gap. Each tall video is exactly
// that tall minus its own caption, and 9:16 wide, so every column ends on the same line.
// Borders: each card has a 1px border, so a Long Form video is (r − 2px) wide and each card is 2px taller than video +
// caption; the tall cards get the same 2px back so the sides end on the same pixel.
const TALL_H = "md:h-[calc(2*((var(--r)_-_2px)*9/16_+_var(--c))_+_var(--g)_-_var(--c)_+_2px)]";
const TALL_W = "md:w-[calc((2*((var(--r)_-_2px)*9/16_+_var(--c))_+_var(--g)_-_var(--c)_+_2px)*9/16)]";
const MAKE_TOWN = `${studioPath("short-form")}?template=in-this-town`;

function TallExample({ e, preload = "metadata" }) {
  return (
    <figure className="m-0 mx-auto w-full max-w-[340px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0F1112] md:mx-0 md:w-auto md:max-w-none md:shrink-0">
      <video src={e.src} poster={e.poster} controls playsInline preload={preload} className={cx("block aspect-[9/16] w-full bg-black object-cover md:aspect-auto", TALL_H, TALL_W)} />
      <ExampleCaption e={e} />
    </figure>
  );
}

export function MadeWithZyvo() {
  const { town, wheel, longForm } = EXAMPLES;
  return (
    <section aria-labelledby="examples-title">
      <Heading eyebrow="Made with Zyvo"><span id="examples-title">Real videos from Zyvo tools</span></Heading>
      <div className="flex flex-col gap-4 [--c:56px] [--g:16px] md:flex-row md:justify-center md:gap-[var(--g)] md:[--r:240px] lg:[--r:260px] xl:[--r:380px] 2xl:[--r:440px]">
        <TallExample e={town} preload="none" />
        <TallExample e={wheel} />
        <div className="flex flex-col gap-4 md:w-[var(--r)] md:shrink-0 md:gap-[var(--g)]">
          {longForm.map((e) => (
            <figure key={e.src} className="m-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0F1112]">
              <video src={e.src} poster={e.poster} controls playsInline preload="none" className="block aspect-video w-full bg-black" />
              <ExampleCaption e={e} />
            </figure>
          ))}
        </div>
      </div>
      <p className="mt-5 text-center text-[13px] text-white/50">
        <Link to={MAKE_TOWN} className={cx("rounded font-semibold text-lime-300 underline-offset-4 hover:underline", FOCUS)}>Make an In This Town video like this one</Link>
        {" · "}Long Form makes a full YouTube video from one idea.{" "}
        <Link to="/ai-stickman-video-generator" className={cx("rounded font-semibold text-lime-300 underline-offset-4 hover:underline", FOCUS)}>See the AI stickman video generator</Link>
      </p>
    </section>
  );
}

// Each line checked against the product (2026-10-01): every paid plan opens every
// tool; exports carry no watermark (free-plan images carry a small mark: lib/freeWatermark.js); creations are saved per account; support is
// by email/contact form; plans cancel in the Stripe portal. Not listed: "Brand
// creation" and "Viral Video/Script Builder" (not separate tools) and script
// writing (built into some tools, not every one).
const INCLUDED = [
  "Every Zyvo tool and template",
  "Long Form YouTube videos",
  "Watermark-free exports",
  "Your creations saved in your library",
  "Email support",
  "Cancel anytime",
];

export function EveryPlanIncludes() {
  return (
    <section aria-labelledby="included-title" className="rounded-[24px] border border-white/[0.07] bg-[#0F1112] p-5 sm:p-6">
      <h2 id="included-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45">Every paid plan includes</h2>
      <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {INCLUDED.map((f) => (
          <li key={f} className="flex items-center gap-2 text-[13px] text-white/70"><Check className="h-4 w-4 shrink-0 text-lime-300" aria-hidden="true" />{f}</li>
        ))}
      </ul>
    </section>
  );
}

export function Topups() {
  const { prices, pay } = usePricingData();
  const packs = prices.status === "ready" ? Object.entries(prices.prices.topups) : [];
  const best = packs.length ? packs.reduce((a, b) => (b[1].credits / b[1].price > a[1].credits / a[1].price ? b : a))[0] : null;
  return (
    <section aria-labelledby="packs-title">
      <Heading eyebrow="On your plan" sub="One-time packs. They never expire and stack on top of your plan."><span id="packs-title">Need more credits?</span></Heading>
      {prices.status === "error" && <LoadError what="pack prices" onRetry={prices.retry} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(packs.length ? packs : [["mini"], ["standard"], ["max"]]).map(([id, pack]) => (
          <div key={id} className={cx("flex flex-col gap-3 rounded-2xl border p-4", id === best ? "border-lime-300/35 bg-lime-300/[0.04]" : "border-white/[0.08] bg-[#111314]")}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/45">{id} pack</span>
              {id === best && <span className="rounded-full bg-lime-300 px-2 py-0.5 text-[9px] font-black uppercase text-[#11150D]">Most credits per €</span>}
            </div>
            <p className="text-[26px] font-black leading-none text-white"><Num status={prices.status} value={pack?.price} format={(v) => formatMoney(v, prices.prices.currency)} /></p>
            <p className="text-[12.5px] text-white/50"><Num status={prices.status} value={pack?.credits} /> credits</p>
            <KeyButton size="md" variant={id === best ? "lime" : "white"} busy={pay.busy === `pack:${id}`} disabled={!pack || pay.busy != null}
              onClick={() => pay.run(`pack:${id}`, () => startCheckout({ type: "topup", pack: id }))}>Buy pack</KeyButton>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FreePlan() {
  const { account } = usePricingData();
  return (
    <section className="flex flex-col gap-4 rounded-[24px] border border-white/[0.07] bg-[#0F1112] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6" aria-labelledby="free-title">
      <div>
        <h2 id="free-title" style={DISPLAY_FONT} className="text-[28px] font-extrabold uppercase leading-none text-white">Free</h2>
        <p className="mt-1.5 max-w-[56ch] text-[13px] text-white/50">{FREE_PLAN}</p>
      </div>
      {!account.signedIn && (
        <Link to="/signup" className={cx("inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-white/15 px-5 text-[14px] font-bold text-white/75 hover:text-white", FOCUS)}>Sign up free</Link>
      )}
    </section>
  );
}

// the FAQ lives in one shared file (Maestro answers from the same words): supabase/functions/_shared/billingPolicy.js
const FAQS = BILLING_FAQ;

export function Faq() {
  const [open, setOpen] = useState(null);
  return (
    <section aria-labelledby="faq-title">
      <Heading eyebrow="Questions"><span id="faq-title">Frequently asked</span></Heading>
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {FAQS.map((f, i) => (
          <div key={f.q} className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0F1112]">
            <button type="button" aria-expanded={open === i} onClick={() => { if (open !== i) trackPricing("pricing_faq_open", { question: i, text: f.q.slice(0, 80) }); setOpen(open === i ? null : i); }}
              className={cx("flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[13.5px] font-semibold text-white/80 hover:bg-white/[0.02]", FOCUS)}>
              {f.q}
              <ChevronDown className={cx("h-4 w-4 shrink-0 text-white/35 transition-transform motion-reduce:transition-none", open === i && "rotate-180")} aria-hidden="true" />
            </button>
            {open === i && <p className="px-5 pb-5 text-[13px] leading-relaxed text-white/50">{f.a}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
