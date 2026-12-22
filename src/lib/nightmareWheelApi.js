// NIGHTMARE WHEEL: the nightmare-wheel-api call (Maestro's job card + the template page, round 8). A short balance
// comes back as an error with .buy = the Buy credits link (code INSUFFICIENT_CREDITS, 402).
import { supabase } from "./supabaseClient";
import { noteCreditsShort } from "./siteEvents";

export const call = async (action, body = {}) => {
  const { data, error } = await supabase.functions.invoke("nightmare-wheel-api", { body: { action, ...body } });
  if (error) {
    let msg = error.message, extra = {};
    try { extra = (await error.context?.json?.()) ?? {}; msg = extra.error ?? msg; } catch { /* keep */ }
    if (extra.code === "INSUFFICIENT_CREDITS") noteCreditsShort("nightmare_wheel", extra.price); // credits ran out (tracking)
    throw Object.assign(new Error(msg), { buy: extra.code === "INSUFFICIENT_CREDITS" ? (extra.buy_url ?? "/billing") : null });
  }
  return data;
};
