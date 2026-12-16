// CLIPPING STUDIO "COMING SOON" (owner 2026-12-09): the streamer templates (Find best moments, Streamer Cutout,
// Streamer Split) stay visible for everyone the streamer switch (CLIPPING_STREAMER_ACCESS) says no to, but greyed out
// with a "Coming soon" badge: no Try / Create, a small "Notify me" that saves the interest (clipping-api `notify`,
// table clip_interest; no email yet), and a click opens a short popup instead of the page. The server still refuses
// those templates for these accounts (clipping-api 404 / UNKNOWN_TEMPLATE).
import { useState } from "react";
import { Bell, Check } from "lucide-react";
import { clipCall } from "../../lib/clippingApi";
import { Modal, Primary } from "./ui";

const KEY = "zyvo:clip-notify";
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };

/** "Notify me" state for one template: { done, busy, notify } (remembered on this device; the server keeps one row per user + template) */
function useNotify(template) {
  const [done, setDone] = useState(() => saved().includes(template));
  const [busy, setBusy] = useState(false);
  const notify = async () => {
    if (done || busy) return;
    setBusy(true);
    try {
      await clipCall("notify", { template });
      setDone(true);
      try { localStorage.setItem(KEY, JSON.stringify([...new Set([...saved(), template])])); } catch { /* no storage */ }
    } catch { /* stays clickable */ } finally { setBusy(false); }
  };
  return { done, busy, notify };
}

export function SoonBadge({ className = "" }) {
  return <span className={`rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/70 ${className}`} data-testid="clip-soon-badge">Coming soon</span>;
}

/** the small "Notify me" button (stops the card's click) */
export function NotifyButton({ template, className = "" }) {
  const n = useNotify(template);
  return (
    <span role="button" tabIndex={0} aria-disabled={n.done}
      onClick={(e) => { e.stopPropagation(); n.notify(); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); n.notify(); } }}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium ${n.done ? "bg-[#BEF25E]/15 text-[#BEF25E]" : "bg-white/10 text-white/80 hover:bg-white/20"} ${className}`}
      data-testid={`clip-notify-${template}`}>
      {n.done ? <><Check className="h-3 w-3" />We'll tell you</> : <><Bell className="h-3 w-3" />{n.busy ? "Saving…" : "Notify me"}</>}
    </span>
  );
}

/** the popup a click on a "Coming soon" template opens */
export function SoonPopup({ recipe, onClose }) {
  const n = useNotify(recipe.id);
  return (
    <Modal title="Coming soon: turn your streams into ranked clips" sub={`${recipe.name}: ${recipe.line}`} onClose={onClose} width={440}
      footer={<div className="flex justify-end"><Primary icon={n.done ? Check : Bell} busy={n.busy} disabled={n.done} onClick={n.notify} data-testid="clip-soon-notify">{n.done ? "We'll tell you" : "Notify me"}</Primary></div>}>
      <p className="text-[14px] leading-[21px] text-white/60" data-testid="clip-soon-popup">Drop a long stream, get the best moments as captioned 9:16 clips. It isn't open yet: tap Notify me and we'll let you know when it is.</p>
    </Modal>
  );
}
