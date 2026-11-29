import { useEffect, useState } from "react";
import { LOCAL_TEST, LOCAL_URLS } from "../lib/localTest";

/**
 * LOCAL TEST (owner 2026-11-29): a badge on every page of the local test site, so it can never be mixed up with the
 * live one. It says whether the engine's local test API answers. Renders nothing outside local test mode (a production
 * build never has it).
 */
export default function LocalTestBadge() {
  const [engine, setEngine] = useState(null); // true / false / null (checking)
  useEffect(() => {
    if (!LOCAL_TEST) return undefined;
    let live = true;
    const ping = () => fetch(LOCAL_URLS.worlds, { method: "OPTIONS", signal: AbortSignal.timeout(1500) }).then((r) => live && setEngine(r.ok)).catch(() => live && setEngine(false));
    ping();
    const t = setInterval(ping, 15000);
    return () => { live = false; clearInterval(t); };
  }, []);
  if (!LOCAL_TEST) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-2 z-[1000] -translate-x-1/2" data-testid="local-test-badge">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-[#11150D] bg-amber-300 px-3.5 py-1 text-[12.5px] font-black tracking-wide text-[#11150D] shadow-[0_6px_24px_rgba(0,0,0,.45)]" title="Maestro and the Director run on this laptop; In This Town orders go to the engine's local test API, never the live engine">
        LOCAL TEST
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${engine ? "bg-[#11150D] text-lime-300" : engine === false ? "bg-rose-700 text-white" : "bg-black/20"}`}>
          {engine ? "engine: local" : engine === false ? "engine: not running" : "engine: checking"}
        </span>
      </div>
    </div>
  );
}
