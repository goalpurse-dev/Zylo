// Remake renderer: a timeline of scenes drawn in the DOM as a pure function of time, filmed by film.mjs one frame at a
// time (no CSS animations, so every frame is exact). The look follows the owner's reference videos (2026-11-10): a
// charcoal stage, a bold headline that comes in word by word with one italic serif word in colour, cards that pop in
// with a spring, a tilted wall of clips, app tiles, crossed-out tools and a chat box that types and answers.
//   window.load(timeline) once, then await window.renderAt(t) per frame.
const stage = document.getElementById("stage");
let TL = null;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, x) => a + (b - a) * x;
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const back = (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const file = (p) => `/file?p=${encodeURIComponent(p)}`;

// a clip's frame at local time lt (loops); clips: { name: { dir, fps, count } }
function frameSrc(name, lt, offset = 0) {
  const c = TL.clips[name];
  if (!c) return "";
  const i = Math.floor(Math.max(0, lt + offset) * c.fps) % c.count;
  return file(`${c.dir}/${String(i + 1).padStart(5, "0")}.jpg`);
}

/** The headline: words come in one after another (rise, unblur); `em` words in the italic serif, in colour. */
function headline(h, lt, theme) {
  if (!h) return "";
  const words = h.text.split(" ");
  const em = new Set((h.em ?? []).map((w) => w.toLowerCase()));
  const color = h.color ?? (theme === "light" ? "#2f5bff" : "#6aa0ff");
  const per = h.per ?? 0.09, delay = h.delay ?? 0.05;
  const html = words.map((w, i) => {
    const x = easeOut((lt - delay - i * per) / 0.32);
    const isEm = em.has(w.toLowerCase().replace(/[^a-z0-9.]/g, ""));
    const style = `opacity:${x};transform:translateY(${(1 - x) * 18}px);filter:blur(${(1 - x) * 8}px);${isEm ? `color:${color}` : ""}`;
    return `<span class="w${isEm ? " em" : ""}" style="${style}">${esc(w)}</span>`;
  }).join("");
  return `<div class="headline" style="color:${theme === "light" ? "#111" : "#f4f4f2"}">${html}</div>`;
}

// a vertical clip card that pops in (spring) at `at` seconds into the scene
function card({ x, y, w, clip, lt, at = 0, label = null, offset = 0, rot = 0, z = 1 }) {
  const p = back((lt - at) / 0.45), o = clamp((lt - at) / 0.15);
  const h = Math.round(w * 16 / 9);
  const pill = label ? `<div class="pill" style="left:${w / 2}px;top:${h + 14}px;opacity:${o}">${esc(label)}</div>` : "";
  return `<div class="card" style="left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;opacity:${o};transform:scale(${lerp(0.55, 1, p)}) rotate(${rot}deg);z-index:${z};overflow:visible">
    <div style="width:100%;height:100%;border-radius:16px;overflow:hidden"><img src="${frameSrc(clip, Math.max(0, lt - at), offset)}"></div>${pill}</div>`;
}

// the orange burst tile (a nod to Claude's mark, drawn here) and our own tiles
function burst(size, color = "#fff") {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 + (i % 2 ? 0.12 : 0), len = i % 3 === 0 ? 0.46 : i % 3 === 1 ? 0.36 : 0.41;
    return `<line x1="50" y1="50" x2="${50 + Math.cos(a) * len * 100}" y2="${50 + Math.sin(a) * len * 100}" stroke="${color}" stroke-width="7.5" stroke-linecap="round"/>`;
  }).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100">${rays}</svg>`;
}
function tileHTML(kind) {
  if (kind === "claude") return { bg: "#d9774f", inner: burst(120) };
  if (kind === "zyvo") return { bg: "#ffffff", inner: `<img src="${file(TL.logo)}" style="width:150px;height:150px;object-fit:contain">` };
  if (kind === "cube") return { bg: "#ffffff", inner: `<svg width="110" height="110" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>` };
  return { bg: "#fff", inner: "" };
}

const SCENES = {
  // three (or more) vertical clips side by side, popping in one after another
  cards(s, lt) {
    const n = s.clips.length, w = s.w ?? 330, gap = s.gap ?? 40, total = n * w + (n - 1) * gap;
    const y = s.y ?? 600;
    // (offsets start past the videos' own title card in their first seconds)
    const cards = s.clips.map((clip, i) => card({ x: 960 - total / 2 + w / 2 + i * (w + gap), y, w, clip, lt, at: (s.stagger ?? 0.18) * i, label: s.labels?.[i], offset: 4 + i * 1.7 })).join("");
    return { bg: s.bg ?? "dark", html: cards };
  },
  // the tilted wall of many clips, rows sliding in turn
  wall(s, lt) {
    const rows = s.rows ?? 3, w = 250, h = Math.round(w * 16 / 9), gap = 34;
    let html = "";
    for (let r = 0; r < rows; r++) {
      const dir = r % 2 ? 1 : -1, shift = dir * lt * (s.speed ?? 38);
      for (let i = -2; i < 10; i++) {
        const clip = s.clips[(i + r * 3 + 40) % s.clips.length];
        const x = i * (w + gap) + shift + (r % 2 ? 120 : 0);
        const at = 0.05 * ((i + 2) + r);
        const p = back((lt - at) / 0.5), o = clamp((lt - at) / 0.2);
        html += `<div class="card" style="left:${x}px;top:${r * (h + gap) - 160}px;width:${w}px;height:${h}px;opacity:${o};transform:scale(${lerp(0.7, 1, p)})"><img src="${frameSrc(clip, lt, 4 + i * 0.9 + r)}"></div>`;
      }
    }
    const tilt = `transform:perspective(1600px) rotateX(${s.tiltX ?? 22}deg) rotateZ(${s.tiltZ ?? -8}deg) scale(${lerp(1.05, 1.12, easeInOut(lt / (s.dur ?? 4)))}); transform-origin:50% 40%;`;
    const blur = s.blur ? `filter:blur(${s.blur}px) brightness(.55);` : "";
    return { bg: "dark", html: `<div class="layer" style="${tilt}${blur}top:180px">${html}</div><div class="layer" style="background:radial-gradient(ellipse 75% 70% at 50% 55%,transparent 40%,rgba(18,18,19,.92) 100%)"></div>` };
  },
  // app tiles that pop in with a "+" between them, over a blurred wall
  tiles(s, lt) {
    const back = s.wall ? SCENES.wall({ ...s, blur: 7 }, lt + 3).html : "";
    const n = s.tiles.length, gap = 300, total = (n - 1) * gap;
    let html = "";
    s.tiles.forEach((t, i) => {
      const at = t.at ?? i * 0.5, p = back_((lt - at) / 0.5), o = clamp((lt - at) / 0.15);
      const { bg, inner } = tileHTML(t.kind);
      const x = 960 - total / 2 + i * gap, y = s.y ?? 560;
      html += `<div class="tile" style="left:${x - 95}px;top:${y - 95}px;background:${bg};opacity:${o};transform:scale(${lerp(0.4, 1, p)})">${inner}</div>`;
      if (t.label) html += `<div class="pill" style="left:${x}px;top:${y + 118}px;opacity:${o};font-size:20px">${t.dot ? `<span style="color:${t.dot}">●</span> ` : ""}${esc(t.label)}</div>`;
      if (i > 0) { const po = clamp((lt - at + 0.15) / 0.2); html += `<div style="position:absolute;left:${x - gap / 2 - 20}px;top:${y - 34}px;font:300 64px Inter;color:#d8d8d8;opacity:${po}">+</div>`; }
    });
    return { bg: "dark", html: back + html };
  },
  // a tool window that gets a red X drawn over it ("No animation programs")
  crossed(s, lt) {
    const p = back(lt / 0.5), o = clamp(lt / 0.15), xw = 720, xh = 430, x0 = 960 - xw / 2, y0 = 560 - xh / 2;
    const d = easeOut((lt - (s.xAt ?? 0.7)) / 0.35), d2 = easeOut((lt - (s.xAt ?? 0.7) - 0.25) / 0.35);
    const body = s.icon === "video"
      ? `<div style="position:absolute;inset:34px 0 0;background:linear-gradient(135deg,#1c1c3a,#3a2a5e 60%,#c9785a);display:grid;place-items:center"><div style="width:84px;height:84px;border-radius:50%;background:rgba(255,255,255,.18);display:grid;place-items:center;color:#fff;font-size:34px">▶</div></div>`
      : `<div style="position:absolute;inset:34px 0 0;background:#f2f2f2"><div style="position:absolute;left:24px;top:24px;right:200px;bottom:90px;background:#e2e2e2;border-radius:8px"></div><div style="position:absolute;right:24px;top:24px;width:150px;bottom:90px;background:#e8e8e8;border-radius:8px"></div><div style="position:absolute;left:24px;right:24px;bottom:24px;height:46px;background:#e5e5e5;border-radius:8px"></div></div>`;
    const line = (x1, y1, x2, y2, q) => `<line x1="${x1}" y1="${y1}" x2="${lerp(x1, x2, q)}" y2="${lerp(y1, y2, q)}" stroke="#ef3b3b" stroke-width="12" stroke-linecap="round"/>`;
    return { bg: "dark", html: `<div class="window" style="left:${x0}px;top:${y0}px;width:${xw}px;height:${xh}px;opacity:${o};transform:scale(${lerp(0.6, 1, p)})"><div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>${body}</div>
      <svg class="draw" style="left:0;top:0" width="1920" height="1080">${d > 0 ? line(x0 + 30, y0 + 30, x0 + xw - 30, y0 + xh - 30, d) : ""}${d2 > 0 ? line(x0 + xw - 30, y0 + 30, x0 + 30, y0 + xh - 30, d2) : ""}</svg>` };
  },
  // the chat box: a greeting, the prompt typed in, then sent, then the answer streams in
  chat(s, lt) {
    const typeStart = s.typeAt ?? 0.8, cps = s.cps ?? 34;
    const typed = Math.floor(clamp((lt - typeStart) * cps, 0, s.prompt.length));
    const sendAt = s.sendAt ?? typeStart + s.prompt.length / cps + 0.5;
    const sent = lt >= sendAt;
    const pop = back(lt / 0.5), o = clamp(lt / 0.15);
    const W = 1300, H = 780, X = 960 - W / 2, Y = 230;
    const caretOn = Math.floor(lt * 2.2) % 2 === 0;
    let inner;
    if (!sent) {
      inner = `<div class="greet" style="position:absolute;left:0;right:0;top:220px;justify-content:center">${burst(64, "#d9774f")}<span>${esc(s.greeting ?? "How can I help you today?")}</span></div>
        <div class="input" style="left:110px;right:110px;top:340px;min-height:170px">${esc(s.prompt.slice(0, typed))}${caretOn || typed < s.prompt.length ? `<span class="caret"></span>` : ""}${typed === 0 ? `<span style="color:#8d8b85">${esc(s.placeholder ?? "")}</span>` : ""}
          <div style="position:absolute;right:20px;bottom:18px;width:52px;height:52px;border-radius:14px;background:${typed >= s.prompt.length ? "#d9774f" : "#4a4844"};display:grid;place-items:center;color:#fff;font-size:28px">↑</div></div>`;
    } else {
      const st = lt - sendAt, words = (s.reply.intro + " ¶ " + s.reply.items.join(" ¶ ")).split(" ");
      const shown = Math.floor(clamp((st - 0.6) * (s.wps ?? 15), 0, words.length));
      let k = 0, intro = [], items = s.reply.items.map(() => []), cur = -1;
      for (const w of words) { if (k++ >= shown) break; if (w === "¶") { cur++; continue; } (cur < 0 ? intro : items[cur]).push(w); }
      const list = items.map((it, i) => it.length ? `<li style="margin:4px 0"><b style="font-weight:500">${esc(it.join(" "))}</b></li>` : "").join("");
      const thinking = st < 0.6 ? `<div style="display:flex;gap:16px;align-items:center;color:#a8a49b;font-size:26px">${burst(40, "#d9774f")}<span>Thinking…</span></div>` : `<div style="margin-bottom:6px">${burst(40, "#d9774f")}</div>`;
      inner = `<div class="bubble" style="top:50px;opacity:${clamp(st / 0.2)}">${esc(s.prompt)}</div>
        <div class="reply" style="top:${60 + Math.ceil(s.prompt.length / 52) * 48 + 70}px">${thinking}${esc(intro.join(" "))}<ol>${list}</ol></div>`;
    }
    return { bg: "dark", html: `<div class="chat" style="left:${X}px;top:${Y}px;width:${W}px;height:${H}px;opacity:${o};transform:scale(${lerp(0.85, 1, pop)})">${inner}</div>` };
  },
  // one of our finished videos at full height in the middle, with a blurred copy filling the sides
  full(s, lt) {
    const src = frameSrc(s.clip, lt, s.from ?? 0);
    const h = 1080 - 2 * (s.pad ?? 40), w = Math.round(h * 9 / 16);
    return { bg: "dark", html: `<div class="layer" style="background:url('${src}') center/cover;filter:blur(40px) brightness(.45);transform:scale(1.2)"></div>
      <div class="card" style="left:${960 - w / 2}px;top:${(1080 - h) / 2}px;width:${w}px;height:${h}px;box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 4px #fff"><img src="${src}"></div>` };
  },
};
const back_ = back;

window.load = (timeline) => { TL = timeline; window.ready = true; };
window.renderAt = async (t) => {
  const s = TL.scenes.find((x) => t >= x.start && t < x.start + x.dur) ?? TL.scenes.at(-1);
  const lt = t - s.start;
  const out = SCENES[s.type](s, lt);
  const theme = out.bg === "light" ? "light" : "dark";
  stage.innerHTML = `<div class="layer bg-${out.bg}"></div>${out.html}${headline(s.headline, lt, theme)}`;
  await document.fonts.ready;
  await Promise.all([...stage.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
  // the layer's background-image (the blurred copy) too
  const bgs = [...stage.querySelectorAll(".layer")].map((el) => /url\('([^']+)'\)/.exec(el.style.background)?.[1]).filter(Boolean);
  await Promise.all(bgs.map((u) => { const im = new Image(); im.src = u; return im.decode().catch(() => {}); }));
};
window.ready = false;
window.scenesLoaded = true;
