// "Join 21,000+ creators": the real number of accounts, rounded down to the thousand by the database (public_creator_count).
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

/* global __CREATOR_COUNT__ */
// What the database said on 2026-12-20 (46,969 accounts). Used if the build couldn't ask (vite.config.js) and until
// the page's own answer comes.
const LAST_KNOWN = 46000;
// the number the build got (vite.config.js define), so the pre-rendered pages say the real number, not the fallback
const AT_BUILD = typeof __CREATOR_COUNT__ === "number" && __CREATOR_COUNT__ > LAST_KNOWN ? __CREATOR_COUNT__ : LAST_KNOWN;
let cached = null;

export function useCreatorCount() {
  const [count, setCount] = useState(cached ?? AT_BUILD);
  useEffect(() => {
    if (cached) return undefined;
    let live = true;
    supabase.rpc("public_creator_count").then(({ data, error }) => {
      const n = Number(data);
      if (error || !(n >= LAST_KNOWN)) return;
      cached = n;
      if (live) setCount(n);
    }, () => {});
    return () => { live = false; };
  }, []);
  return count;
}
