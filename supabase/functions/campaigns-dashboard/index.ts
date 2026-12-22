// deno-lint-ignore-file no-explicit-any
// campaigns-dashboard/index.ts — the numbers behind /admin/campaigns and /admin/feedback. The owner only (ADMIN_EMAILS);
// anyone else gets NOT_FOUND and no data. Read-only, here and in Stripe: it sends nothing and changes nothing.
//   POST { days: 7 | 30 | null }   every email campaign and flow (campaign_report() + Stripe, _shared/campaignStats.js)
//   POST { view: "feedback" }      likes and dislikes per tool
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ok, err, cors } from "../shared/cors.ts";
import { buildCampaigns, readPayment } from "../_shared/campaignStats.js";
import { stripeGetWith } from "../_shared/checkoutPeople.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const OWNERS = (Deno.env.get("ADMIN_EMAILS") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const stripeGet = stripeGetWith(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
const AT_ONCE = 8; // Stripe reads at the same time

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return err(req, "Method not allowed", 405);
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: null } as any;
  if (!auth?.user?.email || !OWNERS.includes(auth.user.email.toLowerCase())) return err(req, "NOT_FOUND", 404);

  const body = await req.json().catch(() => ({}));
  try {
    if (body?.view === "feedback") {
      const { data, error } = await admin.rpc("generation_feedback_stats");
      if (error) throw new Error(error.message);
      return ok(req, { feedback: data ?? [] });
    }
    const days = [7, 30].includes(body?.days) ? body.days : null;
    const { data: report, error } = await admin.rpc("campaign_report", { p_from: days ? new Date(Date.now() - days * 86400000).toISOString() : null, p_to: null, p_exclude: OWNERS });
    if (error) throw new Error(error.message);
    // the money comes from Stripe itself, for exactly the payments that followed a click; one that can't be read is shown as such
    const refs: string[] = [...new Set<string>((report.payments ?? []).map((p: any) => p.ref))];
    const money = new Map<string, any>();
    for (let i = 0; i < refs.length; i += AT_ONCE) {
      await Promise.all(refs.slice(i, i + AT_ONCE).map(async (ref) => {
        try { money.set(ref, await readPayment(stripeGet, ref)); } catch (e) { console.error("[campaigns-dashboard] stripe:", String((e as any)?.message ?? e)); }
      }));
    }
    return ok(req, { ...buildCampaigns({ report, money, allTime: !days }), days, at: new Date().toISOString() });
  } catch (e) {
    console.error("[campaigns-dashboard]", String((e as any)?.message ?? e));
    return err(req, "Could not read the numbers", 500);
  }
});
