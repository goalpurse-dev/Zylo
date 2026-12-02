// Maestro, opened from the next-episode popup: the story loaded (what happened, the cliffhanger, the characters, all from
// the saved story), the price, and the button that makes the next part.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { scaryRunPath, scarySeries, startNextEpisode } from "../../lib/scaryStories";

export default function ScaryNextCard({ seriesId, onDismiss }) {
  const navigate = useNavigate();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { scarySeries(seriesId).then(setS).catch((e) => setError(e.message)); }, [seriesId]);
  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const { run } = await startNextEpisode(seriesId);
      navigate(scaryRunPath(run.id));
    } catch (e) {
      setError(e.code === "INSUFFICIENT_CREDITS" ? `${e.message} ` : e.message);
    } finally { setBusy(false); }
  };
  if (error && !s) return <div className="mx-auto my-3 max-w-[720px] rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-[14px] text-rose-100">{error}</div>;
  if (!s) return <div className="grid place-items-center py-6"><Loader2 className="h-5 w-5 animate-spin text-rose-300" aria-label="Loading" /></div>;
  return (
    <div className="mx-auto my-3 w-full max-w-[720px] rounded-2xl border border-rose-400/30 bg-[#16110f] p-4" data-testid="scary-next-card">
      <p className="text-[12px] font-black tracking-wider text-rose-300">SCARY STORIES · {s.series.title}</p>
      {s.previously && (
        <div className="mt-2 text-[14px] leading-relaxed text-white/80">
          <p className="font-bold text-white">Previously, in episode {s.previously.episode}:</p>
          <ul className="mt-1 list-disc pl-5">{s.previously.happened.map((h) => <li key={h}>{h}</li>)}</ul>
          {s.previously.cliffhanger && <p className="mt-1 text-rose-100">It ended: {s.previously.cliffhanger}</p>}
        </div>
      )}
      {s.nextEpisode ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={make} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-[14px] font-black text-white hover:bg-rose-400 disabled:opacity-60" data-testid="scary-make-next">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}Make episode {s.nextEpisode} of {s.series.episodes}
          </button>
          <span className="text-[13px] text-white/75"><b className="text-white">{s.price} credits</b></span>
          <button type="button" onClick={onDismiss} className="ml-auto text-[12px] text-white/50 hover:text-white">Close</button>
        </div>
      ) : <p className="mt-3 text-[13px] text-white/70">Every episode of this story is made.</p>}
      {error && <p className="mt-2 text-[13px] text-rose-200">{error} {/credits/.test(error) && <a href="/billing" className="font-bold underline">Buy credits</a>}</p>}
    </div>
  );
}
