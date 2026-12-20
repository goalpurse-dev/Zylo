// The news popup (owner, 2026-12-16): replaces the In This Town popup. One small card with up to 2 slides:
//   1. the Christmas deal ("See plans" → /pricing): only for people without an active plan, only while the deal runs
//   2. In This Town (the same content as the old popup)
// Left/right arrows + dots; the next slide every 7 seconds with a slide animation, paused while the mouse is over it.
// Opens on every page (home, pricing, tools, blog, landing pages) until "Don't show this again" is ticked and closed:
// then never again for that person (both slides): saved on the account (profiles.seen_announcements) when signed in,
// in the browser when not. Never during checkout, sign-up or onboarding, never before the cookie banner is answered and
// never on top of another popup (it steps aside while one is open). Mounted once in App.jsx.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import { COOKIE_CONSENT_EVENT, hasCookieConsent } from "../lib/cookieConsent";
import { trackLaunch } from "./launch/launch";
import { tutorialFor } from "../lib/tutorials";
import { BLOCKY_WORLDS_PATH } from "../data/blockyWorlds";
import useBlockyWorldsAccess from "./viral-tools/blocky-worlds/api/blockyWorldsAccess";
import { useXmasDealForMe } from "../lib/useXmasDeal";

export const NEWS_POPUP_KEY = "news_popup_2026_12";
const LOCAL_KEY = `zyvo:${NEWS_POPUP_KEY}:off`;
const SLIDE_MS = 7000;
// checkout, sign-up, log-in, password pages, onboarding, the connector's consent screen, admin
export const NEWS_POPUP_HIDDEN = /^\/(billing|checkout|signup|login|auth|welcome|onboarding|connect|admin)(\/|$)/;
// (owner 2026-12-17) and the making pages (templates, Short Form, Maestro, generate, the workspaces, Long Form): there the
// card sat on the Generate button at computer size. It never covers a button anyone needs to make a video.
export const NEWS_POPUP_MAKING = /^\/(create|maestro|generate|ai-studio|studio|workspace|long-form)(\/|$)/;
// (owner 2026-12-20) and the pricing page: no promo card over the plans (on phones it covered the plan cards). Checkout
// and billing are in NEWS_POPUP_HIDDEN above.
export const NEWS_POPUP_PRICING = /^\/pricing(\/|$)/;
const OTHER_POPUP = "[data-zyvo-modal], [role='dialog']:not([data-news-popup]), [aria-modal='true']:not([data-news-popup])";

function XmasSlide({ countdown, percentOff, onGo }) {
  return (
    <div className="relative flex h-full items-center gap-3 overflow-hidden py-3 pl-3 pr-10 lg:items-start lg:gap-3.5 lg:py-4 lg:pl-4">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "radial-gradient(circle at 18% 22%, rgba(255,255,255,.35) 0 1px, transparent 1.6px), radial-gradient(circle at 72% 40%, rgba(255,255,255,.25) 0 1px, transparent 1.6px), radial-gradient(circle at 45% 85%, rgba(255,255,255,.22) 0 1px, transparent 1.6px), radial-gradient(ellipse at 100% 0%, rgba(220,38,38,.28), transparent 55%), radial-gradient(ellipse at 0% 100%, rgba(22,101,52,.35), transparent 60%)", backgroundSize: "70px 60px, 90px 70px, 110px 55px, 100% 100%, 100% 100%" }} />
      <div aria-hidden="true" className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#1f5136] to-[#0d2a1c] text-[26px] ring-1 ring-white/15 lg:h-[84px] lg:w-16 lg:text-[34px]">🎄</div>
      <div className="relative min-w-0 flex-1">
        <p className="text-[10.5px] font-black uppercase tracking-[0.14em] text-[#ff9b9b]">Christmas deal</p>
        <p className="text-[15px] font-black leading-tight text-white lg:text-[17px]">{percentOff}% off your first month</p>
        <p className="mt-0.5 hidden text-[12.5px] leading-snug text-white/75 lg:block">Any plan, taken off at checkout. No code needed.</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 lg:mt-2">
          <Link to="/pricing" onClick={onGo} data-testid="news-popup-xmas-cta" className="inline-flex items-center gap-1 rounded-lg bg-lime-300 px-2.5 py-1 text-[12.5px] font-black text-[#11150D] transition hover:bg-lime-200 lg:px-3 lg:py-1.5">
            See plans <ArrowRight size={14} />
          </Link>
          <span className="font-mono text-[11px] font-bold tabular-nums text-white/70" aria-label={`Ends in ${countdown}`}>ends in {countdown}</span>
        </div>
      </div>
    </div>
  );
}

function TownSlide({ onGo }) {
  const navigate = useNavigate();
  const tutorial = tutorialFor("in_this_town");
  return (
    <div className="flex h-full items-center gap-3 py-3 pl-3 pr-10 lg:items-start lg:gap-3.5 lg:py-4 lg:pl-4">
      <img src="/blocky-worlds/showcase/milo.jpg" alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover lg:h-[84px] lg:w-16" />
      <div className="min-w-0 flex-1">
        <p className="text-[10.5px] font-black uppercase tracking-[0.14em] text-lime-300">New on Zyvo</p>
        <p className="text-[15px] font-black leading-tight text-white lg:text-[17px]">In This Town</p>
        <p className="mt-0.5 hidden text-[12.5px] leading-snug text-white/75 lg:block">One strange rule, a narrated blocky story with a twist.</p>
        <div className="mt-1.5 flex items-center gap-2 lg:mt-2">
          <button type="button" data-testid="whats-new-try" onClick={() => { onGo(); navigate(BLOCKY_WORLDS_PATH); }} className="inline-flex items-center gap-1 rounded-lg bg-lime-300 px-2.5 py-1 text-[12.5px] font-black text-[#11150D] transition hover:bg-lime-200 lg:px-3 lg:py-1.5">Make one <ArrowRight size={14} /></button>
          {tutorial && <a href={tutorial.url} target="_blank" rel="noopener noreferrer" onClick={onGo} className="text-[12px] font-semibold text-white/70 hover:text-white">Tutorial</a>}
        </div>
      </div>
    </div>
  );
}

const PHONE_QUERY = "(max-width: 767px)";
function usePhoneWidth() {
  const [phone, setPhone] = useState(() => { try { return window.matchMedia(PHONE_QUERY).matches; } catch { return false; } });
  useEffect(() => {
    let mq;
    try { mq = window.matchMedia(PHONE_QUERY); } catch { return undefined; }
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return phone;
}

export default function NewsPopup() {
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const xmas = useXmasDealForMe();
  const townAccess = useBlockyWorldsAccess();
  const phone = usePhoneWidth();

  // "Don't show this again": the account's list when signed in, the browser when not. null = still being read.
  const [off, setOff] = useState(null);
  useEffect(() => {
    let live = true;
    setOff(null);
    if (authLoading) return undefined;
    let local = false;
    try { local = localStorage.getItem(LOCAL_KEY) === "1"; } catch { /* storage unavailable */ }
    if (!userId) { setOff(local); return undefined; }
    supabase.from("profiles").select("seen_announcements").eq("id", userId).maybeSingle()
      .then(({ data }) => { if (live) setOff(Boolean(data?.seen_announcements?.includes(NEWS_POPUP_KEY))); }, () => { if (live) setOff(local); });
    return () => { live = false; };
  }, [authLoading, userId]);

  const [cookieAnswered, setCookieAnswered] = useState(() => hasCookieConsent());
  useEffect(() => {
    const on = () => setCookieAnswered(true);
    window.addEventListener(COOKIE_CONSENT_EVENT, on);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, on);
  }, []);

  const slides = useMemo(() => [
    // phones: the Christmas deal is already in the top bar, so no Christmas card here (owner, 2026-12-16)
    ...(xmas.forMe && !phone ? ["xmas"] : []),
    ...(townAccess === "allowed" ? ["town"] : []),
  ], [xmas.forMe, phone, townAccess]);
  const decided = off !== null && xmas.ready && townAccess !== "loading";

  // closed on this page: it opens again on the next page (every page opens it)
  const [closedOn, setClosedOn] = useState(null);
  const [dontShow, setDontShow] = useState(false);
  const hiddenHere = NEWS_POPUP_HIDDEN.test(location.pathname) || NEWS_POPUP_MAKING.test(location.pathname) || NEWS_POPUP_PRICING.test(location.pathname);
  const wanted = decided && !off && slides.length > 0 && cookieAnswered && !hiddenHere && closedOn !== location.key;

  // another popup open (sign-up, survey, upgrade …): step aside until it is gone
  const [blocked, setBlocked] = useState(true);
  useEffect(() => {
    if (!wanted) return undefined;
    const check = () => setBlocked(Boolean(document.querySelector(OTHER_POPUP)));
    const first = setTimeout(check, 900); // let the page's own popups open first
    const id = setInterval(check, 700);
    return () => { clearTimeout(first); clearInterval(id); setBlocked(true); };
  }, [wanted, location.key]);
  const open = wanted && !blocked;

  const shownOnce = useRef(null);
  useEffect(() => {
    if (open && shownOnce.current !== location.key) {
      shownOnce.current = location.key;
      trackLaunch("whats_new_shown", { placement: NEWS_POPUP_KEY, slides: slides.join("+"), guest: !userId });
    }
  }, [open, location.key, slides, userId]);

  // slides: arrows, dots, every 7 s, paused while the mouse (or keyboard focus) is on the card
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  useEffect(() => { if (index >= count) setIndex(0); }, [count, index]);
  useEffect(() => {
    if (!open || paused || count < 2) return undefined;
    const id = setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => clearTimeout(id);
  }, [open, paused, count, index]);

  const close = () => {
    setClosedOn(location.key);
    if (dontShow) {
      setOff(true);
      try { localStorage.setItem(LOCAL_KEY, "1"); } catch { /* the account still keeps it */ }
      if (userId) supabase.rpc("mark_announcement_seen", { p_key: NEWS_POPUP_KEY }).then(() => {}, () => {});
      trackLaunch("whats_new_off", { placement: NEWS_POPUP_KEY, guest: !userId });
    }
  };

  if (!open) return null;
  const go = (d) => setIndex((i) => (i + d + count) % count);
  return (
    <aside data-news-popup data-testid="news-popup" aria-label="News from Zyvo" aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      className="fixed inset-x-2 bottom-[calc(80px+env(safe-area-inset-bottom))] z-[95] overflow-hidden rounded-2xl border border-white/12 bg-[#141618]/95 text-white shadow-[0_12px_40px_rgba(0,0,0,.55)] backdrop-blur lg:inset-x-auto lg:bottom-5 lg:right-5 lg:w-[360px]"
      style={{ animation: "newsPopupIn .35s cubic-bezier(.22,1,.36,1)" }}>
      <style>{"@keyframes newsPopupIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}"}</style>
      <div className="relative overflow-hidden">
        <div className="flex transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none" style={{ transform: `translateX(-${index * 100}%)` }}>
          {slides.map((s, i) => (
            <div key={s} className="w-full shrink-0" role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`} aria-hidden={i !== index} inert={i !== index} data-slide={s}>
              {s === "xmas" ? <XmasSlide countdown={xmas.countdown} percentOff={xmas.percentOff} onGo={() => { trackLaunch("whats_new_click", { placement: NEWS_POPUP_KEY, target: "xmas" }); close(); }} />
                : <TownSlide onGo={() => { trackLaunch("try_in_this_town", { placement: NEWS_POPUP_KEY }); close(); }} />}
            </div>
          ))}
        </div>
        <button type="button" aria-label="Close" onClick={close} data-testid="news-popup-close" className="absolute right-1.5 top-1.5 rounded-full p-1.5 text-white/55 transition hover:bg-white/10 hover:text-white"><X size={16} /></button>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-3 py-1.5">
        <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-white/60 hover:text-white/85" data-testid="news-popup-dont-show">
          <input type="checkbox" checked={dontShow} onChange={(e) => setDontShow(e.target.checked)} className="h-3.5 w-3.5 accent-lime-300" />
          Don&apos;t show this again
        </label>
        {count > 1 && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous" onClick={() => go(-1)} data-testid="news-popup-prev" className="rounded-full p-1 text-white/60 transition hover:bg-white/10 hover:text-white"><ChevronLeft size={16} /></button>
            {slides.map((s, i) => (
              <button key={s} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === index || undefined} onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? "w-4 bg-lime-300" : "w-1.5 bg-white/30 hover:bg-white/50"}`} />
            ))}
            <button type="button" aria-label="Next" onClick={() => go(1)} data-testid="news-popup-next" className="rounded-full p-1 text-white/60 transition hover:bg-white/10 hover:text-white"><ChevronRight size={16} /></button>
          </div>
        )}
      </div>
    </aside>
  );
}
