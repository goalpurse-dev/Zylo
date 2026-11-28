// THE REVIEW REMINDER (owner 2026-11-28; owner's layout only): a review left open for 24 hours brings the top bar "Your
// video is waiting for your review" and one browser notification. The chat notes open reviews (src/lib/townLive.js
// noteReview); this checks a due one is still waiting (one status call), then shows. Nothing shows without one.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clapperboard } from "lucide-react";
import { dueReviews, noteReview, readReviews, writeReviews } from "../../lib/townLive";
import { worldsCall } from "../viral-tools/blocky-worlds/api/blockyWorldsApi";

const CHECK_MS = 10 * 60 * 1000;

export default function TownReviewReminder() {
  const navigate = useNavigate();
  const [due, setDue] = useState(null); // { runId, path, title }
  useEffect(() => {
    let live = true;
    const check = async () => {
      let store = readReviews();
      for (const r of dueReviews(store)) {
        // still waiting? (from another device it may have gone on; a run that's gone is forgotten)
        let open = false;
        try { open = (await worldsCall("status", { runId: r.runId }))?.live?.review?.open === true; } catch (e) { open = e?.code !== "NOT_FOUND" && e?.code !== "FORBIDDEN"; }
        if (!live) return;
        if (!open) { store = noteReview(store, r.runId, false); writeReviews(store); continue; }
        setDue(r);
        if (!r.notified) {
          try {
            if (typeof Notification !== "undefined" && Notification.permission === "granted") {
              const n = new Notification("Your video is waiting for your review", { body: r.title ? `"${r.title}": tap any shot to change it, or press Make my video.` : "Tap any shot to change it, or press Make my video.", tag: `town-review-${r.runId}` });
              n.onclick = () => { window.focus(); navigate(r.path); n.close(); };
            }
          } catch { /* no notifications here */ }
          writeReviews({ ...store, [r.runId]: { ...store[r.runId], notified: true } });
        }
        return;
      }
      if (live) setDue(null);
    };
    check();
    const t = setInterval(check, CHECK_MS);
    const on = () => { const s = readReviews(); setDue((d) => (d && !s[d.runId] ? null : d)); };
    window.addEventListener("zyvo:town-reviews", on);
    return () => { live = false; clearInterval(t); window.removeEventListener("zyvo:town-reviews", on); };
  }, [navigate]);
  if (!due) return null;
  return (
    <div className="w-full border-b border-amber-300/25 bg-[#1a1507]" data-testid="town-review-reminder">
      <div className="mx-auto flex min-h-9 items-center justify-center gap-3 px-3 py-1.5">
        <p className="min-w-0 truncate text-[13px] font-semibold text-amber-100">Your video is waiting for your review{due.title ? `: ${due.title}` : ""}</p>
        <Link to={due.path} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-lime-300 px-3 py-1 text-[12px] font-black text-[#11150D]"><Clapperboard className="h-3.5 w-3.5" />Review it</Link>
      </div>
    </div>
  );
}
