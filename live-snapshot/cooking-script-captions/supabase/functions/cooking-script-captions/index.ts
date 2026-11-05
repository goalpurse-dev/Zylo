// cooking-script-captions/index.ts
// AI watches the actual scene images from the generated video, then writes a
// second-by-second voiceover script grounded in what's literally on screen.
// POST { dish, durationSec, scenes: [{index, imageUrl}], clips: [{index, videoUrl}] }
// Returns { script, segments: [{text, start, end}], words: [{word, start, end}] }

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info",
  "content-type": "application/json",
};

// 5 clips × 2 scenes each — the image pairs that were animated into clips
const CLIP_PAIRS  = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]];
const SCENE_LABELS = [
  "Chef Dish Preview",
  "Ingredients Ready",
  "Prep & Slice",
  "Add to Bowl",
  "Season & Mix",
  "Start Cooking",
  "Cook Through",
  "Finish & Plate",
  "Chef Presents",
  "Matching Dish Close-Up",
];

type SceneCtx = { index?: number; imageUrl?: string | null };
type ClipCtx  = { index?: number; videoUrl?: string | null };
type ClipPrompt = { index: number; prompt: string };

const WORDS_PER_SECOND = 2.65;

function buildClipAlignedTimings(clipTexts: string[], durationSec: number, captionSize = 5) {
  const clipDuration = durationSec / clipTexts.length;
  const words: { word: string; start: number; end: number }[] = [];
  const segments: { text: string; start: number; end: number }[] = [];
  const clipSegments: { clip: number; text: string; start: number; end: number }[] = [];

  clipTexts.forEach((text, clipIndex) => {
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    const clipStart = clipIndex * clipDuration;
    const clipEnd = (clipIndex + 1) * clipDuration;
    const spokenStart = clipStart + 0.08;
    const spokenEnd = clipEnd - 0.08;
    const secondsPerWord = (spokenEnd - spokenStart) / Math.max(tokens.length, 1);
    const clipWords = tokens.map((word, wordIndex) => ({
      word,
      start: parseFloat((spokenStart + wordIndex * secondsPerWord).toFixed(2)),
      end: parseFloat((spokenStart + (wordIndex + 1) * secondsPerWord).toFixed(2)),
    }));
    words.push(...clipWords);
    clipSegments.push({ clip: clipIndex + 1, text, start: clipStart, end: clipEnd });

    for (let i = 0; i < clipWords.length; i += captionSize) {
      const chunk = clipWords.slice(i, i + captionSize);
      segments.push({
        text: chunk.map(item => item.word).join(" "),
        start: chunk[0].start,
        end: chunk[chunk.length - 1].end,
      });
    }
  });

  return { words, segments, clipSegments };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST")   return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: CORS });

  let body: { generationId?: string; dish?: string; durationSec?: number; scenes?: SceneCtx[]; clips?: ClipCtx[]; clipPrompts?: ClipPrompt[] } = {};
  try { body = await req.json(); } catch {}

  const generationId = String(body.generationId ?? "").trim();
  if (!generationId) return new Response(JSON.stringify({ error: "Missing generationId" }), { status: 400, headers: CORS });
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get("authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { error: reserveError } = await supabase.rpc("reserve_cooking_service_request", {
    p_generation_id: generationId,
    p_kind: "script",
  });
  if (reserveError) {
    const limited = String(reserveError.message ?? "").includes("SERVICE_LIMIT_REACHED");
    return new Response(JSON.stringify({ error: limited ? "Script regeneration limit reached for this creation" : "Creation access denied" }), { status: limited ? 429 : 403, headers: CORS });
  }

  const dish        = String(body.dish ?? "crispy chicken").slice(0, 80);
  const durationSec = Number(body.durationSec ?? 30);
  const targetWords = Math.round(durationSec * WORDS_PER_SECOND);
  const scenes      = Array.isArray(body.scenes) ? body.scenes : [];
  const clipPrompts = Array.isArray(body.clipPrompts) ? body.clipPrompts : [];

  // Collect image URLs in scene order — only include frames that exist
  const imagesByIndex = new Map<number, string>();
  for (const s of scenes) {
    const idx = Number(s.index ?? -1);
    if (idx >= 0 && s.imageUrl) imagesByIndex.set(idx, s.imageUrl);
  }
  const hasImages = imagesByIndex.size > 0;

  // Build the vision message content — text brief + one image per scene
  type ContentPart =
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string; detail: "low" } };

  const userContent: ContentPart[] = [];

  // Opening instructions
  userContent.push({
    type: "text",
    text: [
      `You are a viral chef teaching viewers how to make "${dish}" at home.`,
      `The video is ${durationSec} seconds — five 6-second clips played back-to-back.`,
      hasImages
        ? `Below are the ${imagesByIndex.size} scene frames in order. Each pair of frames = one 6-second clip.`
        : `Write based on the dish name and clip descriptions below.`,
      ``,
      `CLIP TIMELINE:`,
      ...CLIP_PAIRS.map(([a, b], i) =>
        `• Clip ${i + 1} (${i * 6}s–${(i + 1) * 6}s): ${SCENE_LABELS[a] ?? "shot"} → ${SCENE_LABELS[b] ?? "shot"}`
      ),
      ``,
      `TASK: Write exactly five separate voiceover lines, one for each six-second clip, totaling about ${targetWords} words. It must sound like a chef actively teaching the viewer, not an announcer describing food footage.`,
      `RULES:`,
      `• Each clip line must contain 13–17 spoken words so it fits its own six-second window`,
      `• A line may ONLY mention an action visible between that clip's opening and closing frames`,
      `• Clip 1 is the finished-dish hook followed by the ingredient setup`,
      `• Clip 2 must teach the visible prep and the transfer into the bowl; do not claim mixing or cooking yet`,
      `• Clip 3 must teach the visible seasoning/mixing and transfer into the cooking vessel`,
      `• Clip 4 must teach the visible cooking and finish/assembly; mention toppings only if they are visible`,
      `• Clip 5 is the matching finished-dish payoff and may end with one short save/follow CTA`,
      `• Visual timing overrides general recipe knowledge. If an oven, pan, grill, bowl, ingredient or action is not visible in that clip, do not mention it in that clip`,
      `CHEF TUTORIAL STYLE: Clip 1 must begin exactly with "Here's how to make ${dish}." Use the rest of that line to introduce the visible ingredient setup, then give direct instructions in exact on-screen order.`,
      `Use practical words such as first, then, add, mix, cook and finish with. Include a useful time or temperature only when standard for ${dish}.`,
      `Never narrate the camera, colors, steam, beauty shot, chef pose, presentation or transitions. Never jump between frying, baking, grilling and wok cooking.`,
      `Do not use empty hype such as "flavor explosion," "golden perfection," "watch it sizzle," or adjective-only fragments. Use complete conversational sentences.`,
      `Only the last short sentence may be a CTA, for example: "Save this recipe and try it tonight."`,
      ...(clipPrompts.length > 0 ? [
        ``,
        `RECIPE ACTION CONTEXT (align spoken instructions to these actions, but do not narrate camera direction):`,
        ...clipPrompts.slice(0, 5).map(cp =>
          `Clip ${cp.index + 1}: ${String(cp.prompt).slice(0, 300)}`
        ),
      ] : []),
    ].join("\n"),
  });

  // Inject scene images if available — "low" detail keeps token cost low (~85 tokens each)
  if (hasImages) {
    for (let sceneIdx = 0; sceneIdx < 10; sceneIdx++) {
      const url = imagesByIndex.get(sceneIdx);
      if (!url) continue;
      const clipNum = Math.floor(sceneIdx / 2) + 1;
      const position = sceneIdx % 2 === 0 ? "opening frame" : "closing frame";
      userContent.push({ type: "text", text: `Clip ${clipNum} ${position} — ${SCENE_LABELS[sceneIdx]}:` });
      userContent.push({ type: "image_url", image_url: { url, detail: "low" } });
    }
    userContent.push({ type: "text", text: "Return the five clip-aligned voiceover lines now:" });
  }

  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
      // gpt-4o for vision (sees the actual frames) — falls back gracefully if no images
      model: hasImages ? "gpt-4o" : "gpt-4o-mini",
      messages: [{ role: "user", content: hasImages ? userContent : userContent[0].text }],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "clip_aligned_cooking_voiceover",
          strict: true,
          schema: {
            type: "object",
            properties: {
              clips: {
                type: "array",
                minItems: 5,
                maxItems: 5,
                items: {
                  type: "object",
                  properties: {
                    clip: { type: "integer" },
                    text: { type: "string" },
                  },
                  required: ["clip", "text"],
                  additionalProperties: false,
                },
              },
            },
            required: ["clips"],
            additionalProperties: false,
          },
        },
      },
      max_tokens: 350,
      temperature: 0.55,
      }),
    });
  } catch (error) {
    await admin.rpc("release_cooking_service_request", { p_generation_id: generationId, p_kind: "script" });
    console.error("[cooking-captions] OpenAI request failed:", error);
    return new Response(JSON.stringify({ error: "Script generation failed" }), { status: 502, headers: CORS });
  }

  if (!res.ok) {
    await admin.rpc("release_cooking_service_request", { p_generation_id: generationId, p_kind: "script" });
    const text = await res.text().catch(() => "");
    console.error("[cooking-captions] OpenAI error:", res.status, text.slice(0, 300));
    return new Response(JSON.stringify({ error: "Script generation failed" }), { status: 502, headers: CORS });
  }

  const json = await res.json();
  const content = String(json.choices?.[0]?.message?.content ?? "").trim();
  let clipTexts: string[] = [];
  try {
    const parsed = JSON.parse(content);
    clipTexts = Array.isArray(parsed?.clips)
      ? parsed.clips.slice(0, 5).map((item: { text?: unknown }) => String(item?.text ?? "").trim()).filter(Boolean)
      : [];
  } catch (error) {
    console.error("[cooking-captions] invalid structured response:", error, content.slice(0, 300));
  }

  if (clipTexts.length !== 5) {
    await admin.rpc("release_cooking_service_request", { p_generation_id: generationId, p_kind: "script" });
    return new Response(JSON.stringify({ error: "Empty script returned" }), { status: 500, headers: CORS });
  }

  const script = clipTexts.join(" ");
  const { words, segments, clipSegments } = buildClipAlignedTimings(clipTexts, durationSec);

  return new Response(JSON.stringify({ script, words, segments, clipSegments }), { status: 200, headers: CORS });
});
