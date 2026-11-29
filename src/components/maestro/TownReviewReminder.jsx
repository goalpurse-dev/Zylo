// THE REVIEW REMINDER (owner 2026-11-28; owner's layout only): a review left open for 24 hours brings the top bar "Your
// video is waiting for your review" and one browser notification. (2026-11-29: it showed while logged out and opened a
// page that couldn't find the review.) Now: ONLY for a signed-in account, from the SERVER (the account's own runs:
// blocky-worlds-api list, then each unfinished run's status: its live review is open, opened 24 h ago or more), and
// "Review it" opens THAT review (/maestro?review=<runId>). Any error, a signed-out visitor or another account's
// browser: no bar.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Clapperboard } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { MAESTRO_PATH } from "../../data/styles";
import { REVIEW_REMIND_MS } from "../../lib/townLive";
import { worldsCall } from "../viral-tools/blocky-worlds/api/blockyWorldsApi";

const CHECK_MS = 10 * 60 * 1000;
const MAX_CHECKS = 5;   // at most this many status calls per check (the account's newest unfinished runs)
export const reviewPath = (runId) => `${MAESTRO_PATH}?review=${runId}`;
const notifiedKey = (userId) => `zyvo:town-review-notified:${userId}`;

/** the account's oldest review open 24 h or more, from the server: { runId, title } or null */
export async function dueReview(call = worldsCall, now = Date.now()) {
  const list = (await call("list", {}))?.runs ?? [];
  const open = list.filter((r) => r?.id && !["done", "failed"].includes(r.status)).slice(0, MAX_CHECKS);
  let best = null;
  for (const r of open) {
    // the list may say it directly (r.review); else the run's own status (its live feed's review)
    const rv = r.review ?? (await call("status", { runId: r.id }).catch(() => null))?.live?.review ?? null;
    if (rv?.open !== true) continue;
    const at = Date.parse(rv.openedAt ?? "") || Date.parse(r.createdAt ?? r.created_at ?? "") || now;
    if (now - at < REVIEW_REMIND_MS) continue;
    if (!best || at < best.at) best = { runId: r.id, title: String(r.title ?? "").slice(0, 80), at };
  }
  return best;
}

export default function TownReviewReminder() {
  const navigate = useNavigate();
  const { user } = useAuth() ?? {};
  const [due, setDue] = useState(null); // { runId, title }
  useEffect(() => {
    setDue(null);
    if (!user?.id) return undefined;   // signed out: never a bar
    let live = true;
    const check = async () => {
      let d = null;
      try { d = await dueReview(); } catch { d = null; }
      if (!live) return;
      setDue(d);
      if (!d) return;
      try {
        const seen = JSON.parse(localStorage.getItem(notifiedKey(user.id)) ?? "[]");
        if (!seen.includes(d.runId) && typeof Notification !== "undefined" && Notification.permission === "granted") {
          const n = new Notification("Your video is waiting for your review", { body: d.title ? `"${d.title}": tap any shot to change it, or press Make my video.` : "Tap any shot to change it, or press Make my video.", tag: `town-review-${d.runId}` });
          n.onclick = () => { window.focus(); navigate(reviewPath(d.runId)); n.close(); };
          localStorage.setItem(notifiedKey(user.id), JSON.stringify([...seen, d.runId].slice(-20)));
        }
      } catch { /* no notifications here */ }
    };
    check();
    const t = setInterval(check, CHECK_MS);
    return () => { live = false; clearInterval(t); };
  }, [user?.id, navigate]);
  if (!user?.id || !due) return null;
  return (
    <div className="w-full border-b border-amber-300/25 bg-[#1a1507]" data-testid="town-review-reminder">
      <div className="mx-auto flex min-h-9 items-center justify-center gap-3 px-3 py-1.5">
        <p className="min-w-0 truncate text-[13px] font-semibold text-amber-100">Your video is waiting for your review{due.title ? `: ${due.title}` : ""}</p>
        <Link to={reviewPath(due.runId)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-lime-300 px-3 py-1 text-[12px] font-black text-[#11150D]" data-testid="town-review-open"><Clapperboard className="h-3.5 w-3.5" />Review it</Link>
      </div>
    </div>
  );
}
