// src/lib/supabaseClient.ts: the Supabase client every page imports. Since 2026-11-26 the real client (supabaseReal.ts,
// ~165 KB) loads on first use instead of with the first download; `supabase` works the same before and after
// (lib/supabaseDeferred.js: calls are kept in order and replayed once it is there). loadSupabase() starts it early.
import { makeDeferredClient } from "./supabaseDeferred.js";

const deferred = makeDeferredClient(
  () => import("./supabaseReal").then((m) => m.realSupabase),
  { url: String(import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "") },
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const supabase: any = deferred.client;
export const loadSupabase: () => Promise<unknown> = deferred.load;
