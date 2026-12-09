// Maestro's Scary Stories card (owner 2026-12-03): the story, twist and episodes Maestro suggested (the user can change
// them here), and the Make episode 1 button. A never-paid account's first episode is free: the price crossed out, 0.
// scary-api decides everything again when the button is pressed (access, the free episode, credits).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Sparkles } from "lucide-react";
import ScaryStoryPicker from "../create/ScaryStoryPicker";
import { OFFERED_SCENARIOS } from "../../../supabase/functions/_shared/director/scaryScenarios.js";
import { WITNESS_EPISODES } from "../../../supabase/functions/_shared/director/styles.js";
import { scaryRunPath, startScarySeries, useScaryAccess } from "../../lib/scaryStories";
import { prizeUsed, usePrizeFor } from "../../lib/wheel";

export default function ScaryStartCard({ card }) {
  const navigate = useNavigate();
  const access = useScaryAccess();
  const [scenario, setScenario] = useState(card.scenario);
  const [twist, setTwist] = useState(card.twist ?? "surprise");
  const [episodes, setEpisodes] = useState(card.episodes ?? 3);
  const [country, setCountry] = useState("US");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const prize = usePrizeFor("scary-stories");

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const { run } = await startScarySeries({ scenario, twist, episodes, country, ...(prize ? { prizeId: prize.id } : {}) });
      if (prize) prizeUsed();
      navigate(scaryRunPath(run.id));
    } catch (e) {
      setError(e.message);
    } finally { setBusy(false); }
  };

  if (!access.loading && !access.allowed) return null;
  const price = access.perEpisode;
  return (
    <div className="mt-3 w-full rounded-2xl border border-rose-400/30 bg-[#16110f] p-4" data-testid="maestro-scary-card">
      <p className="text-[12px] font-black tracking-wider text-rose-300">SCARY STORIES{access.freeFirst ? " · YOUR FIRST EPISODE IS FREE" : ""}</p>
      <div className="mt-2">
        <ScaryStoryPicker scenarios={OFFERED_SCENARIOS} scenario={scenario} twist={twist}
          onScenario={(id) => { setScenario(id); setTwist("surprise"); }} onTwist={setTwist}
          episodeOptions={WITNESS_EPISODES} episodes={episodes} onEpisodes={setEpisodes} country={country} onCountry={setCountry} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={make} disabled={busy || access.loading} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-[14px] font-black text-white shadow-[0_0_24px_rgba(255,60,60,.25)] hover:bg-rose-400 disabled:opacity-60" data-testid="maestro-scary-make">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {busy ? "Starting…" : prize ? <span data-testid="maestro-scary-prize">Make episode 1 · Prize · Free</span> : access.freeFirst
            ? <span data-testid="maestro-scary-free">Make episode 1 · {price != null && <s className="font-bold opacity-60">{price}</s>} 0 credits</span>
            : `Make episode 1 · ${price ?? "…"} credits`}
        </button>
        {access.freeFirst && price != null && <span className="text-[13px] text-white/70">Later episodes: {price} credits each</span>}
      </div>
      {error && <p className="mt-2 text-[13px] text-rose-200">{error} {/credits/.test(error) && <a href="/billing" className="font-bold underline">Buy credits</a>}</p>}
    </div>
  );
}
