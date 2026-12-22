// /admin/feedback — likes and dislikes per tool. The owner's page: the server (campaigns-dashboard) decides who may see it.
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

export default function FeedbackAnalytics() {
  const [state, setState] = useState({ status: "loading", rows: [] });

  useEffect(() => {
    let live = true;
    supabase.functions.invoke("campaigns-dashboard", { body: { view: "feedback" } }).then(({ data, error }) => {
      if (!live) return;
      if (error || !data?.feedback) setState({ status: [401, 404].includes(error?.context?.status) ? "denied" : "error", rows: [] });
      else setState({ status: "ready", rows: data.feedback });
    });
    return () => { live = false; };
  }, []);

  if (state.status === "loading") return <div className="p-6 text-white/70">Loading…</div>;
  if (state.status === "denied") return <div className="grid min-h-[100dvh] place-items-center bg-[#090A0A] text-[15px] text-white/70">Not allowed.</div>;
  if (state.status === "error") return <div className="p-6 text-red-300">Couldn't load the numbers. Reload the page to try again.</div>;

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-semibold text-white">Generation Feedback</h1>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {state.rows.map((r) => {
          const upPct = r.total > 0 ? Math.round((r.up_count / r.total) * 100) : 0;
          return (
            <div key={r.tool} className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-1">
              <div className="text-sm text-white/60 uppercase tracking-wide">{r.tool}</div>
              <div className="text-3xl font-semibold text-white">{upPct}% <span className="text-sm text-white/60">positive</span></div>
              <div className="text-xs text-white/60">👍 {r.up_count} | 👎 {r.down_count} | Total {r.total}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
