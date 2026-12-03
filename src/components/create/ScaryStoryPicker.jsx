// SCARY STORIES: the user picks a story and its twist from a fixed list (owner 2026-12-02: no free typing, a typed
// idea can ask for something the video can't show). The list is scaryScenarios.js, shared with the server.
import { seriesCost } from "../../data/styles";
import { SCARY_COUNTRIES } from "../../../supabase/functions/_shared/director/scaryScenarios.js";

export default function ScaryStoryPicker({ scenarios, scenario, twist, onScenario, onTwist, episodeOptions = [], episodes, onEpisodes, country = "US", onCountry }) {
  const picked = scenarios.find((s) => s.id === scenario) ?? null;
  const cost = seriesCost(episodes);
  return (
    <div className="mt-2" data-testid="scary-story-picker">
      <p className="text-[12px] font-semibold text-white/75">1. Pick a story</p>
      <div className="-mx-1 mt-1.5 flex snap-x gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]" role="radiogroup" aria-label="Pick a story">
        {scenarios.map((s) => {
          const on = s.id === scenario;
          return (
            <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => onScenario(s.id)}
              className={`w-[210px] shrink-0 snap-start rounded-xl border p-2.5 text-left transition ${on ? "border-rose-400/70 bg-rose-500/[0.12]" : "border-white/10 bg-white/[0.04] hover:border-white/25"}`}
              data-testid={`story-${s.id}`}>
              <span className="block text-[11px] font-black tracking-wider text-rose-300">{s.title}</span>
              <span className="mt-0.5 block text-[13.5px] font-bold leading-snug text-white">{s.label}</span>
              <span className="mt-1 line-clamp-3 block text-[12px] leading-snug text-white/65">{s.teaser}</span>
            </button>
          );
        })}
      </div>
      {picked && (
        <>
          <p className="mt-2 text-[12px] font-semibold text-white/75">2. Pick the twist</p>
          <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Pick the twist">
            {[{ id: "surprise", label: "Surprise me" }, ...picked.twists].map((t) => {
              const on = (twist ?? "surprise") === t.id;
              return (
                <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => onTwist(t.id)} title={t.direction ?? "We pick one of this story's twists"}
                  className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold transition ${on ? "border-rose-400/70 bg-rose-500/20 text-white" : "border-white/15 text-white/80 hover:border-white/30 hover:text-white"}`}>
                  {t.label}
                </button>
              );
            })}
          </div>
          {episodeOptions.length > 0 && (
            <>
              <p className="mt-2 text-[12px] font-semibold text-white/75">3. How many episodes</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="How many episodes" data-testid="episode-count">
                {episodeOptions.map((n) => {
                  const on = episodes === n;
                  return (
                    <button key={n} type="button" role="radio" aria-checked={on} onClick={() => onEpisodes(n)}
                      className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold transition ${on ? "border-rose-400/70 bg-rose-500/20 text-white" : "border-white/15 text-white/80 hover:border-white/30 hover:text-white"}`}>
                      {n} episodes
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[12px] text-white/65" data-testid="episode-cost">
                Each episode ends on a cliffhanger; episode {episodes} ends on the twist.{" "}
                {cost.total == null
                  ? <>Cost: {episodes} × price per episode <span className="text-white/45">(price not set yet)</span></>
                  : <>Cost: {episodes} × {cost.perEpisode} = <b className="text-white">{cost.total} credits</b></>}
              </p>
              {onCountry && (
                <label className="mt-2 flex items-center gap-2 text-[12px] font-semibold text-white/75">
                  4. Where it happens
                  <select value={country} onChange={(e) => onCountry(e.target.value)} data-testid="scary-country" className="rounded-lg border border-white/15 bg-[#202225] px-2 py-1 font-normal text-white">
                    {SCARY_COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                </label>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
