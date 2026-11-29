// THE FREE VIDEO'S REMINDERS (docs/free-first-video-plan.md section 1, owner 2026-11-29): until it's used,
//   - a slim bar on every page but Maestro: "You have one free video waiting · Make it in Maestro"
//   - a popup ONCE, the first time they leave Maestro without having started it
//   - one browser notification with it (when notifications are allowed)
// Nothing shows unless the engine says this account has a free video (access.freeVideo, useFreeVideo).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Gift, X } from "lucide-react";
import { MAESTRO_PATH } from "../../data/styles";
import { FREE_BAR, freeAvailable, freeFunnel, useFreeVideo } from "../../lib/freeVideo";

const POPUP_KEY = "zyvo:free-video-popup-shown";

export default function FreeVideoReminder() {
  const fv = useFreeVideo();
  const location = useLocation();
  const navigate = useNavigate();
  const [popup, setPopup] = useState(false);
  const prev = useRef(location.pathname);
  const on = freeAvailable(fv);
  const inMaestro = location.pathname.startsWith(MAESTRO_PATH);
  // leaving Maestro with the free video unused: the popup, once (and one notification with it)
  useEffect(() => {
    const was = prev.current; prev.current = location.pathname;
    if (!on || !was.startsWith(MAESTRO_PATH) || location.pathname.startsWith(MAESTRO_PATH)) return;
    try { if (localStorage.getItem(POPUP_KEY)) return; localStorage.setItem(POPUP_KEY, String(Date.now())); } catch { return; }
    setPopup(true); freeFunnel("popup_shown");
    try { if (typeof Notification !== "undefined" && Notification.permission === "granted") { const n = new Notification("You still have one free video", { body: "Make it in Maestro: the whole script is free, and the first 10 seconds are made right away." }); n.onclick = () => { window.focus(); navigate(MAESTRO_PATH); n.close(); }; } } catch { /* none */ }
  }, [location.pathname, on]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  return (
    <>
      {!inMaestro && (
        <div className="w-full border-b border-lime-300/25 bg-[#11170a]" data-testid="free-video-bar">
          <div className="mx-auto flex min-h-9 items-center justify-center gap-3 px-3 py-1.5">
            <p className="min-w-0 truncate text-[13px] font-semibold text-lime-100"><Gift className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" />{FREE_BAR}</p>
            <Link to={MAESTRO_PATH} onClick={() => freeFunnel("bar_clicked")} className="inline-flex shrink-0 items-center rounded-full bg-lime-300 px-3 py-1 text-[12px] font-black text-[#11150D]">Make it in Maestro</Link>
          </div>
        </div>
      )}
      {popup && createPortal(
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4" role="dialog" aria-label="You still have one free video" data-testid="free-video-popup">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={() => setPopup(false)} />
          <div className="relative w-full max-w-[380px] rounded-3xl border border-lime-300/30 bg-[#121416] p-5 text-center">
            <button type="button" onClick={() => setPopup(false)} aria-label="Close" className="absolute right-3 top-3 text-white/60 hover:text-white"><X className="h-4 w-4" /></button>
            <Gift className="mx-auto h-8 w-8 text-lime-300" />
            <p className="mt-2 text-[18px] font-black text-white">You still have one free video</p>
            <p className="mt-1 text-[14px] text-white/75">Tell Maestro your idea: the whole script is free, and the first 10 seconds are made right away.</p>
            <div className="mt-4 flex justify-center gap-2">
              <Link to={MAESTRO_PATH} onClick={() => { setPopup(false); freeFunnel("popup_clicked"); }} className="rounded-xl bg-lime-300 px-4 py-2 text-[14px] font-black text-[#11150D]">Make it now</Link>
              <button type="button" onClick={() => setPopup(false)} className="rounded-xl border border-white/15 px-4 py-2 text-[14px] font-bold text-white">Later</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
