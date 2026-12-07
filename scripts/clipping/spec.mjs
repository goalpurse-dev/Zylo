// CLIPPING STUDIO v2: renders ONE edit spec (supabase/functions/_shared/clipping/spec.js) to a 1080x1920, 30 fps mp4.
// The clip finder's clips and every editor export go through here, so what the editor previews is what comes out.
//   pass 1 (layout)   : the kept ranges of the source, section by section in its layout (fill with optional face
//                       tracking, fit, split, cutout, facecam over gameplay, screenshare) -> base.mkv
//   pass 2 (overlays) : b-roll, the AI hook card (+ optional Kokoro voice), captions (style / size / position /
//                       language / keyword colour), text, emojis, logo, watermark; audio: enhance, hook ducking, music
//                       ducked under the voice, levelled to -14 LUFS
//   pass 3 (optional) : intro + outro
// CPU only (ffmpeg + free Python helpers). Nothing is downloaded: media comes from resolveMedia (the user's uploads).
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { FFMPEG, probe, py, run, levelTo, cutoutPlace, ownGameplayCrop, KOKORO_DIR, FONTS_DIR, WATERMARK_SPEC } from "./render.mjs";
import { buildAss, assColor } from "./captions.mjs";
import { cleanSections, outLength, wordsOut, CAPTION_POSITIONS, OUT } from "../../supabase/functions/_shared/clipping/spec.js";
import { MUSIC_DIR } from "./music.mjs";

const { width: W, height: H, fps: FPS } = OUT;
const ev = (n) => Math.max(2, Math.round(n) - (Math.round(n) % 2));
const f3 = (n) => Number(n).toFixed(3);
const esc = (p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");

// a few words get an emoji above the captions (the editor's "emojis" switch)
const EMOJI = [
  [/^(LOL|LMAO|HAHA+|FUNNY|HILARIOUS|JOKE|LAUGH\w*)$/, "😂"], [/^(DEAD|DIED|DIE|KILLED|RIP)$/, "💀"], [/^(FIRE|INSANE|CRAZY|HOT|LIT)$/, "🔥"],
  [/^(MONEY|DOLLARS?|CASH|RICH|PAID)$/, "💰"], [/^(LOVE|HEART|CUTE)$/, "❤️"], [/^(WIN|WON|WINNER|CLUTCH|GG)$/, "🏆"],
  [/^(ANGRY|MAD|RAGE|HATE|FURIOUS)$/, "😡"], [/^(SCARY|SCARED|AFRAID|TERRIFYING|HORROR)$/, "😱"], [/^(WOW|WHAT|OMG|SHOCKED|NO)$/, "😮"],
  [/^(SECRET|SHH|QUIET)$/, "🤫"], [/^(SMART|GENIUS|BRAIN)$/, "🧠"], [/^(FAST|SPEED|QUICK)$/, "⚡"],
];

/** a window of the source with the given aspect (w/h), centred on (cx, cy), inside the frame */
export function aspectWindow(src, aspect, cx, cy, minW = 0) {
  let w = Math.min(src.width, Math.max(minW, src.height * aspect)), h = w / aspect;
  if (h > src.height) { h = src.height; w = h * aspect; }
  w = ev(w); h = ev(h);
  const x = ev(Math.max(0, Math.min(src.width - w, cx - w / 2))), y = ev(Math.max(0, Math.min(src.height - h, cy - h / 2)));
  return { x: Math.min(x, src.width - w), y: Math.min(y, src.height - h), w, h };
}
/** the part of the frame that isn't the facecam, with the given aspect */
function restWindow(src, box, aspect) {
  const win = aspectWindow(src, aspect, src.width / 2, src.height / 2);
  if (!box) return win;
  const overlap = (x) => Math.max(0, Math.min(x + win.w, box.x + box.w) - Math.max(x, box.x));
  let best = win.x;
  for (let x = 0; x <= src.width - win.w; x += 16) if (overlap(x) < overlap(best) - 8) best = x;
  return { ...win, x: ev(best) };
}

/** a piecewise-linear ffmpeg expression of t through the points [{ t, v }] (simplified to <= 60 points) */
export function pathExpr(points) {
  if (!points.length) return "0";
  let pts = points.slice();
  // drop points that a straight line between their neighbours already explains (within 6 px)
  for (let tol = 6; pts.length > 60; tol *= 1.6) {
    const keep = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = keep.at(-1), b = pts[i + 1], p = pts[i];
      const lin = a.v + ((b.v - a.v) * (p.t - a.t)) / Math.max(1e-6, b.t - a.t);
      if (Math.abs(lin - p.v) > tol) keep.push(p);
    }
    keep.push(pts.at(-1));
    pts = keep;
  }
  if (pts.length === 1) return String(Math.round(pts[0].v));
  let expr = String(Math.round(pts.at(-1).v));
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i], b = pts[i + 1];
    const seg = `${Math.round(a.v)}+(${Math.round(b.v - a.v)})*(t-${a.t.toFixed(2)})/${Math.max(0.01, b.t - a.t).toFixed(2)}`;
    // (the caller wraps the whole expression in single quotes, so plain commas are safe)
    expr = `if(lt(t,${b.t.toFixed(2)}),${i === 0 ? `if(lt(t,${a.t.toFixed(2)}),${Math.round(a.v)},${seg})` : seg},${expr})`;
  }
  return expr;
}

/** text overlays (the editor's Text tool) as one .ass */
function textsAss(texts) {
  const ts = (t) => { const cs = Math.max(0, Math.round(t * 100)); return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`; };
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: T,Inter,72,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,6,2,5,80,190,0,1",
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...texts.map((t) => `Dialogue: 2,${ts(t.s)},${ts(t.e)},T,,0,0,0,,{\\an5\\pos(${Math.round((W - 120) / 2)},${Math.round(t.y * H)})\\fs${Math.round(t.size)}\\c${assColor(t.color) ?? "&H00FFFFFF"}}${t.text.replace(/[{}\\]/g, "")}`),
    "",
  ].join("\n");
}

/**
 * spec: a cleaned spec. sourceFile: the clip's source on disk. resolveMedia(path) -> local file (uploads: logo, b-roll,
 * intro, outro). gameplay: ({ id }) -> { file, start, duration, hasAudio } | null.
 * -> { out, seconds, steps, layouts }
 */
export async function renderSpec({ spec, sourceFile, work, out, resolveMedia = async () => null, gameplay = async () => null, onStep = () => {} }) {
  await mkdir(work, { recursive: true });
  const steps = {};
  const step = async (name, fn) => { onStep(name); const t0 = Date.now(); try { return await fn(); } finally { steps[name] = +((steps[name] ?? 0) + (Date.now() - t0) / 1000).toFixed(1); } };
  const src = await probe(sourceFile);
  const keep = spec.keep.filter((r) => r.s < src.duration).map((r) => ({ s: r.s, e: Math.min(r.e, src.duration) }));
  if (!keep.length) throw new Error("NOTHING_KEPT");
  const len = outLength(keep);
  const box = spec.facecam;
  // sections -> [a, b) in output time, each with its kept source pieces
  const secs = cleanSections(spec.sections, len).map((s, i, all) => ({ ...s, a: s.at, b: all[i + 1]?.at ?? len }));
  for (const s of secs) {
    s.pieces = [];
    let off = 0;
    for (const r of keep) {
      const ra = off, rb = off + (r.e - r.s);
      const a = Math.max(ra, s.a), b = Math.min(rb, s.b);
      if (b - a > 0.02) s.pieces.push({ s: r.s + (a - ra), e: r.s + (b - ra) });
      off = rb;
    }
    // a layout that needs the facecam falls back when there is none
    if (!box && ["split", "cutout", "gameplay", "screen"].includes(s.layout)) s.layout = s.layout === "screen" ? "fit" : "fill";
  }
  const used = secs.filter((s) => s.pieces.length);

  // ---- face tracking for Fill (one pass over the kept ranges, 2 samples a second)
  let track = null;
  if (spec.track && used.some((s) => s.layout === "fill")) {
    const rf = join(work, "track-ranges.json");
    await writeFile(rf, JSON.stringify(keep.map((r) => [r.s, r.e])));
    track = await step("track", () => py("track.py", [sourceFile, rf, 0.5])).catch(() => null);
    if (track && !track.found) track = null;
  }

  // ---- pass 1: layouts
  const inputs = ["-i", sourceFile];
  const nIn = () => inputs.filter((x) => x === "-i").length;
  const F = [];
  const pieces = used.flatMap((s) => s.pieces);
  F.push(`[0:v]split=${pieces.length}${pieces.map((_, i) => `[pv${i}]`).join("")}`);
  if (src.hasAudio) F.push(`[0:a]asplit=${pieces.length}${pieces.map((_, i) => `[pa${i}]`).join("")}`);
  let gp = null;
  const gpSecs = used.filter((s) => s.layout === "gameplay");
  if (gpSecs.length) {
    gp = await gameplay(spec.gameplay ?? { id: "random" }, len);
    if (!gp?.file) for (const s of gpSecs) s.layout = "split";
    else {
      inputs.push("-stream_loop", "-1", "-ss", f3(gp.start ?? 0), "-t", f3(len + 1), "-i", gp.file);
      gp.idx = nIn() - 1;
      F.push(`[${gp.idx}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS},split=${gpSecs.length}${gpSecs.map((_, i) => `[gp${i}]`).join("")}`);
    }
  }
  let pi = 0, gpi = 0;
  const labels = [];
  for (const [si, s] of used.entries()) {
    const ids = s.pieces.map(() => pi++);
    ids.forEach((id, k) => {
      const p = s.pieces[k];
      F.push(`[pv${id}]trim=start=${f3(p.s)}:end=${f3(p.e)},setpts=PTS-STARTPTS[v${id}]`);
      F.push(src.hasAudio
        ? `[pa${id}]atrim=start=${f3(p.s)}:end=${f3(p.e)},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[a${id}]`
        : `anullsrc=r=48000:cl=stereo,atrim=duration=${f3(p.e - p.s)}[a${id}]`);
    });
    const sv = `[sv${si}]`, sa = `[sa${si}]`;
    F.push(`${ids.map((id) => `[v${id}][a${id}]`).join("")}concat=n=${ids.length}:v=1:a=1${sv}${sa}`);
    const lv = `[lv${si}]`;
    const tail = `setsar=1,fps=${FPS},format=yuv420p${lv}`;
    const L = s.layout;
    if (L === "fill") {
      const win = aspectWindow(src, W / H, src.width / 2, src.height / 2);
      let xExpr = String(win.x), yExpr = String(win.y);
      if (track) {
        // the tracked centre at this section's output times -> the crop's left edge
        const pts = [];
        let off = 0;
        for (const p of s.pieces) {
          for (const q of track.points) if (q.t >= p.s - 0.01 && q.t <= p.e + 0.01) pts.push({ t: off + (q.t - p.s), v: Math.max(0, Math.min(src.width - win.w, q.cx - win.w / 2)) });
          off += p.e - p.s;
        }
        if (pts.length > 1 && win.w < src.width) xExpr = `'${pathExpr(pts)}'`;
      }
      F.push(`${sv}crop=${win.w}:${win.h}:${xExpr}:${yExpr},scale=${W}:${H}:flags=lanczos,${tail}`);
    } else if (L === "fit") {
      F.push(`${sv}split[fa${si}][fb${si}]`);
      F.push(`[fa${si}]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=40,eq=brightness=-0.12[fbg${si}]`);
      F.push(`[fb${si}]scale=${W}:-2:flags=lanczos[ffg${si}]`);
      F.push(`[fbg${si}][ffg${si}]overlay=0:(H-h)/2,${tail}`);
    } else if (L === "split") {
      const topH = 768, botH = H - topH;
      const cam = aspectWindow(src, W / topH, box.x + box.w / 2, box.y + box.h / 2, box.w);
      const rest = restWindow(src, box, W / botH);
      F.push(`${sv}split[ta${si}][tb${si}]`);
      F.push(`[ta${si}]crop=${cam.w}:${cam.h}:${cam.x}:${cam.y},scale=${W}:${topH}:flags=lanczos,setsar=1[top${si}]`);
      F.push(`[tb${si}]crop=${rest.w}:${rest.h}:${rest.x}:${rest.y},scale=${W}:${botH}:flags=lanczos,setsar=1[bot${si}]`);
      F.push(`[top${si}][bot${si}]vstack=inputs=2,drawbox=x=0:y=${topH - 3}:w=${W}:h=6:color=black@0.9:t=fill,${tail}`);
    } else if (L === "cutout") {
      const place = cutoutPlace(box, "bottom");
      const masks = [];
      for (const p of s.pieces) {
        const m = join(work, `mask-${si}-${masks.length}.mp4`);
        await step("matte", () => py("matte.py", [sourceFile, p.s, p.e - p.s, box.x, box.y, box.w, box.h, place.w, place.h, m, FFMPEG]));
        inputs.push("-i", m);
        masks.push(nIn() - 1);
      }
      const c = ownGameplayCrop(src, box);
      F.push(`${sv}split[ca${si}][cb${si}]`);
      F.push(`[ca${si}]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${W}:${H}:flags=lanczos,setsar=1[cbg${si}]`);
      F.push(`[cb${si}]crop=${box.w}:${box.h}:${box.x}:${box.y},scale=${place.w}:${place.h}:flags=lanczos,format=rgba[cam${si}]`);
      F.push(`${masks.map((m) => `[${m}:v]`).join("")}concat=n=${masks.length}:v=1:a=0,format=gray,scale=${place.w}:${place.h},setpts=PTS-STARTPTS,split[m1${si}][m2${si}]`);
      F.push(`[cam${si}][m1${si}]alphamerge[cut${si}]`);
      F.push(`[m2${si}]gblur=sigma=14,lutyuv=y=val*0.45[sm${si}]`);
      F.push(`color=c=black:s=${place.w}x${place.h}:r=${FPS}:d=${f3(s.b - s.a + 1)},format=rgba[blk${si}]`);
      F.push(`[blk${si}][sm${si}]alphamerge[sh${si}]`);
      F.push(`[cbg${si}][sh${si}]overlay=${place.x + 10}:${place.y + 16}:shortest=1[cb1${si}]`);
      F.push(`[cb1${si}][cut${si}]overlay=${place.x}:${place.y}:shortest=1,${tail}`);
    } else if (L === "gameplay") {
      const g = `[gp${gpi++}]`;
      const cw = 860, ch = Math.min(720, ev((cw * box.h) / box.w));
      F.push(`${g}trim=start=${f3(s.a)}:end=${f3(s.b)},setpts=PTS-STARTPTS[gbg${si}]`);
      F.push(`${sv}crop=${box.w}:${box.h}:${box.x}:${box.y},scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},pad=${cw + 12}:${ch + 12}:6:6:white[gcam${si}]`);
      F.push(`[gbg${si}][gcam${si}]overlay=(W-w)/2:200:shortest=1,${tail}`);
    } else { // screen
      F.push(`${sv}split=3[sa${si}x][sb${si}x][sc${si}x]`);
      F.push(`[sa${si}x]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=40,eq=brightness=-0.2[sbg${si}]`);
      F.push(`[sb${si}x]scale=${W}:-2:flags=lanczos[sscr${si}]`);
      const camW = 760, camH = Math.min(760, ev((camW * box.h) / box.w));
      F.push(`[sc${si}x]crop=${box.w}:${box.h}:${box.x}:${box.y},scale=${camW}:${camH}:force_original_aspect_ratio=increase,crop=${camW}:${camH}[scam${si}]`);
      const scrH = ev((W * src.height) / src.width);
      F.push(`[sbg${si}][sscr${si}]overlay=0:260[ss1${si}]`);
      F.push(`[ss1${si}][scam${si}]overlay=(W-w)/2:${260 + scrH + 50},${tail}`);
    }
    labels.push(lv, sa);
  }
  F.push(`${labels.join("")}concat=n=${used.length}:v=1:a=1[bv][ba]`);
  const base = join(work, "base.mkv");
  await step("layout", () => run(FFMPEG, ["-v", "error", "-y", ...inputs, "-filter_complex", F.join(";"), "-map", "[bv]", "-map", "[ba]",
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "15", "-c:a", "pcm_s16le", "-t", f3(len), base]));

  // ---- pass 2: overlays + audio
  const in2 = ["-i", base];
  const n2 = () => in2.filter((x) => x === "-i").length;
  const G = [];
  let v = "[0:v]";
  // b-roll (the user's uploads, or a Quick Generate result saved as an upload)
  for (const [i, b] of spec.broll.entries()) {
    const file = await resolveMedia(b.path);
    if (!file) continue;
    const d = b.e - b.s;
    if (b.kind === "image") in2.push("-loop", "1", "-t", f3(d), "-i", file); else in2.push("-t", f3(d), "-i", file);
    const bh = b.fit === "top" ? 960 : H;
    G.push(`[${n2() - 1}:v]scale=${W}:${bh}:force_original_aspect_ratio=increase,crop=${W}:${bh},setsar=1,fps=${FPS},format=yuv420p,setpts=PTS-STARTPTS+${f3(b.s)}/TB[br${i}]`);
    G.push(`${v}[br${i}]overlay=0:0:enable='between(t,${f3(b.s)},${f3(b.e)})':eof_action=pass[vb${i}]`);
    v = `[vb${i}]`;
  }
  // the AI hook: a title card over the first seconds (+ the hook read by Kokoro, the clip's sound ducks under it)
  let hookVoice = null, hookSecs = 0;
  if (spec.hook.on) {
    hookSecs = spec.hook.seconds;
    if (spec.hook.voice) {
      const wav = join(work, "hook.wav"), j = join(work, "hook.json");
      await writeFile(j, JSON.stringify({ sentences: [spec.hook.text], voice: spec.hook.voice, speed: 1.1, max_seconds: 6, out: wav }));
      const r = await step("hook", () => py("voice.py", [j, KOKORO_DIR])).catch(() => null);
      if (r?.seconds) { hookVoice = wav; hookSecs = Math.min(6, Math.max(hookSecs, r.seconds + 0.35)); }
    }
    hookSecs = Math.min(hookSecs, len);
    const png = join(work, "hook.png");
    await step("hook", () => py("art.py", ["hook", spec.hook.text, png]));
    in2.push("-loop", "1", "-t", f3(hookSecs), "-i", png);
    G.push(`[${n2() - 1}:v]format=rgba,fade=in:st=0:d=0.18:alpha=1,fade=out:st=${f3(Math.max(0, hookSecs - 0.3))}:d=0.3:alpha=1[hk]`);
    G.push(`${v}[hk]overlay=(W-w)/2-40:${spec.watermark ? 520 : 300}:eof_action=pass[vh]`); // under the free badge (y 390)
    v = "[vh]";
  }
  // captions (+ a translated set when the page asks for English and the clip isn't in English)
  let words = wordsOut(spec.words, keep);
  if (spec.captions.on && spec.captions.lang === "en" && spec.language && spec.language !== "en") {
    const a = keep[0].s, b = keep.at(-1).e, f = join(work, "words-en.json");
    await step("translate", () => py("transcribe.py", [sourceFile, f, "small", a, b - a, "translate", spec.language]));
    const tr = JSON.parse(await readFile(f, "utf8"));
    words = wordsOut(tr.words.map((w) => ({ ...w, s: w.s + a, e: w.e + a })), keep);
  }
  const assFiles = [];
  const capY = CAPTION_POSITIONS.find((p) => p.id === spec.captions.position)?.y ?? 1330;
  if (spec.captions.on && words.length) {
    const f = join(work, "captions.ass");
    await writeFile(f, buildAss(words, { style: spec.captions.style, y: capY, end: len, scale: spec.captions.size, keywords: spec.captions.keywords, keywordColor: assColor(spec.captions.keywordColor) ?? undefined }));
    assFiles.push(f);
  }
  if (spec.texts.length) { const f = join(work, "texts.ass"); await writeFile(f, textsAss(spec.texts)); assFiles.push(f); }
  assFiles.forEach((f, i) => { G.push(`${v}subtitles='${esc(f)}':fontsdir='${esc(FONTS_DIR)}'[vs${i}]`); v = `[vs${i}]`; });
  // emojis above the captions
  if (spec.captions.on && spec.captions.emojis) {
    let last = -9, n = 0;
    for (const w of words) {
      const hit = EMOJI.find(([re]) => re.test(String(w.w).toUpperCase().replace(/[^A-Z]/g, "")));
      if (!hit || w.s - last < 2.2 || n >= 10) continue;
      const png = join(work, `emoji-${n}.png`);
      const r = await py("art.py", ["emoji", hit[1], png]).catch(() => null);
      if (!r?.out) break;
      in2.push("-loop", "1", "-t", f3(len), "-i", png);
      const s0 = w.s, s1 = Math.min(len, w.s + 1.3);
      G.push(`${v}[${n2() - 1}:v]overlay=(W-w)/2-60:${Math.max(120, Math.round(Math.min(capY, 1330) - 260))}:enable='between(t,${f3(s0)},${f3(s1)})'[ve${n}]`);
      v = `[ve${n}]`; last = w.s; n++;
    }
  }
  // logo
  if (spec.logo) {
    const file = await resolveMedia(spec.logo.path);
    if (file) {
      in2.push("-loop", "1", "-t", f3(len), "-i", file);
      const pos = { tl: "60:180", tr: "W-w-200:180", bl: "60:H-h-420", br: "W-w-200:H-h-420" }[spec.logo.corner];
      G.push(`[${n2() - 1}:v]scale=170:-1,format=rgba[lg]`);
      G.push(`${v}[lg]overlay=${pos}[vl]`);
      v = "[vl]";
    }
  }
  if (spec.watermark && existsSync(WATERMARK_SPEC.file)) {
    in2.push("-i", WATERMARK_SPEC.file);
    G.push(`[${n2() - 1}:v]scale=${WATERMARK_SPEC.width}:-1,format=rgba[wm]`);
    G.push(`${v}[wm]overlay=${WATERMARK_SPEC.x}:${WATERMARK_SPEC.y}[vw]`);
    v = "[vw]";
  }
  G.push(`${v}format=yuv420p[vout]`);
  // audio: the clip (enhanced?), ducked under the hook voice, music ducked under all speech, levelled
  let a = "[0:a]";
  if (spec.enhance) { G.push(`${a}highpass=f=80,afftdn=nf=-25,acompressor=threshold=0.08:ratio=3:attack=10:release=200,dynaudnorm=f=200:g=11[aen]`); a = "[aen]"; }
  if (hookVoice) {
    in2.push("-i", hookVoice);
    G.push(`${a}volume=0.25:enable='lt(t,${f3(hookSecs)})'[aduck]`);
    G.push(`[${n2() - 1}:a]aresample=48000,aformat=channel_layouts=stereo[hv]`);
    G.push(`[aduck][hv]amix=inputs=2:duration=first:normalize=0[avox]`);
    a = "[avox]";
  }
  if (spec.music.id && existsSync(join(MUSIC_DIR, `${spec.music.id}.m4a`)) && spec.music.volume > 0) {
    in2.push("-stream_loop", "-1", "-i", join(MUSIC_DIR, `${spec.music.id}.m4a`));
    G.push(`${a}asplit=2[am][akey]`);
    G.push(`[${n2() - 1}:a]atrim=duration=${f3(len)},aresample=48000,aformat=channel_layouts=stereo,volume=${(spec.music.volume / 100).toFixed(2)}[mus]`);
    G.push(`[mus][akey]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[mduck]`);
    G.push(`[am][mduck]amix=inputs=2:duration=first:normalize=0[amix]`);
    a = "[amix]";
  }
  G.push(`${a}loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]`);
  const hasEnds = spec.intro || spec.outro;
  const main = hasEnds ? join(work, "main.mp4") : out;
  await mkdir(join(main, ".."), { recursive: true });
  await step("encode", () => run(FFMPEG, ["-v", "error", "-y", ...in2, "-filter_complex", G.join(";"), "-map", "[vout]", "-map", "[aout]",
    "-t", f3(len), "-r", String(FPS), "-c:v", "libx264", "-preset", process.env.CLIP_X264_PRESET ?? "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", main]));

  // ---- pass 3: intro / outro
  let seconds = len;
  if (hasEnds) {
    const parts = [];
    for (const m of [spec.intro, { main: true }, spec.outro]) {
      if (!m) continue;
      const file = m.main ? main : await resolveMedia(m.path);
      if (!file) continue;
      const p = await probe(file);
      parts.push({ file, hasAudio: p.hasAudio, duration: Math.min(m.main ? len : 10, p.duration) });
    }
    const in3 = [], K = [];
    parts.forEach((p, i) => {
      in3.push("-t", f3(p.duration), "-i", p.file);
      K.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS},format=yuv420p[cv${i}]`);
      K.push(p.hasAudio ? `[${i}:a]aresample=48000,aformat=channel_layouts=stereo[ca${i}]` : `anullsrc=r=48000:cl=stereo,atrim=duration=${f3(p.duration)}[ca${i}]`);
    });
    K.push(`${parts.map((_, i) => `[cv${i}][ca${i}]`).join("")}concat=n=${parts.length}:v=1:a=1[v][a]`);
    await step("encode", () => run(FFMPEG, ["-v", "error", "-y", ...in3, "-filter_complex", K.join(";"), "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out]));
    seconds = parts.reduce((x, p) => x + p.duration, 0);
  }
  await levelTo(out, -14);
  return { out, seconds: +seconds.toFixed(2), steps, layouts: used.map((s) => s.layout), tracked: !!track };
}
