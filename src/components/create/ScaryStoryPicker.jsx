// SCARY STORIES: the user picks a story and its twist from a fixed list (owner 2026-12-02: no free typing, a typed
// idea can ask for something the video can't show). The list is scaryScenarios.js, shared with the server.

export default function ScaryStoryPicker({ scenarios, scenario, twist, onScenario, onTwist }) {
  const picked = scenarios.find((s) => s.id === scenario) ?? null;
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
        </>
      )}
    </div>
  );
}
