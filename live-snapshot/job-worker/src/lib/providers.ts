// src/lib/providers.ts

/* ======================== TYPES ======================== */

export type ToolKey =
  /* ---------- TEXT → IMAGE (UI MODELS) ---------- */
  | "image:nano"
  | "image:spark"
  | "image:prime"
  | "image:juggernaut"
  | "image:hidream"
  | "image:openai"
  | "image:flux.base"
  | "image:flux.max"
  | "image:flux2.klein9bkv"
  | "image:qwen.image-edit-plus"
  | "image:Wan2.6-image"
  | "image:nano-pro"
  | "image:seedream4.0"
  | "image:seedream5lite"
  | "image:seedream5pro"
  | "image:nano.2"
  | "image:kling.o3"
  | "image:fruit-v2"
  | "image:twoam1k"
  | "image:twoam2k"
  | "image:twoam4k"
  | "image:cartoondrive2k"
  | "image:cartoondrive4kpro"
  | "image:cartoondrive4kmax"
  | "image:bts2k"
  | "image:bts4kpro"
  | "image:bts4kmax"
  | "image:thirtydays1k"
  | "image:thirtydays2k"
  | "image:thirtydays4k"



    /* ---------- VIDEO ---------- */
  | "video:klingaist"
  | "video:klingpro"
  | "video:miniMaxFast"
  | "video:RunwayGen-4Turbo"
  | "video:wan26flash"
  | "video:veo31fast"
  | "video:veo31lite"
  | "video:viduq3turbo"
  | "video:viduq3turbo720"
  | "video:viduq3turbo1080"
  | "video:fruitveo31lite"
  | "video:fruit-v2"
  | "video:fruit-v3"
  | "video:fruit-v4"
  | "video:microcamminimax720"
  | "video:microcamminimax1080"
  | "video:footballerseedance720"
  | "video:footballerviduq3turbo1080"
  | "video:seedance15pro"
  | "video:seedance20fast"
  | "video:cartoondriveseedance720"
  | "video:cartoondriveseedance1080"
  | "video:btsseedance720"
  | "video:btsseedance1080"



  /* ---------- PRODUCT PHOTOS (DO NOT TOUCH) ---------- */
  | "product-photo"


  

export type Provider = "runware" | "atlascloud";

export type ProviderLink = {
  provider: Provider;
  generator: string;
  airTag: string;
  secret: "RUNWARE_API_KEY" | "ATLASCLOUD_API_KEY";
  edgeFn: string;

  resolutionPricing?: Record<
  string,
  { credits: number; price: number }
>;

  // 🔥 VIDEO PRICING CORE
  costPerSecondUSD?: number;
  resolutionCostPerSecondUSD?: Record<string, number>;
  baseResolution?: "480p" | "540p" | "720p" | "768p" | "1080p";
  retailMultiplier?: number; // your markup multiplier
  baseCreditsPerSecond?: number; // 🔥 NEW

  soundCreditsPerSecond?: number; // credits/s when sound is enabled

  // IMAGE (keep as-is)
  costUSD?: number;
  retailUSD?: number;
  credits?: number;
  margin?: number;

  requiresFrame?: boolean;
  enhanceAirTag?: string;
};

const m = (costUSD: number, retailUSD: number) =>
  Number(((retailUSD - costUSD) / retailUSD).toFixed(2));

/* ======================== PROVIDERS ======================== */

export const KEY_LINKS: Record<ToolKey, ProviderLink> = {
  /* =======================================================
     TEXT → IMAGE (CLEAN, UI-FACING MODELS)
     ======================================================= */

  /**
   * Nano Banana
   * Fast, cheap, used for quick generations
   */
  "image:nano": {
    provider: "runware",
    generator: "Gemini Flash Image 2.5",
    airTag: "google:4@1",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.039,
    retailUSD: 0.08,
    credits: 4,
    margin: m(0.039, 0.08),
  },

  "image:openai": {
    provider: "runware",
    generator: "GPT Image 1.5",
    airTag: "openai:4@1",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

   /* On the highest quality */
    costUSD: 0.133,
    retailUSD: 0.20,
    credits: 10,
    margin: m(0.133, 0.20),
  },
"image:nano.2": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",

  costUSD: 0.06923,
  retailUSD: 0.14,
  credits: 7,
  margin: m(0.06923, 0.14),

  // 🔥 ADD THIS
  resolutionPricing: {
    "1k": { credits: 5, price: 0.10 },
    "2k": { credits: 7, price: 0.14 },
    "4k": { credits: 10, price: 0.20 },
  },
},

// Verified directly against real Runware Kling IMAGE O3 test requests
// (2026-09-13): 1360x768 = $0.028, 2720x1536 = $0.028 (same billing tier —
// 1K and 2K are currently priced identically), 5440x3072 = $0.056. costUSD/
// retailUSD/credits below reflect that real measured cost.
// UPDATE (2026-09-14, Long Form Generate workspace): this is now ALSO the
// primary GENERATE renderer for Long Form's V3 ("High Quality") paid scene-
// generation tier — see estimate_long_form_episode_credits (SQL) and
// resolveLongFormSceneRenderer (_shared/sceneRendererTiers.ts), which price
// V3 at 3 credits/generation using this same measured $0.028/$0.06 figure.
// That specific customer-facing price has NOT had a separate explicit
// business sign-off beyond reusing this already-measured number — flag
// before wide release if a different retail price is wanted.
"image:kling.o3": {
  provider: "runware",
  generator: "Kling IMAGE O3",
  airTag: "klingai:kling-image@o3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",

  costUSD: 0.028,
  retailUSD: 0.06,
  credits: 3,
  margin: m(0.028, 0.06),

  resolutionPricing: {
    "1k": { credits: 3, price: 0.028 },
    "2k": { credits: 3, price: 0.028 },
    "4k": { credits: 6, price: 0.056 },
  },
},

// Seedream 5.0 LITE (2026-09-14 correction) — the prior pass registered
// this tier as "Seedream 5.0 Pro" with a guessed, never-verified price. The
// model actually manually tested against Runware is Seedream 5.0 LITE
// (bytedance:seedream@5.0-lite) — Pro is a separate, not-yet-added model;
// do not conflate them. Real observed costs: $0.035 at BOTH verified
// resolutions (2848x1600 and 4096x2304, identical billing) — do not assume
// this means Seedream is flat-rate regardless of size in general, only that
// these two specific verified points happened to match. retailUSD/credits
// apply the same ~2.2x margin this codebase's other Long Form entries use
// (Kling ~2.14x, Qwen ~2.41x) — this specific customer-facing price has NOT
// had explicit business sign-off, same disclosed caveat as image:kling.o3's
// own comment above. Approved dimensions live in supabase/functions/_shared
// /imageDimensionPolicy.ts's MODEL_DIMENSION_POLICY, not here — providers.ts
// has no width/height enforcement mechanism of its own.
"image:seedream5lite": {
  provider: "runware",
  generator: "Seedream 5.0 Lite",
  airTag: "bytedance:seedream@5.0-lite",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",

  costUSD: 0.035,
  retailUSD: 0.08,
  credits: 4,
  margin: m(0.035, 0.08),
},

// Verified against Runware's official Seedream 5.0 Pro model page. Canonical
// Visual World references use its documented 1.5K 1536x1024 tier. Internal
// Long Form jobs remain zero-credit; these values keep the shared registry
// complete for dispatch and any future customer-facing use.
"image:seedream5pro": {
  provider: "runware",
  generator: "Seedream 5.0 Pro",
  airTag: "bytedance:seedream@5.0-pro",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.0481,
  retailUSD: 0.10,
  credits: 5,
  margin: m(0.0481, 0.10),
  resolutionPricing: {
    "1.5k": { credits: 5, price: 0.10 },
    "2k": { credits: 10, price: 0.20 },
  },
},

/**
 * 2AM Worlds — dedicated per-tier keys (same Nano Banana 2 engine as
 * image:nano.2 above, just gated separately so the plan tier gate on
 * V3/V4 can't leak into the ungated standalone Image Generator, which
 * shares the same airTag/model). V2=1K (all paid plans), V3=2K (Pro),
 * V4=4K (Generative) — mirrors the V2/V3/V4 pattern used by the other
 * viral tools this quarter.
 */
"image:twoam1k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  // ⚠️ ESTIMATE — scaled from the confirmed 2K cost below by credit ratio
  // (5/7). Please run a real 1K invoice test to confirm.
  costUSD: 0.04945,
  retailUSD: 0.10,
  credits: 5,
  margin: m(0.04945, 0.10),
},
"image:twoam2k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.06923, // measured — same figure as image:nano.2's 2K tier
  retailUSD: 0.14,
  credits: 7,
  margin: m(0.06923, 0.14),
},
"image:twoam4k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  // ⚠️ ESTIMATE — scaled from the confirmed 2K cost above by credit ratio
  // (10/7). Please run a real 4K invoice test to confirm.
  costUSD: 0.09890,
  retailUSD: 0.20,
  credits: 10,
  margin: m(0.09890, 0.20),
},
"image:cartoondrive2k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.06923,
  retailUSD: 0.14,
  credits: 7,
  margin: m(0.06923, 0.14),
},
"image:cartoondrive4kpro": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.09890,
  retailUSD: 0.20,
  credits: 10,
  margin: m(0.09890, 0.20),
},
"image:cartoondrive4kmax": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.09890,
  retailUSD: 0.20,
  credits: 10,
  margin: m(0.09890, 0.20),
},

/* -------------------------------------------------------
   BEHIND THE SCENES DEDICATED MODELS
   Same underlying models as Cartoon Drive By (Nano Banana 2 /
   Seedance 2.0) but kept under their own tool_keys so spend and
   usage are attributed to this template separately.
   ------------------------------------------------------- */
"image:bts2k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.06923,
  retailUSD: 0.14,
  credits: 7,
  margin: m(0.06923, 0.14),
},
"image:bts4kpro": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.09890,
  retailUSD: 0.20,
  credits: 10,
  margin: m(0.09890, 0.20),
},
"image:bts4kmax": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.09890,
  retailUSD: 0.20,
  credits: 10,
  margin: m(0.09890, 0.20),
},

/* -------------------------------------------------------
   30 DAYS DEDICATED MODELS
   Same Nano Banana 2 engine as the other dedicated tiers above,
   kept under its own tool_keys so spend/usage is attributed to
   this template separately. Unlike the other tools, 30 Days sends
   a reference image (a collage of 1-3 reference portraits) on
   every scene generation, not just text-to-image — this is the
   first template to exercise Nano Banana 2's referenceImages path.
   ------------------------------------------------------- */
"image:thirtydays1k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.04945,
  retailUSD: 0.10,
  credits: 5,
  margin: m(0.04945, 0.10),
},
"image:thirtydays2k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.06923,
  retailUSD: 0.14,
  credits: 7,
  margin: m(0.06923, 0.14),
},
"image:thirtydays4k": {
  provider: "runware",
  generator: "Nano Banana 2",
  airTag: "google:4@3",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-image",
  costUSD: 0.09890,
  retailUSD: 0.20,
  credits: 10,
  margin: m(0.09890, 0.20),
},

  "image:seedream4.0": {
    provider: "runware",
    generator: "Seedream 4.0",
    airTag: "bytedance:5@0",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

   /* On the highest quality */
    costUSD: 0.03,
    retailUSD: 0.06,
    credits: 3,
    margin: m(0.03, 0.06),
  },

   "image:nano-pro": {
    provider: "runware",
    generator: "Nano Pro",
    airTag: "google:4@2",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

   /* On the highest quality */
    costUSD: 0.1457,
    retailUSD: 0.30,
    credits: 25,
    margin: m(0.1457, 0.30),
  },

  


    "image:juggernaut": {
    provider: "runware",
    generator: "Juggernaut Pro Flux by RunDiffusion",
    airTag: "rundiffusion:130@100",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.0042,
    retailUSD: 0.04,
    credits: 2,
    margin: m(0.0042, 0.04),
  },

    "image:flux.base": {
    provider: "runware",
    generator: "Flux Base by RunDiffusion",
    airTag: "runware:400@4",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.0006,
    retailUSD: 0.02,
    credits: 1,
    margin: m(0.0006, 0.02),
  },

  // Verified directly against Runware's own docs (runware.ai/docs/models/
  // bfl-flux-2-klein-9b-kv) before adding this — never invented from memory.
  // KV variant: caches reference-image key/value pairs after the first
  // denoising step for faster multi-reference editing; supports up to 4
  // reference images, negative prompts, 128-2048px (step 16) dimensions.
  // Billed by compute time, NOT a flat per-image rate like flux.base — a
  // real 1024x1024 text-to-image run measured $0.00169 (~2s) in Runware's
  // own docs example; costUSD below is that reference point, not a fixed
  // guarantee — always trust the real per-job output.data[0].cost over this
  // estimate.
  // Compute-time estimate, not a fixed price. Internal references override credits to zero.
  // Verified: runware.ai/docs/models/alibaba-qwen-image-edit-plus (2026-09-10).
  // UPDATED 2026-09-14 (Long Form scene-operation pricing audit): the ONLY
  // real completed Qwen Image Edit Plus job in production so far (a Long
  // Form scene edit, 1536x1024) actually cost $0.009 — cheaper than this
  // doc-derived estimate. Using the real measured number per the explicit
  // "retail = 2x actual internal provider cost" rule: retailUSD = 0.018,
  // credits = roundCredits(0.018 / CREDIT_RETAIL_USD) = 1 (src/lib/pricing.ts
  // is the authoritative roundCredits/CREDIT_RETAIL_USD source — this value
  // is pre-computed here, not re-derived at runtime, matching every other
  // entry in this table).
  "image:qwen.image-edit-plus": {
    provider: "runware", generator: "Qwen Image Edit Plus", airTag: "runware:108@22",
    secret: "RUNWARE_API_KEY", edgeFn: "/functions/v1/runware-image",
    costUSD: 0.009, retailUSD: 0.018, credits: 1, margin: m(0.009, 0.018),
  },
  "image:flux2.klein9bkv": {
    provider: "runware",
    generator: "FLUX.2 [klein] 9B KV",
    airTag: "runware:400@6",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.00169,
    retailUSD: 0.03,
    credits: 2,
    margin: m(0.00169, 0.03),
  },


    "image:flux.max": {
    provider: "runware",
    generator: "FLUX.2 [Max]",
    airTag: "bfl:7@1",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.07,
    retailUSD: 0.14,
    credits: 7,
    margin: m(0.07, 0.14),
  },

   "image:hidream": {
    provider: "runware",
    generator: "HiDream-i1 Fast",
    airTag: "runware:97@3",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.0038,
    retailUSD: 0.02,
    credits: 1,
    margin: m(0.0038, 0.02),
  },


  /* -------------------------------------------------------
     FRUIT STORY DEDICATED MODEL
     zyvo-v2  → GPT Image 2 low (dynamic 2-3 credits/image)
     ------------------------------------------------------- */

  "image:fruit-v2": {
    provider: "runware",
    generator: "GPT Image 2",
    airTag: "openai:gpt-image@2",
    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-image",

    costUSD: 0.010423,
    retailUSD: 0.02,
    credits: 2,
    margin: m(0.010423, 0.02),
  },

    /* =======================================================
                              VIDEO
     ======================================================= */

 "video:klingpro": {
  provider: "runware",
  generator: "KlingAI Video 3.0 Pro",
  airTag: "klingai:kling-video@3-pro",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-video",

  costPerSecondUSD: 0.112,   // $0.56 / 5s without sound
  baseResolution: "1080p",
  retailMultiplier: 2,

  baseCreditsPerSecond: 11,  // no sound: $0.224/s at ~$0.02/credit
  soundCreditsPerSecond: 17, // with sound: $0.168/s cost → $0.336/s retail
},

 "video:klingaist": {
  provider: "runware",
  generator: "KlingAI Video 3.0 Standard",
  airTag: "klingai:kling-video@3-standard",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-video",

  costPerSecondUSD: 0.084,
  baseResolution: "720p",

  retailMultiplier: 2.2,

  // 🔥 THIS IS WHAT UI + BACKEND USE
  baseCreditsPerSecond: 9,
},

 "video:miniMaxFast": {
  provider: "runware",
  generator: "MiniMax Hailou 2.3 Fast",
  airTag: "minimax:4@2",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-video",

  costPerSecondUSD: 0.0317,
  baseResolution: "768p",

  retailMultiplier: 2.2,

  // 🔥 THIS IS WHAT UI + BACKEND USE
  baseCreditsPerSecond: 4,
},

 "video:RunwayGen-4Turbo": {
  provider: "runware",
  generator: "Runway Gen-4 Turbo",
  airTag: "runway:1@1",
  secret: "RUNWARE_API_KEY",
  edgeFn: "/functions/v1/runware-video",

  costPerSecondUSD: 0.05042,


  retailMultiplier: 2.1,

  // 🔥 THIS IS WHAT UI + BACKEND USE
  baseCreditsPerSecond: 5,
},

  /* =======================================================
     ATLAS CLOUD VIDEO MODELS
     Provider: Atlas Cloud (atlascloud)
     Edge fn:  runware-video-atlascloud  (DO NOT reuse runware-video)
     Secret:   ATLASCLOUD_API_KEY
     Note:     provider is kept as "runware" so job-worker passes its
               provider guard; actual routing is via edgeFn.
     ======================================================= */

  /**
   * Wan-2.6 Flash  —  image-to-video ONLY
   * Cost: $0.018/s  ×  2.2 markup  =  ~$0.040/s retail
   * At $0.02/credit → 2 credits/s
   */
  "video:wan26flash": {
    provider:   "runware",              // must stay "runware" for job-worker guard
    generator:  "Wan 2.6 Flash",
    airTag:     "alibaba:wan@2.6-flash",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    costPerSecondUSD:     0.07593,       // $0.4556 / 6s actual cost
    baseResolution:       "720p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 8,            // $0.4556 × 2 / 6s / $0.02 ≈ 7.6 → 8/s → 46 credits per 6s clip
  },

  /**
   * Seedance 1.5 Pro — 6s clip, WITH audio (providerSettings.bytedance.audio:
   * true — confirmed working, see runware-video/runware.ts). This is the
   * "correct" Seedance tier — real native audio support, unlike 2.0 Fast.
   * Measured from actual Runware invoices:
   *   480p (496x864): $0.1431144 / 6s → $0.023852/s
   *   720p:           $0.3151728 / 6s → $0.052529/s
   * No-sound rate is from an earlier, unverified 4s test — left as-is.
   */
  "video:seedance15pro": {
    provider:   "runware",
    generator:  "Seedance 1.5 Pro",
    airTag:     "bytedance:seedance@1.5-pro",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    costPerSecondUSD:      0.052529,  // 720p, with audio — measured
    baseResolution:        "720p",
    retailMultiplier:      2,
    baseCreditsPerSecond:  2.5,       // no sound (unverified, earlier 4s test)
    soundCreditsPerSecond: 5.25,      // with sound, 720p — measured
  },

  /**
   * Same model/airTag as "video:seedance15pro" (Seedance 1.5 Pro) but under a
   * distinct tool_key, used only by Footballer Nationality Swap's V3 tier
   * (720p, with audio). Kept separate so the plan gate (V3 requires Pro)
   * applies only to this 720p tier here, and never touches the shared
   * 480p baseline used ungated by Clay Rescue/Face ASMR/Micro Camera/Fruit
   * Story/Footballer V2.
   */
  "video:footballerseedance720": {
    provider:   "runware",
    generator:  "Seedance 1.5 Pro",
    airTag:     "bytedance:seedance@1.5-pro",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    costPerSecondUSD:      0.052529,  // 720p, with audio — measured ($0.3151728/6s)
    baseResolution:        "720p",
    retailMultiplier:      2,
    soundCreditsPerSecond: 5.25,
  },

  /**
   * Same model/airTag as "video:viduq3turbo1080" (Vidu Q3 Turbo, 1080p) but
   * under a distinct tool_key, used only by Footballer Nationality Swap's V3
   * tier (Pro-gated). Kept separate because the shared "video:viduq3turbo1080"
   * key is gated to Generative for Clay Rescue V4 / Face ASMR V4 — reusing it
   * here at Pro would accidentally unlock those tools' Generative-only tier
   * for Pro users too.
   */
  "video:footballerviduq3turbo1080": {
    provider:   "runware",
    generator:  "Vidu Q3 Turbo",
    airTag:     "vidu:4@2",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    costPerSecondUSD:     0.04225,      // measured, 1080p, audio included ($0.21125/5s)
    baseResolution:       "1080p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 4.2,
  },

  /**
   * Seedance 2.0 Fast — native audio is optional through Runware's
   * settings.audio flag. Measured $0.364092/6s @ 480p (496x864).
   */
  "video:seedance20fast": {
    provider:   "runware",
    generator:  "Seedance 2.0 Fast",
    airTag:     "bytedance:seedance@2.0-fast",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    costPerSecondUSD:     0.060682,   // $0.364092 / 6s, measured @ 480p (496x864)
    baseResolution:       "480p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 7,
  },

  "video:cartoondriveseedance720": {
    provider:   "runware",
    generator:  "Seedance 2.0",
    airTag:     "bytedance:seedance@2.0",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    costPerSecondUSD:     0.16,
    baseResolution:       "720p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 16,
  },

  "video:cartoondriveseedance1080": {
    provider:   "runware",
    generator:  "Seedance 2.0",
    airTag:     "bytedance:seedance@2.0",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    costPerSecondUSD:     0.40,
    baseResolution:       "1080p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 40,
  },

  /**
   * Behind the Scenes dedicated tiers — same Seedance 2.0 model as
   * Cartoon Drive By's V3/V4 tiers, kept under separate tool_keys so
   * spend/usage is attributed to this template separately. Behind the
   * Scenes always generates WITH sound (crew chatter / set noise is core
   * to the concept), unlike Cartoon Drive By's silent tiers — so unlike
   * the cartoondrive* entries, these carry a soundCreditsPerSecond.
   * Seedance 2.0's real audio surcharge hasn't been invoiced yet; this
   * mirrors the ~2x no-sound→with-sound ratio measured on Seedance 1.5
   * Pro (video:seedance15pro: 2.5 → 5.25/s) as a conservative estimate.
   * Replace with the real measured rate once a live invoice comes in.
   */
  "video:btsseedance720": {
    provider:   "runware",
    generator:  "Seedance 2.0",
    airTag:     "bytedance:seedance@2.0",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    // Measured from a real 8s WITH-AUDIO invoice: $1.26801 / 8s = $0.15850/s,
    // essentially identical to the no-sound baseCreditsPerSecond rate below —
    // unlike Seedance 1.5 Pro, Seedance 2.0 carries no meaningful audio
    // surcharge on Runware. Corrected down from an earlier unmeasured 2x guess.
    costPerSecondUSD:     0.16,
    baseResolution:       "720p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 16,
    soundCreditsPerSecond: 16,
  },
  "video:btsseedance1080": {
    provider:   "runware",
    generator:  "Seedance 2.0",
    airTag:     "bytedance:seedance@2.0",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
    // No 1080p WITH-AUDIO invoice yet — extrapolated no-surcharge from the
    // measured 720p data point above (same model, same audio path). Revisit
    // if a real 1080p+audio invoice ever comes in noticeably different.
    costPerSecondUSD:     0.40,
    baseResolution:       "1080p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 40,
    soundCreditsPerSecond: 40,
  },

  "video:veo31fast": {
    provider:   "runware",
    generator:  "Veo 3.1 Fast",
    airTag:     "google:3@3",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    costPerSecondUSD:     0.15,         // $0.9 / 6s actual cost
    baseResolution:       "1080p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 15,           // $0.9 × 2 / 6s / $0.02 = 15/s → 90 credits per 6s clip
  },

  "video:veo31lite": {
    provider:   "runware",
    generator:  "Veo 3.1 Lite",
    airTag:     "google:veo@3.1-lite",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    baseResolution:       "720p",
    retailMultiplier:     2,
    // With sound (generateAudio: true)  — confirmed $0.05/s → 5 credits/s
    soundCreditsPerSecond: 5,
    // Without sound (generateAudio: false) — confirmed $0.03/s → 3 credits/s
    baseCreditsPerSecond: 3,
  },

  /**
   * Same model/airTag as "video:veo31lite" (Google Veo 3.1 Lite) but under a
   * distinct tool_key, used only by AI Fruit Story's V4 tier. Kept separate
   * so the plan gate (V4 requires Generative) applies only inside Fruit Story
   * and never touches the shared Video Generator tool, which also uses Veo
   * 3.1 Lite but ungated.
   */
  "video:fruitveo31lite": {
    provider:   "runware",
    generator:  "Veo 3.1 Lite",
    airTag:     "google:veo@3.1-lite",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    baseResolution:        "720p",
    retailMultiplier:      2,
    soundCreditsPerSecond: 5,
    baseCreditsPerSecond:  3,
  },

  /**
   * AI Fruit Story tier keys. Fruit-only, so the server can price them from
   * public.tool_prices (see migration 20261007120000) without touching the
   * shared keys other tools use. To move a tier to a new model, change only
   * the airTag here and the matching tool_prices row — the key stays.
   * Credits are NOT read from here; the database price is authoritative.
   */
  "video:fruit-v2": {           // currently Seedance 1.5 Pro, 480p + audio
    provider:   "runware",
    generator:  "Seedance 1.5 Pro",
    airTag:     "bytedance:seedance@1.5-pro",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
  },
  "video:fruit-v3": {           // currently Vidu Q3 Turbo, 720p + audio
    provider:   "runware",
    generator:  "Vidu Q3 Turbo",
    airTag:     "vidu:4@2",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
  },
  "video:fruit-v4": {           // currently Veo 3.1 Lite + audio
    provider:   "runware",
    generator:  "Veo 3.1 Lite",
    airTag:     "google:veo@3.1-lite",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",
  },

  /**
   * Vidu Q3-Turbo  —  text-to-video + image-to-video, includes audio
   * Resolution costs:
   * 540p  $0.034/s
   * 720p  $0.051/s
   * 1080p $0.068/s
   * Audio is always included (not a user toggle on this model).
   */
  "video:viduq3turbo": {
    provider:   "runware",              // must stay "runware" for job-worker guard
    generator:  "Vidu Q3 Turbo",
    airTag:     "vidu/q3-turbo",        // edge fn appends /text-to-video or /image-to-video
    secret:     "ATLASCLOUD_API_KEY",
    edgeFn:     "/functions/v1/runware-video-atlascloud",

    costPerSecondUSD:     0.034,
    resolutionCostPerSecondUSD: {
      "540p":  0.034,
      "720p":  0.051,
      "1080p": 0.068,
    },
    baseResolution:       "540p",
    retailMultiplier:     2.2,
    baseCreditsPerSecond: 4,            // $0.034 × 2.2 / $0.02 = 3.74 → 4
  },

  /* -------------------------------------------------------
     Vidu Q3 Turbo — direct Runware integration (airTag "vidu:4@2"),
     NOT the Atlas Cloud path above. Used by Clay Rescue V3/V4.
     Audio is always included by this model — measured with 2
     reference (frame) images, 5s clips.
     720p:  $0.17875 / 5s → $0.03575/s (measured)
     1080p: $0.21125 / 5s → $0.04225/s (measured)
     ------------------------------------------------------- */
  "video:viduq3turbo720": {
    provider:   "runware",
    generator:  "Vidu Q3 Turbo",
    airTag:     "vidu:4@2",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    costPerSecondUSD:     0.03575,      // measured, 720p, audio included
    baseResolution:       "720p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 4,            // (0.03575 × 2 / 0.02) = 3.575 → rounds to 4/s → 18 credits per 5s clip
  },

  "video:viduq3turbo1080": {
    provider:   "runware",
    generator:  "Vidu Q3 Turbo",
    airTag:     "vidu:4@2",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    costPerSecondUSD:     0.04225,      // measured, 1080p, audio included
    baseResolution:       "1080p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 4.2,          // (0.04225 × 2 / 0.02) = 4.225/s → 21 credits per 5s clip
  },

  /**
   * MiniMax Hailuo 2.3 Fast — direct Runware integration (airTag "minimax:4@2"),
   * dedicated tool_keys distinct from the shared "video:miniMaxFast" used by
   * the standalone Video Generator (ungated), so plan gating here never
   * touches that tool. No audio support — used only where sound isn't needed
   * and exactly one reference image is used (Micro Camera Animal V3/V4).
   * Measured, 1 ref image, 6s clips:
   * 720p (768x1366):  $0.19/6s → $0.031667/s
   * 1080p (1080x1920): $0.33/6s → $0.055/s
   */
  "video:microcamminimax720": {
    provider:   "runware",
    generator:  "MiniMax Hailuo 2.3 Fast",
    airTag:     "minimax:4@2",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    costPerSecondUSD:     0.031667,
    baseResolution:       "720p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 3.167,
  },

  "video:microcamminimax1080": {
    provider:   "runware",
    generator:  "MiniMax Hailuo 2.3 Fast",
    airTag:     "minimax:4@2",
    secret:     "RUNWARE_API_KEY",
    edgeFn:     "/functions/v1/runware-video",

    costPerSecondUSD:     0.055,
    baseResolution:       "1080p",
    retailMultiplier:     2,
    baseCreditsPerSecond: 5.5,
  },

  /* =======================================================
     PRODUCT PHOTOS (❌ DO NOT TOUCH – WORKING)
     ======================================================= */

  "product-photo": {
    provider: "runware",

    // Pipeline:
    // 1) RMBG v2.0 → clean cut-out
    // 2) FLUX.1 Kontext [max] → composite
    generator: "RMBG v2.0 → FLUX.1 Kontext [max]",

    airTag: "bfl:4@1",
    enhanceAirTag: "runware:110@1",

    secret: "RUNWARE_API_KEY",
    edgeFn: "/functions/v1/runware-product-photo",

    costUSD: 0.081,
    retailUSD: 0.20,
    credits: 12,
    margin: m(0.081, 0.20),
  },




};

/* ======================== HELPERS ======================== */

export const getProviderLink = (key: ToolKey) => KEY_LINKS[key];
