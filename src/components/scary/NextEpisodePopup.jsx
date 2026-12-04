// (owner 2026-12-03) when an episode finishes: "Make episode 2 of your [story] video" (then 3, 4, 5). It opens Maestro
// with the story loaded (the saved story: characters, places, what happened, the cliffhanger), where the price shows
// and the next part is made.
// (owner 2026-12-04) after the FREE first episode, while nothing is bought: "Finish your next episode", unlocked with a
// plan, with the date the free episode is removed (when the follow-up has set one).
import { useNavigate } from "react-router-dom";
import { MAESTRO_PATH } from "../../data/styles";
import { removalDay } from "../../lib/scaryStories";

export function FinishEpisodePopup({ title, episode = 2, expiresAt = null, onClose, onWatch = null }) {
  const navigate = useNavigate();
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4" role="dialog" aria-modal="true" aria-labelledby="finish-episode-title" data-testid="finish-episode-popup">
      <div className="w-full max-w-[420px] rounded-2xl border border-rose-400/30 bg-[#141618] p-5 shadow-[0_0_60px_rgba(255,60,60,.18)]">
        <p className="text-[12px] font-black tracking-wider text-rose-300">YOUR FREE EPISODE IS READY</p>
        <h2 id="finish-episode-title" className="mt-1 text-[22px] font-black leading-tight text-white">Finish your next episode</h2>
        <p className="mt-2 text-[14px] text-white/70">Episode {episode} of {title} picks up right where it stopped: the same characters, the same villain. Unlock it with a Zyvo plan.</p>
        {expiresAt && <p className="mt-3 text-[13px] text-rose-200">Your free episode is kept until {removalDay(expiresAt)}. After that, episode {episode} can't be made.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate("/pricing")} className="flex-1 rounded-xl bg-rose-500 px-4 py-2.5 text-[14px] font-black text-white hover:bg-rose-400" data-testid="finish-episode-unlock">Unlock episode {episode}</button>
          {onWatch && <button type="button" onClick={onWatch} className="rounded-xl border border-white/15 px-4 py-2.5 text-[14px] font-bold text-white/80 hover:text-white">Watch episode {episode - 1}</button>}
          <button type="button" onClick={onClose} className="rounded-xl border border-white/15 px-4 py-2.5 text-[14px] font-bold text-white/80 hover:text-white">Later</button>
        </div>
      </div>
    </div>
  );
}

export default function NextEpisodePopup({ next, series, free = null, onClose }) {
  const navigate = useNavigate();
  if (!next) return null;
  if (free) return <FinishEpisodePopup title={series.title} episode={next.episode} expiresAt={free.expiresAt} onClose={onClose} />;
  const open = () => navigate(MAESTRO_PATH, { state: { scary: { seriesId: series.id, episode: next.episode, episodes: series.episodes, title: series.title, price: next.price } } });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4" role="dialog" aria-modal="true" aria-labelledby="next-episode-title" data-testid="next-episode-popup">
      <div className="w-full max-w-[420px] rounded-2xl border border-rose-400/30 bg-[#141618] p-5 shadow-[0_0_60px_rgba(255,60,60,.18)]">
        <p className="text-[12px] font-black tracking-wider text-rose-300">EPISODE {next.episode - 1} IS READY</p>
        <h2 id="next-episode-title" className="mt-1 text-[22px] font-black leading-tight text-white">Make episode {next.episode} of your {series.title} video</h2>
        <p className="mt-2 text-[14px] text-white/70">It picks up right where episode {next.episode - 1} left off: same characters, same places, the same villain.</p>
        <p className="mt-3 text-[13px] text-white/80">Episode {next.episode} of {series.episodes} · <b className="text-white">{next.price} credits</b></p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={open} className="flex-1 rounded-xl bg-rose-500 px-4 py-2.5 text-[14px] font-black text-white hover:bg-rose-400" data-testid="next-episode-open">Make episode {next.episode}</button>
          <button type="button" onClick={onClose} className="rounded-xl border border-white/15 px-4 py-2.5 text-[14px] font-bold text-white/80 hover:text-white">Later</button>
        </div>
      </div>
    </div>
  );
}
