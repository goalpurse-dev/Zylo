// Remake 02 renderer (Claude + Cutaway). Grown from scripts/remake/scenes.js (the other chat's style test) and kept
// separate so that one stays as it is. Every frame is a pure function of time: window.load(timeline), then
// await window.renderAt(t) per frame (no CSS animations). Look: the owner's two references (2026-11-10): charcoal stage,
// headline built word by word with one italic serif word in colour, spring pop-ins, tilted clip wall, crossed-out tools,
// a Claude chat that types and answers, a step path, real site screenshots in a browser frame.
const stage = document.getElementById("stage");
let TL = null;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, x) => a + (b - a) * x;
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const back = (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const file = (p) => `/file?p=${encodeURIComponent(p)}`;
const ORANGE = "#d97757", BLUE = "#5b8cff";
// pop: scale + fade for something that appears at `at`
const pop = (lt, at, from = 0.55, d = 0.45) => ({ s: lerp(from, 1, back((lt - at) / d)), o: clamp((lt - at) / 0.14) });

function frameSrc(name, lt, offset = 0) {
  const c = TL.clips[name];
  if (!c) return "";
  const i = Math.floor(Math.max(0, lt + offset) * c.fps) % c.count;
  return file(`${c.dir}/${String(i + 1).padStart(5, "0")}.jpg`);
}
function claudeMark(size, color = ORANGE) {
  return TL.claudeSvg.replace("<svg", `<svg width="${size}" height="${size}" style="display:block"`).replace(/fill="[^"]*"/, `fill="${color}"`);
}

/** headline words: each comes in (rise + unblur) at its own time (h.times, from the voice) or one after another. */
function words(h, lt, cls, baseColor) {
  const ws = h.text.split(" ");
  const em = new Set((h.em ?? []).map((w) => w.toLowerCase()));
  const color = h.color ?? BLUE;
  return ws.map((w, i) => {
    const at = h.times?.[i] ?? (h.delay ?? 0.05) + i * (h.per ?? 0.09);
    const x = easeOut((lt - at) / 0.3);
    const key = w.toLowerCase().replace(/[^a-z0-9.']/g, "");
    const isEm = em.has(key) || (h.em ?? []).some((e) => e.includes(" ") && e.split(" ").includes(key));
    const style = `opacity:${x};transform:translateY(${(1 - x) * 20}px);filter:blur(${(1 - x) * 9}px);${isEm ? `color:${h.emColor?.[key] ?? color}` : baseColor ? `color:${baseColor}` : ""}`;
    return `<span class="w${isEm ? " em" : ""}" style="${style}">${esc(w)}</span>`;
  }).join("");
}
const headline = (h, lt) => (h ? `<div class="headline">${words(h, lt)}</div>` : "");

function card({ x, y, w, clip, lt, at = 0, label = null, offset = 0, rot = 0, z = 1, check = null, fire = null, border = 5 }) {
  const { s, o } = pop(lt, at);
  const h = Math.round(w * 16 / 9);
  const pill = label ? `<div class="pill" style="left:${w / 2}px;top:${h + 18}px;opacity:${o}">${esc(label)}</div>` : "";
  const ck = check != null && lt >= check ? (() => { const c = pop(lt, check, 0.2, 0.35); return `<div class="check" style="right:-16px;top:-16px;transform:scale(${c.s});opacity:${c.o}">${tick(28)}</div>`; })() : "";
  const fi = fire != null && lt >= fire ? (() => { const c = pop(lt, fire, 0.2, 0.4); return `<div class="emoji" style="right:-26px;top:-38px;font-size:62px;transform:scale(${c.s}) rotate(${Math.sin(lt * 9) * 6}deg);opacity:${c.o}">🔥</div>`; })() : "";
  return `<div class="card" style="left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;opacity:${o};transform:scale(${s}) rotate(${rot}deg);z-index:${z};overflow:visible;box-shadow:0 22px 60px rgba(0,0,0,.55),0 0 0 ${border}px #fff">
    <div style="width:100%;height:100%;border-radius:18px;overflow:hidden"><img src="${frameSrc(clip, Math.max(0, lt - at), offset)}"></div>${pill}${ck}${fi}</div>`;
}
const tick = (n, c = "#fff") => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
function tileHTML(kind, size) {
  if (kind === "claude") return { bg: ORANGE, inner: claudeMark(size * 0.62, "#fff") };
  if (kind === "q") return { bg: "#2a2b2f", inner: `<span style="font:800 ${size * 0.6}px Inter;color:#fff">?</span>` };
  if (kind === "zyvo") return { bg: "#ffffff", inner: `<img src="${file(TL.logo)}" style="width:${size * 0.74}px;height:${size * 0.74}px;object-fit:contain">` };
  return { bg: "#fff", inner: "" };
}
function tileAt(kind, x, y, size, lt, at, label) {
  const { s, o } = pop(lt, at, 0.4, 0.5);
  const { bg, inner } = tileHTML(kind, size);
  let h = `<div class="tile" style="left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;background:${bg};opacity:${o};transform:scale(${s})">${inner}</div>`;
  if (label) h += `<div class="pill" style="left:${x}px;top:${y + size / 2 + 22}px;opacity:${o};font-size:21px">${kind === "claude" ? `<span style="color:${ORANGE}">●</span> ` : ""}${esc(label)}</div>`;
  return h;
}
function cursor(x, y, down = false) {
  return `<svg class="draw" style="left:${x - 6}px;top:${y - 4}px;transform:scale(${down ? 0.86 : 1});z-index:60" width="44" height="54" viewBox="0 0 22 27"><path d="M2 2l17 12.5-7.4 1.2 4.3 8.6-3.3 1.6-4.3-8.7L2 22.5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

const SCENES = {
  // the opening banner: a sunset gradient with Claude's mark and name, slowly pushing in (as the reference opens)
  banner(s, lt) {
    const z = lerp(1, 1.07, easeInOut(lt / s.dur));
    const a = pop(lt, 0.05, 0.85, 0.6), b = pop(lt, s.plusAt ?? 99, 0.6, 0.5);
    return { bg: "dark", html: `<div class="layer" style="transform:scale(${z});background:
        radial-gradient(ellipse 90% 60% at 50% 100%, #f2994a 0%, #e0684b 22%, rgba(140,60,90,.85) 45%, transparent 70%),
        linear-gradient(180deg, #070b18 0%, #0e1a3d 38%, #2a2f6b 60%, #7a3e6a 80%, #e07a4c 100%)"></div>
      <div class="layer" style="background:linear-gradient(180deg,rgba(0,0,0,.25),transparent 30%,transparent 70%,rgba(0,0,0,.35))"></div>
      <div style="position:absolute;left:0;right:0;top:390px;display:flex;justify-content:center;align-items:center;gap:40px;opacity:${a.o};transform:scale(${a.s * z})">
        ${claudeMark(150, "#fff")}<span style="font-family:'Source Serif 4',Georgia,serif;font-size:170px;color:#fff;letter-spacing:-0.02em;font-weight:500">Claude</span></div>
      <div style="position:absolute;left:0;right:0;top:640px;display:flex;justify-content:center;opacity:${b.o};transform:scale(${b.s})">
        <div style="display:flex;align-items:center;gap:20px;padding:18px 36px;border-radius:999px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);backdrop-filter:blur(8px);font-size:44px;font-weight:600;color:#fff">+ one AI tool
        <img src="${file(TL.logo)}" style="width:54px;height:54px;object-fit:contain;border-radius:12px;background:#fff;padding:4px"></div></div>
      ${(() => { const c = pop(lt, s.autoAt ?? 99, 0.7, 0.5); return `<div style="position:absolute;left:0;right:0;top:790px;text-align:center;font-size:40px;font-weight:600;color:rgba(255,255,255,.92);opacity:${c.o};transform:scale(${c.s})">Completely on <span style="font-family:'Instrument Serif',serif;font-style:italic;font-weight:400;font-size:1.2em">autopilot</span></div>`; })()}` };
  },
  // big vertical cards on the bright blue stage, each cycling through our clips (the reference's second shot)
  bluecards(s, lt) {
    const n = 3, h = s.h ?? 900, w = Math.round(h * 9 / 16), gap = 46, total = n * w + (n - 1) * gap;
    let html = "";
    for (let i = 0; i < n; i++) {
      const at = 0.06 * i, p = back((lt - at) / 0.5), o = clamp((lt - at) / 0.15);
      const every = s.every ?? 1.35, k = Math.floor((lt + i * 0.45) / every), since = (lt + i * 0.45) - k * every;
      const clip = s.clips[(i + k * 2) % s.clips.length];
      const bump = 1 + 0.035 * (1 - easeOut(since / 0.25)) * (k > 0 ? 1 : 0);
      const x = 960 - total / 2 + i * (w + gap);
      html += `<div class="card" style="left:${x}px;top:${(1080 - h) / 2 + (s.dy ?? 0)}px;width:${w}px;height:${h}px;opacity:${o};transform:translateY(${(1 - p) * 140}px) scale(${bump});box-shadow:0 30px 80px rgba(0,0,30,.45),0 0 0 6px #fff"><img src="${frameSrc(clip, lt, 5 + i * 2.3 + k * 1.1)}"></div>`;
    }
    // the hook's promise, popping in over the cards on its words ("+ one AI tool", "Completely on autopilot")
    const a = pop(lt, s.plusAt ?? 99, 0.6, 0.5), c = pop(lt, s.autoAt ?? 99, 0.6, 0.5);
    html += `<div style="position:absolute;left:0;right:0;top:770px;display:flex;justify-content:center;z-index:20;opacity:${a.o};transform:scale(${a.s})"><div style="display:flex;align-items:center;gap:20px;padding:20px 40px;border-radius:999px;background:#fff;color:#111;font-size:46px;font-weight:700;box-shadow:0 20px 60px rgba(0,0,40,.45)">${claudeMark(52)} + one AI tool <img src="${file(TL.logo)}" style="width:56px;height:56px;object-fit:contain"></div></div>
      <div style="position:absolute;left:0;right:0;top:900px;display:flex;justify-content:center;z-index:20;opacity:${c.o};transform:scale(${c.s})"><div style="padding:14px 34px;border-radius:999px;background:#111;color:#fff;font-size:38px;font-weight:600;box-shadow:0 20px 60px rgba(0,0,40,.45)">Completely on <span style="font-family:'Instrument Serif',serif;font-style:italic;font-weight:400;font-size:1.2em">autopilot</span></div></div>`;
    return { bg: "blue", html };
  },
  // video 7's frame 0: real YouTube cards of a trend with their PUBLIC views (credited, rounded down), already on screen at
  // t=0. On focusAt the big card slides left, the others drop away and its views roll up next to it; daysAt stamps a chip.
  trend(s, lt) {
    const fmt = (n) => (n >= 1e6 ? `${(Math.floor(n / 1e5) / 10).toFixed(1)}M` : `${Math.floor(n / 1e3)}K`);
    const f = s.focusAt != null ? easeInOut((lt - s.focusAt) / 0.55) : 0;
    const base = [{ x: 960, y: 600, w: 940, rot: 0, z: 5 }, { x: 400, y: 650, w: 600, rot: -7, z: 2 }, { x: 1520, y: 650, w: 600, rot: 7, z: 2 }];
    let html = "";
    s.yt.forEach((v, i) => {
      const b = base[i], at = i ? -0.3 + i * 0.1 : -1, q = back((lt - at) / 0.5), o = clamp((lt - at) / 0.12);
      const drift = i ? (i === 1 ? -1 : 1) * (12 * lt + 520 * f) : 0;
      const x = (i ? b.x + drift : lerp(b.x, 640, f)), y = i ? b.y + 160 * f : lerp(b.y, 600, f);
      const sc = (i ? lerp(0.8, 1, q) : lerp(1, 1.035, clamp(lt / 3))) * (i ? 1 : lerp(1, 1.06, f));
      const w = b.w, h = Math.round(w * 9 / 16), k = w / 820 * (i ? 1 : 0.92);
      const shown = i === 0 && f > 0 ? Math.floor(v.views * easeOut(clamp((lt - s.focusAt - 0.15) / 1.1))) : v.views;
      html += `<div style="position:absolute;left:${x - w / 2}px;top:${y - h / 2 - 60 * k}px;width:${w}px;z-index:${b.z};opacity:${o * (i ? 1 - 0.85 * f : 1)};transform:scale(${sc}) rotate(${b.rot}deg)">
        <div style="height:${h}px;border-radius:${22 * k}px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 ${5 * k}px #fff;background:#000"><img src="${file(v.img)}" style="width:100%;height:100%;object-fit:cover;display:block"></div>
        <div style="display:flex;gap:${16 * k}px;margin-top:${20 * k}px;align-items:flex-start">
          <div style="flex:none;width:${56 * k}px;height:${56 * k}px;border-radius:50%;background:${v.color ?? "#ef4444"};display:grid;place-items:center;font:800 ${26 * k}px Inter;color:#fff">${esc(v.channel[0])}</div>
          <div style="min-width:0;flex:1"><div style="font:700 ${30 * k}px Inter;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.title)}</div>
            <div style="font:500 ${25 * k}px Inter;color:#b8b8b8;margin-top:${6 * k}px">${esc(v.channel)} · <b style="color:#fff">${fmt(shown)} views</b> · ${esc(v.age)}</div></div></div></div>`;
    });
    if (f > 0) {
      const v = s.yt[0], n = Math.floor(v.views * easeOut(clamp((lt - s.focusAt - 0.15) / 1.1))), a = pop(lt, s.focusAt + 0.1, 0.5, 0.5);
      const pulse = 1 + 0.06 * Math.exp(-Math.max(0, lt - s.focusAt - 1.25) * 8) * (lt > s.focusAt + 1.25 ? 1 : 0);
      html += `<div style="position:absolute;left:1180px;top:330px;width:640px;text-align:center;opacity:${a.o};transform:scale(${a.s * pulse})">
        <div style="font:900 210px Inter;letter-spacing:-0.05em;line-height:1;color:#fff;text-shadow:0 10px 60px rgba(239,68,68,.45)">${fmt(n)}</div>
        <div style="font:800 54px Inter;letter-spacing:.12em;color:#ef4444;margin-top:6px">VIEWS</div></div>`;
      if (s.daysAt != null && lt >= s.daysAt) { const c = pop(lt, s.daysAt, 0.3, 0.4);
        html += `<div style="position:absolute;left:1500px;top:690px;transform:translateX(-50%) scale(${c.s}) rotate(-4deg);opacity:${c.o};padding:20px 44px;border-radius:999px;background:#fff;color:#111;font:900 58px Inter;letter-spacing:-0.02em;white-space:nowrap;box-shadow:0 24px 70px rgba(0,0,0,.6)">in ${esc(s.days)} <span class="emoji" style="position:static;font-size:52px">🔥</span></div>`; }
    }
    html += `<div style="position:absolute;left:0;right:0;bottom:22px;text-align:center;font:500 21px Inter;color:rgba(255,255,255,.5);z-index:20">${esc(s.credit)}</div>`;
    return { bg: "dark", html: `<div class="layer" style="background:radial-gradient(ellipse 60% 50% at 50% 60%,rgba(239,68,68,.18),transparent 70%)"></div>${html}` };
  },
  // the old way: prompt cards pile up by the dozen (picture, animate, voice, edit), a counter climbs, then a red X lands
  pile(s, lt) {
    const rnd = (k, seed) => { const x = Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };
    let html = "", count = 0, k = 0;
    const xd = s.xAt != null ? easeOut((lt - s.xAt) / 0.22) : 0, dim = s.xAt != null && lt >= s.xAt ? 0.45 : 1;
    for (const g of s.groups) {
      for (let j = 0; j < g.n; j++, k++) {
        const at = g.at + j * (g.every ?? 0.16);
        if (lt < at) continue;
        count++;
        // spread evenly over the stage (golden-ratio steps)
        const x = 300 + ((k * 0.6180339 + 0.13) % 1) * 1240, y = 260 + ((k * 0.7548777 + 0.41) % 1) * 560, rot = (rnd(k, 3) - 0.5) * 20, e = easeOut((lt - at) / 0.32), q = back((lt - at) / 0.42);
        const fx = lerp(x + (rnd(k, 4) > 0.5 ? 900 : -900), x, e), fy = lerp(y + 420, y, e);
        html += `<div style="position:absolute;left:${fx - 230}px;top:${fy - 70}px;width:460px;padding:18px 22px;border-radius:18px;background:#26272a;border:1px solid rgba(255,255,255,.1);border-left:9px solid ${g.color};box-shadow:0 20px 50px rgba(0,0,0,.55);transform:rotate(${rot}deg) scale(${lerp(0.7, 1, q)});z-index:${k + 1};filter:brightness(${dim})">
          <div style="font:800 18px Inter;letter-spacing:.12em;color:${g.color}">${esc(g.label)} ${j + 1}</div>
          <div style="font:500 21px Consolas,'Courier New',monospace;color:#d9d6cf;margin-top:8px;line-height:1.35">${esc(g.texts[j % g.texts.length])}</div></div>`;
      }
    }
    const c = count ? pop(lt, 0.05, 0.6, 0.4) : { s: 1, o: 0 };
    html += `<div style="position:absolute;right:70px;top:150px;z-index:200;text-align:center;padding:18px 34px;border-radius:26px;background:#111;border:3px solid rgba(255,255,255,.14);opacity:${c.o};transform:scale(${c.s})">
      <div style="font:700 20px Inter;letter-spacing:.14em;color:#9a9890">PROMPTS</div><div style="font:900 84px Inter;line-height:1;color:#fff">${count}</div></div>`;
    if (xd > 0) {
      const land = lt - s.xAt - 0.22, shake = land > 0 ? Math.exp(-land * 12) * 18 : 0, sx = Math.sin(lt * 71) * shake, sy = Math.cos(lt * 53) * shake;
      const L = (x1, y1, x2, y2, d) => `<line x1="${x1}" y1="${y1}" x2="${lerp(x1, x2, d)}" y2="${lerp(y1, y2, d)}" stroke="#ef3b3b" stroke-width="34" stroke-linecap="round"/>`;
      const d2 = easeOut((lt - s.xAt - 0.12) / 0.22), p = pop(lt, s.xAt + 0.3, 0.5, 0.45);
      html = `<div class="layer" style="transform:translate(${sx}px,${sy}px)">${html}</div><svg class="draw" style="left:0;top:0;z-index:300;filter:drop-shadow(0 10px 30px rgba(0,0,0,.6))" width="1920" height="1080">${L(520, 220, 1400, 900, xd)}${d2 > 0 ? L(1400, 220, 520, 900, d2) : ""}</svg>` +
        (s.xText ? `<div style="position:absolute;left:50%;top:470px;z-index:400;transform:translateX(-50%) scale(${p.s});opacity:${p.o};padding:30px 60px;border-radius:30px;background:#fff;color:#111;font:900 76px Inter;letter-spacing:-0.03em;white-space:nowrap;box-shadow:0 30px 90px rgba(0,0,0,.6)">${esc(s.xText)}</div>` : "");
    }
    return { bg: "dark", html };
  },
  // the tilted wall of clips, rows sliding opposite ways
  wall(s, lt) {
    const rows = s.rows ?? 3, w = 250, h = Math.round(w * 16 / 9), gap = 34;
    let html = "";
    for (let r = 0; r < rows; r++) {
      const dir = r % 2 ? 1 : -1, shift = dir * lt * (s.speed ?? 40);
      for (let i = -2; i < 10; i++) {
        const clip = s.clips[(i + r * 3 + 40) % s.clips.length];
        const x = i * (w + gap) + shift + (r % 2 ? 120 : 0);
        const at = (s.noPop ? -9 : 0) + 0.04 * ((i + 2) + r);
        const p = back((lt - at) / 0.5), o = clamp((lt - at) / 0.2);
        html += `<div class="card" style="left:${x}px;top:${r * (h + gap) - 160}px;width:${w}px;height:${h}px;opacity:${o};transform:scale(${lerp(0.7, 1, p)});box-shadow:0 18px 40px rgba(0,0,0,.5),0 0 0 4px #fff"><img src="${frameSrc(clip, lt, 7 + ((i + 2) * 1.3 + r * 2.1) % 9)}"></div>`;
      }
    }
    const tilt = `transform:perspective(1600px) rotateX(${s.tiltX ?? 22}deg) rotateZ(${s.tiltZ ?? -8}deg) scale(${lerp(1.05, 1.13, easeInOut((lt + (s.t0 ?? 0)) / 6))}); transform-origin:50% 40%;`;
    const blur = s.blur ? `filter:blur(${s.blur}px) brightness(.5);` : "";
    return { bg: "dark", html: `<div class="layer" style="${tilt}${blur}top:180px">${html}</div><div class="layer" style="background:radial-gradient(ellipse 75% 70% at 50% 55%,transparent 40%,rgba(18,18,19,.92) 100%)"></div>` };
  },
  // app tiles that pop in with a "+" between them, over the blurred wall
  tiles(s, lt) {
    const wall = SCENES.wall({ ...s, blur: 8, noPop: true, t0: 3 }, lt + 3).html;
    const n = s.tiles.length, gap = 320, total = (n - 1) * gap, size = 200, y = 560;
    let html = "";
    s.tiles.forEach((t, i) => {
      const at = t.at ?? i * 0.5, x = 960 - total / 2 + i * gap;
      html += tileAt(t.kind, x, y, size, lt, at, t.label);
      if (i > 0) { const po = clamp((lt - at + 0.12) / 0.2); html += `<div style="position:absolute;left:${x - gap / 2 - 22}px;top:${y - 40}px;font:300 72px Inter;color:#e6e6e6;opacity:${po}">+</div>`; }
    });
    return { bg: "dark", html: wall + html };
  },
  // a tool gets a red X drawn over it: a plain app window, a 3D program, or an animator with a contract
  crossed(s, lt) {
    const p = back(lt / 0.5), o = clamp(lt / 0.15), xw = 760, xh = 460, x0 = 960 - xw / 2, y0 = 580 - xh / 2;
    const xa = s.xAt ?? 0.45, d = easeOut((lt - xa) / 0.3), d2 = easeOut((lt - xa - 0.2) / 0.3);
    let body;
    if (s.icon === "blender") {
      const grid = Array.from({ length: 13 }, (_, i) => `<line x1="${380 + (i - 6) * 34}" y1="250" x2="${380 + (i - 6) * 120}" y2="420" stroke="#4a4a4a" stroke-width="1.5"/>`).join("") +
        Array.from({ length: 6 }, (_, i) => { const yy = 250 + i * i * 6 + i * 16; return `<line x1="0" y1="${yy}" x2="760" y2="${yy}" stroke="#4a4a4a" stroke-width="1.5"/>`; }).join("");
      body = `<div style="position:absolute;inset:38px 0 0;background:#393939">
        <div style="position:absolute;left:0;top:0;bottom:0;width:46px;background:#2b2b2b;display:flex;flex-direction:column;gap:12px;padding:12px 9px">${"<i style='display:block;height:28px;border-radius:6px;background:#4b4b4b'></i>".repeat(7)}</div>
        <div style="position:absolute;right:0;top:0;bottom:0;width:170px;background:#2d2d2d;padding:14px">${"<i style='display:block;height:14px;margin-bottom:12px;border-radius:4px;background:#474747'></i>".repeat(12)}</div>
        <svg style="position:absolute;left:46px;top:0" width="544" height="422" viewBox="0 0 760 422"><g transform="translate(-60 -40)">${grid}</g>
          <g transform="translate(272 150)" stroke="#ff9a2e" stroke-width="3" fill="rgba(160,160,160,.55)"><path d="M0 40 L80 0 L160 40 L80 80Z" fill="rgba(200,200,200,.75)"/><path d="M0 40 L80 80 L80 170 L0 130Z"/><path d="M160 40 L80 80 L80 170 L160 130Z" fill="rgba(120,120,120,.75)"/></g>
          <line x1="352" y1="230" x2="352" y2="120" stroke="#6bd06b" stroke-width="3"/><line x1="352" y1="230" x2="450" y2="270" stroke="#ef5350" stroke-width="3"/><line x1="352" y1="230" x2="260" y2="275" stroke="#5c9cff" stroke-width="3"/></svg>
        <div style="position:absolute;left:46px;right:170px;bottom:0;height:52px;background:#2b2b2b;display:flex;gap:6px;align-items:center;padding:0 12px">${Array.from({ length: 30 }, (_, i) => `<i style="display:block;width:2px;height:${i % 5 ? 10 : 22}px;background:#5a5a5a"></i>`).join("")}<i style="display:block;width:3px;height:40px;background:#4d8dff;margin-left:-120px"></i></div></div>`;
    } else if (s.icon === "animator") {
      body = `<div style="position:absolute;inset:38px 0 0;background:#f4f1ea">
        <div style="position:absolute;left:40px;top:40px;width:250px;height:330px;border-radius:20px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.12);display:grid;justify-items:center;align-content:center;gap:16px">
          <div class="emoji" style="position:static;font-size:120px">🧑‍🎨</div><div style="font:700 26px Inter;color:#222">Animator</div><div style="font:500 18px Inter;color:#888">for hire</div></div>
        <div style="position:absolute;left:330px;top:26px;width:380px;height:360px;border-radius:10px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.12);padding:30px 34px;transform:rotate(3deg)">
          <div style="font:800 28px 'Source Serif 4',serif;color:#222;letter-spacing:.06em;text-align:center">CONTRACT</div>
          ${Array.from({ length: 7 }, (_, i) => `<i style="display:block;height:10px;margin-top:${i ? 14 : 24}px;width:${[100, 92, 96, 70, 98, 88, 60][i]}%;border-radius:4px;background:#e2ded6"></i>`).join("")}
          <svg width="200" height="60" viewBox="0 0 200 60" style="margin-top:22px"><path d="M8 40 C30 5, 45 55, 62 30 S95 10, 110 38 S150 50, 190 18" fill="none" stroke="#2b4bd8" stroke-width="3" stroke-linecap="round"/></svg>
          <i style="display:block;height:2px;background:#bbb;width:60%"></i></div></div>`;
    } else {
      body = `<div style="position:absolute;inset:38px 0 0;background:#f2f2f2"><div style="position:absolute;left:24px;top:24px;right:200px;bottom:110px;background:#e1e1e1;border-radius:8px;display:grid;place-items:center"><div style="width:90px;height:90px;border-radius:50%;background:#cfcfcf"></div></div><div style="position:absolute;right:24px;top:24px;width:150px;bottom:110px;background:#e8e8e8;border-radius:8px"></div><div style="position:absolute;left:24px;right:24px;bottom:24px;height:66px;background:#e5e5e5;border-radius:8px;display:flex;gap:8px;align-items:center;padding:0 12px">${"<i style='display:block;width:60px;height:40px;background:#d4d4d4;border-radius:5px'></i>".repeat(8)}</div></div>`;
    }
    const line = (x1, y1, x2, y2, q) => `<line x1="${x1}" y1="${y1}" x2="${lerp(x1, x2, q)}" y2="${lerp(y1, y2, q)}" stroke="#ef3b3b" stroke-width="14" stroke-linecap="round"/>`;
    const dim = d > 0 ? `filter:saturate(${1 - 0.6 * d}) brightness(${1 - 0.25 * d});` : "";
    return { bg: "dark", html: `<div class="window" style="left:${x0}px;top:${y0}px;width:${xw}px;height:${xh}px;opacity:${o};transform:scale(${lerp(0.6, 1, p)});${dim}"><div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>${body}</div>
      <svg class="draw" style="left:0;top:0" width="1920" height="1080">${d > 0 ? line(x0 + 40, y0 + 40, x0 + xw - 40, y0 + xh - 40, d) : ""}${d2 > 0 ? line(x0 + xw - 40, y0 + 40, x0 + 40, y0 + xh - 40, d2) : ""}</svg>` };
  },
  // "Just a prompt": a prompt box types, then the finished clip pops in beside it with a green check
  prompt(s, lt) {
    const typed = Math.floor(clamp((lt - 0.2) * (s.cps ?? 40), 0, s.text.length)), a = pop(lt, 0, 0.8);
    const caret = Math.floor(lt * 2.4) % 2 === 0 || typed < s.text.length;
    return { bg: "dark", html: `<div style="position:absolute;left:300px;top:420px;width:820px;min-height:250px;border-radius:26px;background:#30302e;border:1px solid rgba(255,255,255,.1);box-shadow:0 30px 90px rgba(0,0,0,.5);padding:34px 38px;font-size:40px;line-height:1.4;color:#ece9e1;opacity:${a.o};transform:scale(${a.s})">
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;font-size:24px;color:#a8a49b">${claudeMark(30)}<span>Claude</span></div>
        ${esc(s.text.slice(0, typed))}${caret ? `<span style="display:inline-block;width:3px;height:1.1em;background:#ece9e1;vertical-align:-0.18em"></span>` : ""}</div>
      <svg class="draw" style="left:1150px;top:520px" width="120" height="60"><path d="M6 30 H${lerp(6, 100, easeOut((lt - (s.cardAt ?? 1) + 0.3) / 0.3))}" stroke="#777" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 14"/></svg>
      ${card({ x: 1460, y: 560, w: 330, clip: s.clip, lt, at: s.cardAt ?? 1, offset: 6, check: (s.cardAt ?? 1) + 0.5 })}` };
  },
  // "This style is blowing up": a rocket with a trail, three cards, a rising arrow and fire on every card
  rocket(s, lt) {
    const P = (u) => ({ x: lerp(-60, 1980, u), y: 1000 - 820 * Math.pow(u, 1.6) });
    const u = easeInOut(clamp(lt / (s.fly ?? 1.6))) * 0.98, pts = [];
    for (let k = 0; k <= 60; k++) { const q = P(u * k / 60); pts.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`); }
    const head = P(u), ahead = P(Math.min(1, u + 0.01)), ang = Math.atan2(ahead.y - head.y, ahead.x - head.x) * 180 / Math.PI;
    const arr = easeOut((lt - (s.arrowAt ?? 1.2)) / 0.6);
    const A = (q) => ({ x: lerp(1360, 1720, q), y: lerp(780, 330, q * q) }), apts = [];
    for (let k = 0; k <= 30; k++) { const q = A(arr * k / 30); apts.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`); }
    const ah = A(arr), ap = A(Math.max(0, arr - 0.03)), aang = Math.atan2(ah.y - ap.y, ah.x - ap.x);
    const heads = arr > 0.05 ? `<path d="M${ah.x + Math.cos(aang + 2.6) * 34} ${ah.y + Math.sin(aang + 2.6) * 34} L${ah.x} ${ah.y} L${ah.x + Math.cos(aang - 2.6) * 34} ${ah.y + Math.sin(aang - 2.6) * 34}" fill="none" stroke="${BLUE}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>` : "";
    const cards = s.clips.map((c, i) => card({ x: 700 + i * 260, y: 640, w: 230, clip: c, lt, at: 0.35 + i * 0.16, offset: 5 + i * 3, label: s.labels?.[i], rot: (i - 1) * 3, fire: (s.fireAt ?? 1.1) + i * 0.12 })).join("");
    return { bg: "dark", html: `<svg class="draw" style="left:0;top:0" width="1920" height="1080"><polyline points="${pts.join(" ")}" fill="none" stroke="url(#tr)" stroke-width="8" stroke-linecap="round"/>
        <defs><linearGradient id="tr" x1="0" x2="1"><stop offset="0" stop-color="${BLUE}" stop-opacity="0"/><stop offset="1" stop-color="${BLUE}"/></linearGradient></defs>
        <polyline points="${apts.join(" ")}" fill="none" stroke="${BLUE}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>${heads}</svg>
      ${u < 0.97 ? `<div class="emoji" style="left:${head.x - 50}px;top:${head.y - 50}px;font-size:100px;transform:rotate(${ang + 45}deg);filter:drop-shadow(0 0 30px rgba(255,170,80,.6))">🚀</div>` : ""}${cards}` };
  },
  // clip cards that each pop in on their own word (with a label pill)
  cards(s, lt) {
    const n = s.clips.length, w = s.w ?? 330, gap = s.gap ?? 70, total = n * w + (n - 1) * gap, y = s.y ?? 590;
    return { bg: "dark", html: s.clips.map((clip, i) => card({ x: 960 - total / 2 + w / 2 + i * (w + gap), y, w, clip, lt, at: s.ats?.[i] ?? 0.18 * i, label: s.labels?.[i], offset: s.offsets?.[i] ?? 4 + i * 1.7 })).join("") };
  },
  // one of our videos at full height, a blurred copy filling the sides
  full(s, lt) {
    const src = frameSrc(s.clip, lt, s.from ?? 0), a = pop(lt, 0, 0.9, 0.5);
    const h = 1080 - 2 * (s.pad ?? 50) - (s.headline ? 80 : 0), w = Math.round(h * 9 / 16), top = s.headline ? 160 : (1080 - h) / 2;
    // optional: a Claude tile on the left and checked pills on the right, each on its own word (video 3's hook)
    const side = (s.tile ? tileAt(s.tile.kind, 520, 560, 190, lt, s.tile.at ?? 0.1, s.tile.label) : "") +
      (s.pills ?? []).map((p, i) => { const q = pop(lt, p.at, 0.4, 0.45); return `<div style="position:absolute;left:1290px;top:${380 + i * 130}px;display:flex;align-items:center;gap:18px;padding:18px 34px 18px 20px;border-radius:999px;background:#fff;color:#111;font-size:44px;font-weight:800;box-shadow:0 20px 60px rgba(0,0,0,.5);opacity:${q.o};transform:scale(${q.s});transform-origin:0 50%"><div class="check" style="position:relative;width:56px;height:56px;box-shadow:none">${tick(32)}</div>${esc(p.text)}</div>`; }).join("");
    let cardHTML;
    if (s.enter === "slice") {
      // "cut open": the two halves of the card slide in from opposite sides and lock together with a white slash of light
      const q = easeOut(lt / 0.45), flash = clamp(1 - Math.abs(lt - 0.45) / 0.18);
      const half = (top_, from) => `<div class="card" style="left:${960 - w / 2}px;top:${top}px;width:${w}px;height:${h}px;clip-path:inset(${top_ ? `0 0 ${h / 2}px 0` : `${h / 2}px 0 0 0`});transform:translateX(${from * (1 - q) * 1100}px) rotate(${from * (1 - q) * 8}deg);box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 5px #fff"><img src="${src}"></div>`;
      cardHTML = half(true, -1) + half(false, 1) +
        `<div style="position:absolute;left:${960 - w / 2 - 260}px;top:${top + h / 2 - 5}px;width:${w + 520}px;height:10px;border-radius:10px;background:#fff;box-shadow:0 0 40px 14px rgba(255,255,255,.8),0 0 120px 40px rgba(217,119,87,.55);opacity:${flash};transform:scaleX(${0.3 + 0.7 * flash})"></div>` +
        (lt > 0.4 && lt < 0.7 ? `<div class="layer" style="background:#fff;opacity:${0.35 * (1 - (lt - 0.4) / 0.3)}"></div>` : "");
    } else cardHTML = `<div class="card" style="left:${960 - w / 2}px;top:${top}px;width:${w}px;height:${h}px;transform:scale(${a.s});opacity:${a.o};box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 5px #fff"><img src="${src}"></div>`;
    const push = lerp(1, s.push ?? 1, easeInOut(lt / (s.dur || 4)));
    return { bg: "dark", html: `<div class="layer" style="background:url('${src}') center/cover;filter:blur(46px) brightness(.38);transform:scale(1.25)"></div>
      <div class="layer" style="transform:scale(${push})">${cardHTML}</div>${side}` };
  },
  // kinetic type: each word SLAMS in on its spoken word (big to normal, motion blur) and the frame shakes as it lands
  slam(s, lt) {
    const ws = s.big.text.split(" "), em = new Set((s.big.em ?? []).map((x) => x.toLowerCase()));
    let shake = 0;
    const words = ws.map((w, i) => {
      const at = s.big.times?.[i] ?? 0.1 + i * 0.18, x = clamp((lt - at) / 0.16), land = lt - at - 0.16;
      if (land > 0) shake += Math.exp(-land * 14) * 16;
      const key = w.toLowerCase().replace(/[^a-z0-9.'?!]/g, "");
      const brk = i > 0 && /[.!?]$/.test(ws[i - 1]) ? `<div style="flex-basis:100%;height:0"></div>` : "";   // one sentence per line, each centred
      return `${brk}<span style="display:inline-block;margin:0 22px;opacity:${clamp(x * 3)};transform:scale(${lerp(2.6, 1, easeOut(x))});filter:blur(${(1 - x) * 14}px);${em.has(key) ? `color:${s.color ?? ORANGE};font-family:'Instrument Serif',serif;font-style:italic;font-weight:400;font-size:1.12em` : ""}">${esc(w)}</span>`;
    }).join("");
    const sx = Math.sin(lt * 71) * shake, sy = Math.cos(lt * 53) * shake * 0.7;
    const bgc = s.clip ? `<div class="layer" style="background:url('${frameSrc(s.clip, lt, s.from ?? 0)}') center/cover;filter:blur(30px) brightness(.32) saturate(1.3);transform:scale(${1.2 + lt * 0.02})"></div>` : "";
    return { bg: "dark", html: `${bgc}<div style="position:absolute;left:120px;right:120px;top:0;bottom:0;display:flex;flex-wrap:wrap;align-content:center;justify-content:center;font-weight:900;font-size:${s.size ?? 150}px;letter-spacing:-0.035em;line-height:1.08;text-transform:uppercase;transform:translate(${sx}px,${sy}px)">${words}</div>`, noHeadline: true };
  },
  // two prompt cards that flip in (3D) on their words; a card can be active (glow), done (check) or hidden behind "?"
  duo(s, lt) {
    const html = s.cards.map((c, i) => {
      const at = c.at ?? i * 0.3, q = clamp((lt - at) / 0.55), x = 960 + (i ? 1 : -1) * 340;
      const on = c.activeAt != null && lt >= c.activeAt, done = c.doneAt != null && lt >= c.doneAt;
      const reveal = c.revealAt != null && lt >= c.revealAt, kind = reveal ? c.revealKind : c.kind, sub = reveal ? c.revealSub : c.sub;
      const flip = c.revealAt != null ? clamp((lt - c.revealAt + 0.25) / 0.5) : 1, ry = lerp(-100, 0, back(q)) + (c.revealAt != null && flip < 1 ? Math.sin(flip * Math.PI) * 90 : 0);
      const { bg, inner } = tileHTML(kind, 170);
      const ck = done ? (() => { const p = pop(lt, c.doneAt, 0.2, 0.35); return `<div class="check" style="right:-22px;top:-22px;width:76px;height:76px;transform:scale(${p.s});opacity:${p.o}">${tick(40)}</div>`; })() : "";
      return `<div style="position:absolute;left:${x - 260}px;top:300px;width:520px;height:560px;border-radius:40px;background:${on ? "#2e2622" : "#232427"};border:3px solid ${on ? ORANGE : "rgba(255,255,255,.08)"};box-shadow:0 40px 100px rgba(0,0,0,.55)${on ? ",0 0 80px rgba(217,119,87,.35)" : ""};opacity:${clamp(q * 2.5)};transform:perspective(1400px) rotateY(${ry}deg) scale(${on ? 1.04 : 1});display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px">
        <div style="font:700 30px Inter;letter-spacing:.14em;color:${on ? "#f0b9a4" : "#8d8b85"}">PROMPT ${i + 1}</div>
        <div class="tile" style="position:relative;width:170px;height:170px;background:${bg}">${inner}</div>
        <div style="font:800 54px Inter;letter-spacing:-0.02em">${esc(sub)}</div>${ck}</div>`;
    }).join("");
    return { bg: "dark", html };
  },
  // video 3's spine: "the 4 prompts" card; done rows carry a check, one row can tick on cue, the current row glows orange
  checklist(s, lt) {
    const a = s.noPop ? { s: 1, o: 1 } : pop(lt, 0, 0.8, 0.5), W = 980, X = 960 - W / 2, Y = 250;
    const rows = s.items.map((it, i) => {
      const ro = s.noPop ? { s: 1, o: 1 } : pop(lt, 0.12 + i * 0.1, 0.6, 0.4);
      const ticked = (s.done ?? []).includes(i) || (s.tick === i && lt >= s.tickAt);
      const c = s.tick === i && lt >= s.tickAt ? pop(lt, s.tickAt, 0.2, 0.35) : { s: 1, o: 1 };
      const on = s.active === i;
      return `<div style="display:flex;align-items:center;gap:30px;height:128px;margin-top:${i ? 18 : 0}px;padding:0 34px;border-radius:26px;background:${on ? "#3a2c26" : "#26272a"};border:3px solid ${on ? ORANGE : "rgba(255,255,255,.07)"};opacity:${ro.o};transform:scale(${ro.s * (on ? 1.03 : 1)})">
        <div style="width:72px;height:72px;border-radius:50%;background:${on ? ORANGE : "#3a3b3f"};display:grid;place-items:center;font:800 38px Inter;color:#fff">${i + 1}</div>
        <div style="flex:1"><div style="font:600 24px Inter;color:${on ? "#f0b9a4" : "#8d8b85"};letter-spacing:.08em">PROMPT ${i + 1}</div><div style="font:800 50px Inter;color:${ticked && !on ? "#9a9890" : "#fff"};letter-spacing:-0.02em">${esc(it)}</div></div>
        ${ticked ? `<div class="check" style="position:relative;width:70px;height:70px;box-shadow:none;transform:scale(${c.s});opacity:${c.o}">${tick(38)}</div>` : ""}</div>`;
    }).join("");
    return { bg: "dark", html: `<div style="position:absolute;left:${X}px;top:${Y}px;width:${W}px;opacity:${a.o};transform:scale(${a.s})">${rows}</div>` };
  },
  // the owner's own screen recording (beat 9); until it is in, a plain frame says what goes here
  slot(s, lt) {
    if (TL.clips[s.clip]) return { bg: "dark", html: `<img src="${frameSrc(s.clip, lt * (s.speed ?? 1), s.from ?? 0)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(${lerp(1, 1.06, easeInOut(lt / s.dur))});transform-origin:40% 35%">`, noHeadline: true };
    return { bg: "dark", html: `<div style="position:absolute;inset:60px;border:4px dashed rgba(255,255,255,.25);border-radius:30px;display:grid;place-items:center;text-align:center;color:rgba(255,255,255,.55);font-size:40px;font-weight:600">${esc(s.note)}</div>` };
  },
  // the whole process: a wavy line with a dot travelling along it, steps popping as it passes
  path(s, lt) {
    const X0 = 220, X1 = 1700, Y = 600, f = (x) => Y + Math.sin((x - X0) / 260) * 70;
    const prog = easeInOut(clamp((lt - 0.2) / (s.travel ?? 2.2)));
    const xNow = lerp(X0, X1, prog), done = [], rest = [];
    for (let x = X0; x <= X1; x += 8) (x <= xNow ? done : rest).push(`${x},${f(x).toFixed(1)}`);
    let html = `<svg class="draw" style="left:0;top:0" width="1920" height="1080"><polyline points="${rest.join(" ")}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 16"/>
      <polyline points="${done.join(" ")}" fill="none" stroke="${BLUE}" stroke-width="7" stroke-linecap="round"/>
      <circle cx="${xNow}" cy="${f(xNow)}" r="16" fill="#fff"/><circle cx="${xNow}" cy="${f(xNow)}" r="30" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="3"/></svg>`;
    s.nodes.forEach((nd, i) => {
      const x = lerp(X0, X1, nd.u), at = 0.2 + (s.travel ?? 2.2) * nd.u * 0.92, y = f(x) - 150;
      if (nd.kind === "clip") html += card({ x, y: y + 20, w: 170, clip: nd.clip, lt, at, offset: 8, check: at + 0.4, label: nd.label });
      else html += tileAt(nd.kind, x, y, 150, lt, at, nd.label);
    });
    return { bg: "dark", html };
  },
  // the Claude chat: greeting, the prompt typed in, sent, then the answer streaming in
  chat(s, lt) {
    const typeStart = s.typeAt ?? 0.6, typeEnd = s.typeEnd ?? typeStart + s.prompt.length / 34;
    const typed = Math.floor(clamp((lt - typeStart) / (typeEnd - typeStart), 0, 1) * s.prompt.length);
    const sendAt = s.sendAt ?? typeEnd + 0.35, sent = lt >= sendAt;
    const a = s.noPop ? { s: 1, o: 1 } : pop(lt, 0, 0.88, 0.5);
    const W = 1400, H = 820, X = 960 - W / 2, Y = 200;
    let inner;
    if (!sent) {
      const caret = Math.floor(lt * 2.4) % 2 === 0 || (typed > 0 && typed < s.prompt.length);
      const full = typed >= s.prompt.length;
      inner = `<div class="greet" style="position:absolute;left:0;right:0;top:200px;justify-content:center">${claudeMark(70)}<span>${esc(s.greeting ?? "How can I help you today?")}</span></div>
        <div class="input" style="left:120px;right:120px;top:330px;min-height:190px">${typed === 0 ? `<span style="color:#8d8b85">${esc(s.placeholder ?? "How can I help you today?")}</span>` : esc(s.prompt.slice(0, typed))}${caret ? `<span class="caret"></span>` : ""}
          <div style="position:absolute;left:30px;bottom:22px;width:48px;height:48px;border-radius:12px;border:1px solid rgba(255,255,255,.14);display:grid;place-items:center;color:#a8a49b;font-size:30px">+</div>
          <div style="position:absolute;right:120px;bottom:30px;font-size:22px;color:#a8a49b">Claude</div>
          <div style="position:absolute;right:24px;bottom:20px;width:56px;height:56px;border-radius:14px;background:${full ? ORANGE : "#4a4844"};display:grid;place-items:center;color:#fff;font-size:30px;transform:scale(${full && lt > sendAt - 0.15 ? 0.88 : 1})">↑</div></div>`;
    } else {
      const st = lt - sendAt, think = s.think ?? 0.55;
      const items = s.reply.items ?? [], para = s.reply.text ?? "";
      const words = (s.reply.intro + (items.length ? " ¶ " + items.join(" ¶ ") : para ? " ¶ " + para : "")).split(" ");
      const shown = Math.floor(clamp((st - think) * (s.wps ?? 16), 0, words.length));
      let k = 0, intro = [], parts = (items.length ? items : [para]).map(() => []), cur = -1;
      for (const w of words) { if (k++ >= shown) break; if (w === "¶") { cur++; continue; } (cur < 0 ? intro : parts[cur]).push(w); }
      const body = items.length
        ? `<ol>${parts.map((it, j) => { if (!it.length) return ""; const pk = s.pick === j && lt >= (s.pickAt ?? 99) ? easeOut((lt - s.pickAt) / 0.3) : 0;
            return `<li style="margin:6px 0;${pk ? `background:rgba(217,119,87,${0.22 * pk});outline:3px solid rgba(217,119,87,${pk});border-radius:12px;padding:2px 12px;transform:scale(${1 + 0.04 * pk});transform-origin:0 50%;color:#fff` : ""}">${esc(it.join(" "))}</li>`; }).join("")}</ol>`
        : `<p style="margin:14px 0 0;font-style:italic;color:#e3dfd6">${esc(parts[0].join(" "))}</p>`;
      const spin = `<div style="transform:rotate(${lt * 160}deg);display:inline-block">${claudeMark(44)}</div>`;
      const mark = st < think ? `<div style="display:flex;gap:16px;align-items:center;color:#a8a49b;font-size:28px;font-family:Inter">${spin}<span>Thinking…</span></div>` : `<div style="margin-bottom:8px">${claudeMark(44)}</div>`;
      const lines = Math.ceil(s.prompt.length / 50);
      inner = `<div class="bubble" style="top:52px;opacity:${clamp(st / 0.2)};transform:translateY(${(1 - easeOut(st / 0.3)) * 30}px)">${esc(s.prompt)}</div>
        <div class="reply" style="top:${70 + lines * 48 + 76}px">${mark}${esc(intro.join(" "))}${body}</div>`;
    }
    return { bg: "dark", html: `<div class="chat" style="left:${X}px;top:${Y}px;width:${W}px;height:${H}px;opacity:${a.o};transform:scale(${a.s})">${inner}</div>` };
  },
  // a real screenshot in a browser frame; pages switch at times, a cursor moves and clicks, the view can zoom in
  browser(s, lt) {
    const W = s.w ?? 1560, H = Math.round(W * 900 / 1600) + 58, X = 960 - W / 2, Y = s.y ?? 190;
    const a = pop(lt, 0, 0.9, 0.5);
    const page = [...s.pages].reverse().find((p) => lt >= (p.at ?? 0)) ?? s.pages[0];
    let img = page.img;
    if (page.frames) { const q = clamp((lt - page.typeAt) / (page.typeEnd - page.typeAt)); img = page.frames.replace("{n}", String(Math.round(q * page.count)).padStart(2, "0")); }
    const sc = W / 1600;
    let cx = null, cy = null, down = false;
    if (s.cursor?.length) {
      const c = s.cursor, i = c.findIndex((k) => lt < k.at);
      const A = i <= 0 ? c[Math.max(0, i === -1 ? c.length - 1 : 0)] : c[i - 1], B = i <= 0 ? A : c[i];
      const q = i <= 0 ? 1 : easeInOut((lt - A.at) / (B.at - A.at));
      cx = X + lerp(A.x, B.x, q) * sc; cy = Y + 58 + lerp(A.y, B.y, q) * sc;
      down = c.some((k) => k.click && lt >= k.at && lt < k.at + 0.18);
    }
    const zm = s.zoom ? easeInOut((lt - s.zoom.at) / (s.zoom.dur ?? 0.8)) : 0;
    const zs = lerp(1, s.zoom?.scale ?? 1, zm);
    const ox = s.zoom ? X + s.zoom.x * sc : 960, oy = s.zoom ? Y + 58 + s.zoom.y * sc : 540;
    const tx = s.zoom ? (960 - ox) * zm : 0, ty = s.zoom ? (560 - oy) * zm : 0;
    const wrap = `transform:translate(${tx}px,${ty}px) scale(${zs});transform-origin:${ox}px ${oy}px;`;
    return { bg: "dark", html: `<div class="layer" style="${wrap}">
      <div class="browser" style="left:${X}px;top:${Y}px;width:${W}px;height:${H}px;opacity:${a.o};transform:scale(${a.s})">
        <div class="top"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i>
          <div class="url"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9aa0a6" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>${esc(page.url ?? s.url ?? "tryzyvo.com")}</div></div>
        <img src="${file(img)}"></div>${cx != null ? cursor(cx, cy, down) : ""}</div>${s.zoom ? `<div class="layer" style="background:linear-gradient(180deg,rgba(19,19,20,.96) 0,rgba(19,19,20,.85) 130px,transparent 220px);opacity:${zm}"></div>` : ""}` };
  },
  // Zyvo does the rest: four steps light up with a check, on their own words, then the clip arrives
  pipeline(s, lt) {
    const icons = {
      scene: `<path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/>`,
      camera: `<rect x="2.5" y="6.5" width="13" height="11" rx="2"/><path d="M15.5 10.5 21.5 7v10l-6-3.5"/>`,
      voice: `<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>`,
      captions: `<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M7 12.5h4M13 12.5h4M7 15.5h7"/>`,
    };
    let html = "";
    s.steps.forEach((st, i) => {
      const y = 300 + i * 165, at = s.ats[i], { s: sc, o } = pop(lt, at, 0.7, 0.45), on = lt >= at + 0.25;
      html += `<div style="position:absolute;left:300px;top:${y}px;width:640px;height:130px;border-radius:26px;background:${on ? "#2f3136" : "#262729"};border:2px solid ${on ? "rgba(91,140,255,.65)" : "rgba(255,255,255,.08)"};box-shadow:0 18px 50px rgba(0,0,0,.4);display:flex;align-items:center;gap:30px;padding:0 34px;opacity:${o};transform:scale(${sc})">
        <div style="width:74px;height:74px;border-radius:20px;background:${on ? BLUE : "#3a3b3f"};display:grid;place-items:center"><svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[st.icon]}</svg></div>
        <div style="font-size:42px;font-weight:700;flex:1">${esc(st.label)}</div>
        ${on ? (() => { const c = pop(lt, at + 0.25, 0.2, 0.35); return `<div class="check" style="position:relative;transform:scale(${c.s});opacity:${c.o};box-shadow:none">${tick(30)}</div>`; })() : ""}</div>`;
    });
    html += card({ x: 1430, y: 590, w: 400, clip: s.clip, lt, at: s.clipAt, offset: 6, check: s.clipAt + 0.5 });
    return { bg: "dark", html };
  },
  // every day: a calendar flips MON..SUN and one more video lands in the row each day, with a check
  calendar(s, lt) {
    const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"], per = s.per ?? 0.62;
    const k = Math.min(6, Math.floor(Math.max(0, lt - 0.3) / per)), since = Math.max(0, lt - 0.3) - k * per;
    const a = pop(lt, 0, 0.6), flip = k > 0 ? 1 - easeOut(since / 0.22) : 0;
    let html = `<div style="position:absolute;left:180px;top:330px;width:380px;height:420px;border-radius:40px;background:#fff;box-shadow:0 30px 90px rgba(0,0,0,.55);overflow:hidden;opacity:${a.o};transform:scale(${a.s})">
      <div style="height:110px;background:#ef4444;display:flex;justify-content:center;gap:120px;align-items:center">${"<i style='display:block;width:22px;height:22px;border-radius:50%;background:#b91c1c'></i>".repeat(2)}</div>
      <div style="height:310px;display:grid;place-items:center;font-size:130px;font-weight:900;color:#111;letter-spacing:-0.03em;transform:perspective(600px) rotateX(${flip * 70}deg);transform-origin:50% 0">${days[k]}</div></div>`;
    for (let i = 0; i <= k; i++) {
      const at = 0.3 + i * per + 0.08, x = 700 + i * 160;
      html += card({ x: x + 80, y: 540, w: 150, clip: s.clips[i % s.clips.length], lt, at, offset: 5 + i * 2, check: at + 0.25, border: 4 });
      const { o } = pop(lt, at);
      html += `<div style="position:absolute;left:${x + 80}px;top:740px;transform:translateX(-50%);font:700 20px Inter;color:rgba(255,255,255,.6);opacity:${o}">${days[i]}</div>`;
    }
    return { bg: "dark", html };
  },
  // niches pop in on their words, a row of clips behind
  chips(s, lt) {
    const back_ = s.clips.map((c, i) => card({ x: 560 + i * 400, y: 640, w: 250, clip: c, lt, at: 0.05 + i * 0.1, offset: 6 + i * 2, rot: (i - 1) * 4 })).join("");
    const pos = [[560, 300], [960, 250], [1360, 300], [700, 900], [1220, 900]];
    const chips = s.chips.map((c, i) => { const { s: sc, o } = pop(lt, s.ats[i], 0.3, 0.45); return `<div class="chip" style="left:${pos[i][0]}px;top:${pos[i][1] - 40}px;opacity:${o};transform:translateX(-50%) scale(${sc})"><span class="emoji" style="position:static;font-size:38px">${c.emoji}</span>${esc(c.label)}</div>`; }).join("");
    return { bg: "dark", html: `<div class="layer" style="filter:brightness(.8)">${back_}</div>${chips}` };
  },
  // a big centred line ("And the best part?"), then the answer card
  big(s, lt) {
    const swap = s.subAt != null && lt >= s.subAt;
    const up = swap ? easeOut((lt - s.subAt) / 0.4) : 0;
    let html = `<div class="big" style="top:${lerp(450, 250, up)}px;transform:scale(${lerp(1, 0.6, up)})">${words(s.big, lt)}</div>`;
    if (swap) {
      const { s: sc, o } = pop(lt, s.subAt + 0.1, 0.6, 0.5);
      html += `<div style="position:absolute;left:50%;top:460px;transform:translateX(-50%) scale(${sc});opacity:${o};display:flex;align-items:center;gap:30px;padding:46px 60px;border-radius:36px;background:#fff;color:#111;font-size:66px;font-weight:800;letter-spacing:-0.02em;white-space:nowrap;box-shadow:0 30px 90px rgba(0,0,0,.55)">
        <div class="check" style="position:relative;width:90px;height:90px;box-shadow:none${s.subX ? ";background:#ef4444" : ""}">${s.subX ? `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>` : tick(50)}</div>${esc(s.sub)}</div>`;
    }
    return { bg: "dark", html };
  },
  // the end: a fan of clips, the site name and "link in bio"
  end(s, lt) {
    const fan = s.clips.map((c, i) => { const r = (i - 2) * 9; return card({ x: 960 + (i - 2) * 190, y: 470 + Math.abs(i - 2) * 30, w: 240, clip: c, lt, at: 0.05 + i * 0.08, offset: 6 + i * 2, rot: r, z: 10 - Math.abs(i - 2) }); }).join("");
    const a = pop(lt, 0.5, 0.5), b = pop(lt, 0.8, 0.5);
    return { bg: "dark", html: `${fan}<div style="position:absolute;left:50%;top:790px;transform:translateX(-50%) scale(${a.s});opacity:${a.o};display:flex;gap:22px;align-items:center;padding:26px 50px;border-radius:999px;background:#fff;color:#111;font-size:60px;font-weight:800;letter-spacing:-0.02em;box-shadow:0 24px 70px rgba(0,0,0,.6);z-index:30"><img src="${file(TL.logo)}" style="width:68px;height:68px;object-fit:contain">tryzyvo.com</div>
      <div style="position:absolute;left:50%;top:930px;transform:translateX(-50%) scale(${b.s});opacity:${b.o};font-size:34px;font-weight:600;color:rgba(255,255,255,.8);z-index:30">Link in bio</div>` };
  },
};

/* ---------- the desktop look (video 8, the owner's reference of 2026-11-15): a wavy wallpaper, a menu bar and a dock,
   app windows, a camera that zooms into the screen, yellow boxes, dark label pills and big white + yellow titles ---------- */
const YEL = "#ffd21f";
const WALL = (() => {
  const waves = [[300, 60, 0.0, "#86bdf2"], [400, 80, 1.3, "#f4a7bd"], [500, 90, 2.1, "#ec6f78"], [620, 85, 2.9, "#f39a4f"], [740, 95, 3.8, "#e0533f"], [880, 80, 4.6, "#c23a5c"], [1000, 50, 5.4, "#9e2f63"]];
  const path = ([y0, amp, ph]) => { let d = `M0 ${y0}`; for (let i = 0; i <= 48; i++) { const x = i * 40; d += ` L${x} ${(y0 + Math.sin(x / 520 + ph) * amp + Math.sin(x / 233 + ph * 2) * amp * 0.25).toFixed(1)}`; } return d + " L1920 1080 L0 1080 Z"; };
  return `<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="position:absolute;left:0;top:0"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a74d0"/><stop offset="1" stop-color="#5aa7ea"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#sky)"/>${waves.map((w) => `<path d="${path(w)}" fill="${w[3]}"/>`).join("")}</svg>`;
})();
const DOCK = [
  ["finder", "linear-gradient(#6fd0ff,#1a7cf0)", `<svg width="34" height="30" viewBox="0 0 24 21"><path d="M2 4a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" fill="#fff"/></svg>`],
  ["claude", ORANGE, null],
  ["browser", "linear-gradient(#3ad38a,#109a5c)", `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>`],
  ["code", "linear-gradient(#4b8bff,#2453d6)", `<span style="font:800 24px Inter;color:#fff">&lt;/&gt;</span>`],
  ["terminal", "#1d1d1f", `<span style="font:700 22px Consolas,monospace;color:#3ddc84">&gt;_</span>`],
  ["music", "linear-gradient(#ff6a8a,#ff2d55)", `<span style="font:800 30px Inter;color:#fff">♪</span>`],
];
function menubar(app) {
  return `<div style="position:absolute;left:0;right:0;top:0;height:32px;z-index:70;background:rgba(255,255,255,.28);backdrop-filter:blur(20px);display:flex;align-items:center;gap:26px;padding:0 22px;font:600 15px Inter;color:#111">
    <b style="font-weight:800">${esc(app ?? "Finder")}</b><span>File</span><span>Edit</span><span>View</span><span>Window</span><span>Help</span><span style="margin-left:auto">Sun 15 Nov&nbsp;&nbsp;4:12 PM</span></div>`;
}
function dock(active) {
  const icons = DOCK.map(([k, bg, g]) => `<div style="position:relative;width:62px;height:62px;border-radius:15px;background:${bg};display:grid;place-items:center;box-shadow:0 4px 12px rgba(0,0,0,.25)">${g ?? claudeMark(36, "#fff")}${k === active ? `<i style="position:absolute;bottom:-11px;left:28px;width:6px;height:6px;border-radius:50%;background:#fff"></i>` : ""}</div>`).join("");
  return `<div style="position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:70;display:flex;gap:12px;padding:10px 14px 14px;border-radius:24px;background:rgba(255,255,255,.3);border:1px solid rgba(255,255,255,.35);backdrop-filter:blur(20px)">${icons}</div>`;
}
function win({ x, y, w, h, title = "", body = "", o = 1, sc = 1, z = 5, bg = "#1c1c1e" }) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${z};border-radius:14px;overflow:hidden;background:${bg};border:1px solid rgba(255,255,255,.14);box-shadow:0 40px 120px rgba(0,0,0,.5);opacity:${o};transform:scale(${sc})">
    <div style="height:40px;background:#2c2c2e;display:flex;align-items:center;gap:9px;padding:0 16px;position:relative"><i style="width:13px;height:13px;border-radius:50%;background:#ff5f57"></i><i style="width:13px;height:13px;border-radius:50%;background:#febc2e"></i><i style="width:13px;height:13px;border-radius:50%;background:#28c840"></i>
      <span style="position:absolute;left:0;right:0;text-align:center;font:600 15px Inter;color:#c7c7cc;pointer-events:none">${esc(title)}</span></div>
    <div style="position:absolute;left:0;right:0;top:40px;bottom:0;overflow:hidden">${body}</div></div>`;
}
const hlBox = (x, y, w, h, lt, at, c = YEL) => { if (lt < at) return ""; const p = pop(lt, at, 1.25, 0.35); return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:5px solid ${c};border-radius:12px;z-index:40;opacity:${p.o};transform:scale(${p.s});box-shadow:0 0 30px rgba(255,210,31,.35)"></div>`; };
const tagAt = (text, x, y, lt, at) => { if (lt < at) return ""; const p = pop(lt, at, 0.5, 0.4); return `<div style="position:absolute;left:${x}px;top:${y}px;z-index:45;padding:6px 14px;border-radius:8px;background:${YEL};color:#111;font:800 22px Inter;white-space:nowrap;opacity:${p.o};transform:scale(${p.s});transform-origin:0 50%;box-shadow:0 8px 24px rgba(0,0,0,.4)">${esc(text)}</div>`; };
function pillHTML(p, lt) {
  const q = pop(lt, p.at, 0.6, 0.4), tl = p.pos === "tl";
  const pos = tl ? `left:40px;top:62px;transform:scale(${q.s});transform-origin:0 50%` : `left:50%;top:${p.y ?? 900}px;transform:translateX(-50%) scale(${q.s})`;
  const big = p.big ? "font-size:44px;padding:18px 40px;background:" + ORANGE : "font-size:28px;padding:12px 28px;background:rgba(18,18,20,.92)";
  return `<div style="position:absolute;${pos};z-index:90;display:flex;align-items:center;gap:14px;border-radius:999px;${big};color:#fff;font-family:Inter;font-weight:700;white-space:nowrap;opacity:${q.o};box-shadow:0 14px 40px rgba(0,0,0,.45)">${p.big ? claudeMark(44, "#fff") : `<i style="width:13px;height:13px;border-radius:50%;background:${p.dot ?? ORANGE}"></i>`}${esc(p.text)}</div>`;
}
// the camera: keyframes {at, x, y, s, d}: screen point (x, y) moves to the middle at zoom s (eased over d seconds)
function camAt(cam, lt) {
  let cur = { x: 960, y: 540, s: 1 };
  for (const k of cam) {
    if (lt < k.at) break;
    const q = easeInOut((lt - k.at) / (k.d ?? 0.7));
    cur = { x: lerp(cur.x, k.x ?? 960, q), y: lerp(cur.y, k.y ?? 540, q), s: lerp(cur.s, k.s ?? 1, q) };
  }
  const hw = 960 / cur.s, hh = 540 / cur.s;
  const x = clamp(cur.x, hw, 1920 - hw), y = clamp(cur.y, hh, 1080 - hh);
  return `transform-origin:0 0;transform:translate(${960 - x * cur.s}px,${540 - y * cur.s}px) scale(${cur.s})`;
}
const blurGrid = (clips, lt, dim = 0.5) => {
  let h = "";
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const k = r * 6 + c; h += `<div style="position:absolute;left:${c * 330 - 30}px;top:${r * 290 + 20}px;width:300px;height:260px;border-radius:14px;overflow:hidden;opacity:${dim}"><img src="${frameSrc(clips[k % clips.length], lt, 3 + k * 1.7)}" style="width:100%;height:100%;object-fit:cover"></div>`; }
  return `<div class="layer" style="filter:blur(5px)">${h}</div><div class="layer" style="background:rgba(20,10,30,.35)"></div>`;
};

Object.assign(SCENES, {
  // a window of 9:16 videos, each with a title and its views; boxes and checks land on cue
  grid(s, lt) {
    const n = s.tiles.length, W = s.w ?? 1640, pad = 28, gap = 24, tw = (W - 2 * pad - (n - 1) * gap) / n, th = tw * 16 / 9, x0 = 960 - W / 2, y0 = s.y ?? 150, H = 40 + pad + th + 100;
    let body = "", over = "";
    s.tiles.forEach((t, i) => {
      const x = pad + i * (tw + gap), y = pad, p = s.noPop ? { s: 1, o: 1 } : pop(lt, 0.05 * i, 0.7, 0.45);
      body += `<div style="position:absolute;left:${x}px;top:${y}px;width:${tw}px;opacity:${p.o};transform:scale(${p.s})"><div style="height:${th}px;border-radius:12px;overflow:hidden;background:#000"><img src="${frameSrc(t.clip, lt, t.from ?? 2 + i)}" style="width:100%;height:100%;object-fit:cover"></div>
        <div style="font:700 19px Inter;color:#fff;margin-top:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}</div><div style="font:600 18px Inter;color:#a1a1a6;margin-top:4px">${esc(t.sub)}</div></div>`;
      for (const h of (s.hl ?? []).filter((h) => h.i === i)) over += h.part === "sub" ? hlBox(x0 + x - 10, y0 + 40 + y + th + 38, 150, 40, lt, h.at) : hlBox(x0 + x - 8, y0 + 40 + y - 8, tw + 16, th + 16, lt, h.at);
    });
    const note = "";   // the credit line is drawn once, bottom-left, by renderAt
    return { html: win({ x: x0, y: y0, w: W, h: H, title: s.title, body }) + over + note };
  },
  // a big white line and a yellow line over a blurred wall of videos (e.g. HOW CLAUDE / LEARNED THE STYLE)
  title(s, lt) {
    const a = pop(lt, s.l1At ?? 0.02, 0.6, 0.45), b = pop(lt, s.l2At ?? 0.25, 0.6, 0.45), size = s.size ?? 150;
    const line = (t, c, p, y) => t ? `<div style="position:absolute;left:0;right:0;top:${y}px;text-align:center;font:900 ${size}px Inter;letter-spacing:-0.035em;line-height:1;text-transform:uppercase;color:${c};opacity:${p.o};transform:scale(${p.s});text-shadow:0 10px 50px rgba(0,0,0,.45)">${esc(t)}</div>` : "";
    const y1 = s.l2 ? 540 - size - 10 : 540 - size / 2 - 20;
    return { html: (s.clips ? blurGrid(s.clips, lt) : "") + line(s.l1, s.l1Color ?? "#fff", a, y1) + line(s.l2, YEL, b, 540) };
  },
  // "YES." over six result cards that tick on their words, and one big orange pill
  yes(s, lt) {
    const y = pop(lt, 0.02, 0.4, 0.45);
    let h = `<div style="position:absolute;left:0;right:0;top:70px;text-align:center;font:900 150px Inter;letter-spacing:-0.04em;color:${YEL};opacity:${y.o};transform:scale(${y.s});text-shadow:0 10px 50px rgba(0,0,0,.4)">YES.</div>`;
    s.cards.forEach((c, i) => {
      const x = 150 + (i % 3) * 560, yy = 290 + Math.floor(i / 3) * 340, p = pop(lt, c.at ?? 0.15 + i * 0.07, 0.6, 0.45), done = c.doneAt != null && lt >= c.doneAt;
      h += `<div style="position:absolute;left:${x}px;top:${yy}px;width:520px;height:300px;border-radius:18px;overflow:hidden;background:#1c1c1e;border:1px solid rgba(255,255,255,.18);box-shadow:0 24px 60px rgba(0,0,0,.45);opacity:${p.o};transform:scale(${p.s})">
        <img src="${frameSrc(c.clip, lt, c.from ?? 5 + i * 3)}" style="width:100%;height:100%;object-fit:cover;object-position:50% ${c.pos ?? 55}%">
        <div style="position:absolute;left:0;right:0;bottom:0;height:90px;background:linear-gradient(transparent,rgba(0,0,0,.85))"></div>
        <div style="position:absolute;left:24px;bottom:18px;font:800 32px Inter;color:#fff">${esc(c.label)}</div>
        ${done ? (() => { const q = pop(lt, c.doneAt, 0.2, 0.35); return `<div class="check" style="right:18px;bottom:16px;width:52px;height:52px;transform:scale(${q.s});opacity:${q.o}">${tick(30)}</div>`; })() : ""}</div>`;
    });
    if (s.pillAt != null && lt >= s.pillAt) h += pillHTML({ text: s.pill, at: s.pillAt, big: true, y: 575 }, lt);
    return { html: h };
  },
  // a screenshot in a window; yellow boxes and tags in the screenshot's own pixels
  shot(s, lt) {
    const W = s.w ?? 1560, sc = W / (s.iw ?? 1600), H = Math.round((s.ih ?? 900) * sc) + 40, x0 = 960 - W / 2, y0 = s.y ?? 80, p = s.noPop ? { s: 1, o: 1 } : pop(lt, 0, 0.9, 0.45);
    let over = "";
    for (const b of s.boxes ?? []) over += hlBox(x0 + b.x * sc, y0 + 40 + b.y * sc, b.w * sc, b.h * sc, lt, b.at, b.color);
    for (const t of s.tags ?? []) over += tagAt(t.text, x0 + t.x * sc, y0 + 40 + t.y * sc, lt, t.at);
    return { html: win({ x: x0, y: y0, w: W, h: H, title: s.title, body: `<img src="${file(s.img)}" style="width:100%;display:block">`, o: p.o, sc: p.s }) + over };
  },
  // a video in a window (9:16), with an optional red badge
  player(s, lt) {
    const h = s.h ?? 860, w = Math.round((h - 40) * 9 / 16), x0 = s.x ?? 960 - w / 2, y0 = s.y ?? 70, p = s.noPop ? { s: 1, o: 1 } : pop(lt, 0, 0.85, 0.45);
    const badge = s.badge ? `<div style="position:absolute;left:16px;top:16px;padding:8px 16px;border-radius:10px;background:${s.badgeColor ?? "#ef4444"};font:800 22px Inter;color:#fff">${esc(s.badge)}</div>` : "";
    let side = "";
    (s.notes ?? []).forEach((n, i) => { if (lt >= n.at) { const q = pop(lt, n.at, 0.5, 0.4); side += `<div style="position:absolute;left:${x0 + w + 50}px;top:${y0 + 180 + i * 120}px;display:flex;align-items:center;gap:16px;padding:16px 28px;border-radius:18px;background:rgba(18,18,20,.92);color:#fff;font:800 36px Inter;white-space:nowrap;opacity:${q.o};transform:scale(${q.s});transform-origin:0 50%;box-shadow:0 14px 40px rgba(0,0,0,.45)"><i style="width:16px;height:16px;border-radius:50%;background:${n.color ?? "#ef4444"}"></i>${esc(n.text)}</div>`; } });
    return { html: win({ x: x0, y: y0, w, h, title: s.title, body: `<img src="${frameSrc(s.clip, lt, s.from ?? 0)}" style="width:100%;height:100%;object-fit:cover">${badge}`, o: p.o, sc: p.s }) + side };
  },
  // the camera-move timeline: the video plays on the left, the playhead runs over its frames, joins pop as it passes
  timeline(s, lt) {
    const sp = s.speed ?? 1, t = (s.from ?? 0) + lt * sp, span = s.span ?? 10, X = 690, Y = 300, W = 1100, tw = (W - 80) / span;
    const player = win({ x: 170, y: 110, w: 440, h: 40 + 440 * 16 / 9, title: s.ptitle ?? "", body: `<img src="${frameSrc(s.clip, t, 0)}" style="width:100%;height:100%;object-fit:cover">` });
    let track = "";
    for (let i = 0; i < span; i++) track += `<div style="position:absolute;left:${40 + i * tw}px;top:110px;width:${tw - 4}px;height:${(tw - 4) * 16 / 9}px;border-radius:6px;overflow:hidden;opacity:.85"><img src="${frameSrc(s.clip, i + 0.5, 0)}" style="width:100%;height:100%;object-fit:cover"></div>`;
    for (let i = 0; i <= span; i += 2) track += `<div style="position:absolute;left:${40 + i * tw - 20}px;top:60px;width:40px;text-align:center;font:600 16px Inter;color:#8e8e93">${i}s</div>`;
    let joins = 0;
    for (const m of s.marks) {
      const mx = 40 + (m - (s.from ?? 0)) * tw;
      if (t < m) { track += `<div style="position:absolute;left:${mx - 2}px;top:96px;width:4px;height:${(tw - 4) * 16 / 9 + 28}px;background:rgba(255,255,255,.15)"></div>`; continue; }
      joins++;
      const q = pop((t - m) / sp, 0, 0.3, 0.4);
      track += `<div style="position:absolute;left:${mx - 3}px;top:96px;width:6px;height:${(tw - 4) * 16 / 9 + 28}px;background:${ORANGE};box-shadow:0 0 18px ${ORANGE}"></div><div style="position:absolute;left:${mx}px;top:${300 + (joins % 2) * 46}px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:6px 12px;border-radius:8px;background:${ORANGE};font:800 17px Inter;color:#fff;white-space:nowrap">${esc(s.markLabel ?? "join")}</div>`;
    }
    const px = 40 + (t - (s.from ?? 0)) * tw;
    track += `<div style="position:absolute;left:${px - 2}px;top:86px;width:4px;height:${(tw - 4) * 16 / 9 + 48}px;background:#fff;border-radius:2px"></div><div style="position:absolute;left:${px - 9}px;top:78px;width:18px;height:18px;border-radius:50%;background:#fff"></div>`;
    track += `<div style="position:absolute;left:40px;top:20px;font:800 24px Inter;color:#fff">Joins found: <span style="color:${ORANGE}">${joins}</span>&nbsp;&nbsp;·&nbsp;&nbsp;hard cuts: <span style="color:#3ddc84">0</span></div>`;
    return { html: player + win({ x: X, y: Y, w: W, h: 460, title: s.ttitle ?? "", body: track }) };
  },
  // one big measured number, counting up, with a moving voice waveform
  stat(s, lt) {
    const n = Math.round(s.value * easeOut(clamp((lt - (s.countAt ?? 0.2)) / (s.countDur ?? 1.1)))), p = pop(lt, 0, 0.85, 0.45);
    let bars = "";
    for (let i = 0; i < 64; i++) { const a = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.9 + lt * 7) * Math.sin(i * 0.37 + lt * 3.1)); bars += `<i style="display:inline-block;width:9px;margin:0 3px;height:${Math.round(10 + a * 120)}px;border-radius:5px;background:${i / 64 < clamp(lt / 3) ? ORANGE : "#4a4a4f"};vertical-align:middle"></i>`; }
    const body = `<div style="text-align:center;padding-top:40px"><div style="font:900 220px Inter;letter-spacing:-0.05em;line-height:1;color:#fff">${n}</div><div style="font:800 40px Inter;letter-spacing:.1em;color:${YEL};margin-top:10px">${esc(s.label)}</div><div style="margin-top:46px;height:140px">${bars}</div></div>`;
    return { html: win({ x: 360, y: 150, w: 1200, h: 690, title: s.title, body, o: p.o, sc: p.s }) };
  },
  // a text/markdown file in an editor; the current line gets a yellow bar on its word
  doc(s, lt) {
    const p = pop(lt, 0, 0.88, 0.45), cur = [...(s.marks ?? [])].reverse().find((m) => lt >= m.at)?.line;
    const rows = s.lines.map((l, i) => { const on = i === cur, m = l.match(/^([A-Z][A-Z0-9 x-]*:)(.*)$/);
      return `<div style="display:flex;gap:26px;padding:10px 24px;font:500 30px Consolas,'Courier New',monospace;line-height:1.35;color:${on ? "#fff" : "#a9a9b0"};background:${on ? "rgba(255,210,31,.16)" : "transparent"};border-left:6px solid ${on ? YEL : "transparent"}"><span style="color:#5d5d63;width:34px;text-align:right">${i + 1}</span><span>${m ? `<b style="color:${ORANGE}">${esc(m[1])}</b>${esc(m[2])}` : esc(l)}</span></div>`; }).join("");
    return { html: win({ x: 150, y: 150, w: 1620, h: 720, title: s.title, body: `<div style="padding-top:26px">${rows}</div>`, o: p.o, sc: p.s }) };
  },
  // the kit's code: a file list (rows light up on their words), the code scrolling, and a preview of what it renders
  code(s, lt) {
    const p = pop(lt, 0, 0.9, 0.45);
    const files = s.files.map((f) => { const m = (s.fileMarks ?? []).find((k) => k.name === f), on = m && lt >= m.at; return `<div style="padding:7px 16px;border-radius:7px;font:600 19px Inter;color:${on ? "#111" : "#b8b8bd"};background:${on ? YEL : "transparent"}">${esc(f)}</div>`; }).join("");
    const code = s.code.map((l, i) => `<div style="white-space:pre;font:500 18px Consolas,monospace;line-height:1.55;color:${/^\s*\/\//.test(l) ? "#6a9955" : "#d4d4d4"}"><span style="display:inline-block;width:40px;color:#5d5d63">${i + 1}</span>${esc(l)}</div>`).join("");
    const body = `<div style="position:absolute;left:0;top:0;bottom:0;width:220px;background:#232325;padding:16px 10px">${files}</div><div style="position:absolute;left:236px;right:10px;top:16px;transform:translateY(${-lt * 14}px)">${code}</div>`;
    const prev = win({ x: 1250, y: 90, w: 470, h: 40 + 470 * 16 / 9, title: s.ptitle ?? "Preview", body: `<img src="${frameSrc(s.clip, lt, s.from ?? 0)}" style="width:100%;height:100%;object-fit:cover">`, z: 6 });
    let tags = "";
    (s.tags ?? []).forEach((t, i) => { tags += tagAt(t.text, 1190, 260 + i * 70, lt, t.at); });
    return { html: win({ x: 90, y: 110, w: 1130, h: 800, title: s.title, body, o: p.o, sc: p.s }) + prev + tags };
  },
  // video 9B: the real page at phone size in a phone frame on a light stage; a finger taps on cue (page px, 390 x 844),
  // the screen can zoom; the step stepper on top and the step's words on the right
  phone(s, lt) {
    const SH = 860, SW = Math.round(SH * 390 / 844), B = 16, x0 = (s.x ?? 620) - SW / 2 - B, y0 = 150, p = s.noPop ? { s: 1, o: 1 } : pop(lt, 0, 0.85, 0.5);
    const page = [...s.pages].reverse().find((q) => lt >= (q.at ?? 0)) ?? s.pages[0];
    const k = SW / 390, px = (x) => x0 + B + x * k, py = (y) => y0 + B + y * k;
    const zm = s.zoom ? easeInOut((lt - s.zoom.at) / (s.zoom.dur ?? 0.6)) * (s.zoom.out != null ? 1 - easeInOut((lt - s.zoom.out) / 0.5) : 1) : 0;
    const zs = lerp(1, s.zoom?.scale ?? 1, zm), ox = s.zoom ? px(s.zoom.x) : 0, oy = s.zoom ? py(s.zoom.y) : 0;
    let taps = "";
    for (const t of s.taps ?? []) {
      const d = lt - t.at;
      if (d < -0.35 || d > 0.7) continue;
      const come = clamp((d + 0.35) / 0.35), ring = clamp(d / 0.5);
      taps += `<div style="position:absolute;left:${px(t.x) - 34}px;top:${py(t.y) - 34}px;width:68px;height:68px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(30,40,90,.35);opacity:${d < 0 ? come : 1 - ring};transform:scale(${d < 0 ? lerp(1.4, 1, come) : lerp(0.85, 0.7, ring)});z-index:30"></div>`;
      if (d >= 0) taps += `<div style="position:absolute;left:${px(t.x) - 40}px;top:${py(t.y) - 40}px;width:80px;height:80px;border-radius:50%;border:4px solid #3b5bfd;opacity:${1 - ring};transform:scale(${lerp(0.5, 1.6, ring)});z-index:30"></div>`;
    }
    const frame = `<div style="position:absolute;left:${x0}px;top:${y0}px;width:${SW + 2 * B}px;height:${SH + 2 * B}px;border-radius:64px;background:#0d0d10;box-shadow:0 0 0 3px #3a3a42,0 50px 120px rgba(40,50,120,.35);opacity:${p.o};transform:scale(${p.s})">
      <div style="position:absolute;left:${B}px;top:${B}px;width:${SW}px;height:${SH}px;border-radius:50px;overflow:hidden;background:#000"><img src="${file(page.img)}" style="width:100%;display:block;transform:translateY(${-(page.scroll ?? 0) * k}px)"></div>
      <div style="position:absolute;left:50%;top:${B + 12}px;transform:translateX(-50%);width:118px;height:34px;border-radius:20px;background:#000"></div></div>`;
    const wrapZ = s.zoom ? `transform:translate(${(960 - ox) * zm * 0.0}px,${(540 - oy) * zm * 0.6}px) scale(${zs});transform-origin:${ox}px ${oy}px;` : "";
    // the stepper and the words
    const steps = (s.steps ?? []).map((t, i) => { const on = i === s.cur, done = i < s.cur; return `<div style="display:flex;align-items:center;gap:10px;padding:10px 20px 10px 12px;border-radius:999px;background:${on ? "#3b5bfd" : "#fff"};color:${on ? "#fff" : done ? "#3b5bfd" : "#7a7f99"};font:800 22px Inter;box-shadow:0 8px 24px rgba(40,50,120,.12)"><span style="width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:${on ? "rgba(255,255,255,.22)" : "#eef0ff"};font-size:17px">${done ? "✓" : "0" + (i + 1)}</span>${esc(t)}</div>`; }).join("");
    const st = pop(lt, 0.05, 0.6, 0.45);
    let side = s.step ? `<div style="position:absolute;left:1000px;top:250px;font:900 92px Inter;letter-spacing:-0.04em;color:#151735;opacity:${st.o};transform:scale(${st.s});transform-origin:0 50%">${esc(s.step)} <span style="background:#3b5bfd;color:#fff;padding:0 18px;border-radius:16px">${esc(s.stepEm ?? "")}</span></div>` : "";
    (s.notes ?? []).forEach((n, i) => { if (lt < n.at) return; const q = pop(lt, n.at, 0.5, 0.4); side += `<div style="position:absolute;left:1000px;top:${400 + i * 92}px;display:flex;align-items:center;gap:18px;padding:16px 28px;border-radius:20px;background:#fff;color:#151735;font:800 36px Inter;white-space:nowrap;opacity:${q.o};transform:scale(${q.s});transform-origin:0 50%;box-shadow:0 14px 40px rgba(40,50,120,.14)"><span style="width:16px;height:16px;border-radius:50%;background:${n.color ?? "#3b5bfd"}"></span>${esc(n.text)}</div>`; });
    return { bg: "lav", html: `<div style="position:absolute;left:0;right:0;top:46px;display:flex;justify-content:center;gap:14px">${steps}</div><div class="layer" style="${wrapZ}">${frame}${taps}</div>${side}`, noHeadline: !s.headline };
  },
  // the end: "Did this help you?" and the three buttons popping on their words
  cta(s, lt) {
    const a = pop(lt, 0.02, 0.6, 0.45);
    let h = `<div style="position:absolute;left:0;right:0;top:300px;text-align:center;font:900 120px Inter;letter-spacing:-0.035em;color:#fff;opacity:${a.o};transform:scale(${a.s});text-shadow:0 10px 50px rgba(0,0,0,.4)">${esc(s.text ?? "Did this help you?")}</div>`;
    const btn = [["👍  Like", "#2f6bff"], ["Subscribe", "#ff0033"], ["↗  Share", "#22c55e"]];
    btn.forEach(([t, c], i) => { const at = s.ats?.[i] ?? 0.4 + i * 0.3; if (lt < at) return; const q = pop(lt, at, 0.3, 0.4); h += `<div style="position:absolute;left:${960 + (i - 1) * 330 - 140}px;top:500px;width:280px;text-align:center;padding:24px 0;border-radius:999px;background:${c};font:800 44px Inter;color:#fff;opacity:${q.o};transform:scale(${q.s});box-shadow:0 18px 50px rgba(0,0,0,.4)">${t}</div>`; });
    if (s.siteAt != null && lt >= s.siteAt) { const q = pop(lt, s.siteAt, 0.5, 0.4); h += `<div style="position:absolute;left:50%;top:680px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};display:flex;gap:16px;align-items:center;padding:16px 34px;border-radius:999px;background:#fff;color:#111;font:800 38px Inter;box-shadow:0 18px 50px rgba(0,0,0,.4)"><img src="${file(TL.logo)}" style="width:46px;height:46px;object-fit:contain">tryzyvo.com</div>`; }
    return { html: h };
  },
});

/* ---------- video 10: the "made it with Claude" creator look (the owner's reference of 2026-11-17), in 16:9 AND 9:16.
   A black stage with floating reels, rolling counters on paper cards, a talking blocky host on a turning sunburst,
   sticky notes, a Claude terminal, problem -> fix cards, the result with a running time, captions with one yellow word ---------- */
let CAPS = [];
const SZ = () => ({ W: TL.W ?? 1920, H: TL.H ?? 1080, V: (TL.H ?? 1080) > (TL.W ?? 1920) });
function chunkWords(ws) {
  const out = []; let cur = [];
  ws.forEach((w, i) => {
    cur.push(w);
    const nx = ws[i + 1], brk = /[.!?,:;]$/.test(w.w) || cur.length >= 3 || !nx || nx.t - w.e > 0.45;
    if (brk) { out.push(cur); cur = []; }
  });
  return out.map((c) => { const clean = (x) => x.w.replace(/[^A-Za-z0-9'%$.]/g, ""); const key = [...c].sort((a, b) => clean(b).length - clean(a).length)[0]; return { t: c[0].t, e: c.at(-1).e, words: c.map((x) => ({ w: x.w.replace(/["“”]/g, ""), key: x === key && clean(x).length > 3 })) }; });
}
function captionHTML(t, capY) {
  const { W, H, V } = SZ();
  const c = [...CAPS].reverse().find((x) => t >= x.t - 0.04);
  if (!c || t > c.e + 0.6) return "";
  const nx = CAPS[CAPS.indexOf(c) + 1]; if (nx && t >= nx.t - 0.04) return "";
  const q = easeOut((t - c.t + 0.04) / 0.12), fs = V ? 74 : 54;
  return `<div style="position:absolute;left:40px;right:40px;top:${capY ?? (V ? H * 0.72 : H - 150)}px;z-index:120;text-align:center;font:900 ${fs}px Inter;letter-spacing:-0.01em;transform:scale(${lerp(0.88, 1, q)});opacity:${q}">${c.words.map((w) => `<span style="color:${w.key ? "#ffd21f" : "#fff"};-webkit-text-stroke:${V ? 10 : 8}px #000;paint-order:stroke fill;margin:0 0.14em">${esc(w.w)}</span>`).join("")}</div>`;
}
const PAPER = "#f3f0e8";
function paper({ x, y, w, text, sub, lt, at, rot = 0, size = 44, anchor = "c", z = 20, strike = null, strikeText = null, color = "#151515", label = null, labelColor = "#ef4444" }) {
  if (lt < at) return "";
  const p = pop(lt, at, 0.55, 0.45), tx = anchor === "c" ? "translateX(-50%)" : anchor === "r" ? "translateX(-100%)" : "";
  const st = strike != null && lt >= strike ? (() => { const q = pop(lt, strike, 0.4, 0.4); return `<div style="position:absolute;left:12px;bottom:-34px;display:flex;align-items:center;gap:8px;padding:6px 16px;border-radius:999px;background:#2a5bff;color:#fff;font:800 ${size * 0.55}px Inter;transform:scale(${q.s}) rotate(-4deg);opacity:${q.o}"><span style="font-size:1.1em">✕</span>${esc(strikeText ?? "not me")}</div>`; })() : "";
  const lab = label ? `<div style="display:inline-block;margin-bottom:10px;padding:4px 12px;border-radius:8px;background:${labelColor};color:#fff;font:900 ${size * 0.45}px Inter;letter-spacing:.08em">${esc(label)}</div>` : "";
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;z-index:${z};transform:${tx} rotate(${rot}deg) scale(${p.s});opacity:${p.o};transform-origin:50% 50%">
    <div style="background:${PAPER};border-radius:10px;padding:${size * 0.5}px ${size * 0.6}px;box-shadow:0 22px 50px rgba(0,0,0,.45);color:${color}">${lab}${sub ? `<div style="font:600 ${size * 0.42}px Inter;color:#8a8478;margin-bottom:4px">${esc(sub)}</div>` : ""}<div style="font:800 ${size}px Inter;letter-spacing:-0.02em;line-height:1.15">${esc(text)}</div></div>${st}</div>`;
}
const reel = (clip, x, y, w, lt, offset, extra = "") => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${w * 16 / 9}px;border-radius:${w * 0.07}px;overflow:hidden;background:#111;box-shadow:0 16px 40px rgba(0,0,0,.55);${extra}"><img src="${frameSrc(clip, lt, offset)}" style="width:100%;height:100%;object-fit:cover"></div>`;
const fmtN = (n) => Math.round(n).toLocaleString("en-US");
function sunburst(color, lt) {
  const C = { blue: ["#2f5dff", "#2650ee"], red: ["#ff4d26", "#ec3f1a"], yellow: ["#ffc61f", "#ffb400"], purple: ["#7b4dff", "#6a3cf0"] }[color] ?? ["#2f5dff", "#2650ee"];
  const { V } = SZ();
  return `<div class="layer" style="background:repeating-conic-gradient(from ${lt * 6}deg at 50% ${V ? 62 : 75}%, ${C[0]} 0deg 9deg, ${C[1]} 9deg 18deg)"></div><div class="layer" style="background:radial-gradient(ellipse 70% 70% at 50% ${V ? 60 : 70}%, transparent 40%, rgba(0,0,0,.28) 100%)"></div>`;
}
// the presenter's mouth: the letter being spoken picks the shape (closed m/b/p, teeth f/v, round o/u/w, open a/e/i),
// the voice's loudness opens it
function mouthHTML(hw, k, t, m) {
  const vz = TL.vis?.[Math.floor(t * 30)] ?? 1, open = m > 0.06;
  let mw = 100, mh = 14 + m * 54, mr = 26, teeth = false;
  if (!open || vz === 0 || vz === 4) { mw = 72; mh = 9; mr = 5; }
  else if (vz === 2) { mw = 52; mh = 22 + m * 46; mr = 40; }
  else if (vz === 3) { mw = 86; mh = 18 + m * 14; mr = 10; teeth = true; }
  return `<div style="position:absolute;left:${hw / 2 - mw * k / 2}px;top:${(234 - mh / 2) * k}px;width:${mw * k}px;height:${mh * k}px;border-radius:${mr * k}px;background:#4a1f1f;overflow:hidden">${teeth ? `<div style="position:absolute;left:0;right:0;top:0;height:${7 * k}px;background:#fff"></div>` : ""}${open && vz !== 3 && vz !== 4 && vz !== 0 ? `<div style="position:absolute;left:${(mw / 2 - 22) * k}px;bottom:-${8 * k}px;width:${44 * k}px;height:${20 * k}px;border-radius:50%;background:#e2655e"></div>` : ""}</div>`;
}
// the host: a blocky kid of our own (Milo's stripes), the mouth opens with the narrator's loudness, blinks, bobs
function host(cx, bottom, k, t, mood = "talk", expressive = false) {
  const e = TL.env?.[Math.floor(t * 30)] ?? 0, e2 = TL.env?.[Math.floor(t * 30) + 1] ?? e, m = (e + e2) / 2;
  const blink = expressive ? 1 - 0.94 * Math.max(0, 1 - Math.abs(((t + 2.1) % 3.3) - 0.14) / 0.14) : (t % 3.3) < 0.12 ? 0.1 : 1;
  const bob = Math.sin(t * 2.2) * 6 * k + m * 10 * k, look = Math.sin(t * 0.7) * 4 * k;
  const turn = expressive ? Math.sin(t * 1.4) * 1.8 + m * 1.2 : 0;
  const brow = mood === "smug" ? 10 : mood === "mad" ? -14 : mood === "wow" ? -6 : 0, lid = mood === "smug" ? 0.55 : 1;
  const hw = 330 * k, hh = 300 * k, tw = 470 * k, th = 360 * k, ex = 64 * k;
  const eye = (side) => `<div style="position:absolute;left:${hw / 2 + side * ex - 46 * k}px;top:${112 * k}px;width:${92 * k}px;height:${92 * k}px;border-radius:50%;background:#fff;border:${6 * k}px solid #1a1a1a;overflow:hidden;transform:scaleY(${blink * lid});transform-origin:50% 70%"><div style="position:absolute;left:${30 * k + look}px;top:${30 * k}px;width:${32 * k}px;height:${32 * k}px;border-radius:50%;background:#111"></div></div>
    <div style="position:absolute;left:${hw / 2 + side * ex - 44 * k}px;top:${(mood === "wow" ? 78 : 88) * k}px;width:${88 * k}px;height:${14 * k}px;border-radius:${7 * k}px;background:#2b1d14;transform:rotate(${side * brow}deg)"></div>`;
  const hair = [0, 1, 2, 3, 4, 5].map((i) => `<div style="position:absolute;left:${(-10 + i * 62) * k}px;top:${-58 * k}px;width:${80 * k}px;height:${90 * k}px;background:#3a271b;clip-path:polygon(50% 0, 100% 100%, 0 100%);transform:rotate(${(i - 2.5) * 9}deg)"></div>`).join("");
  return `<div style="position:absolute;left:${cx - tw / 2}px;top:${bottom - th - hh + 30 * k}px;width:${tw}px;height:${th + hh}px;transform:translateY(${bob}px);z-index:10">
    <div style="position:absolute;left:0;top:${hh - 20 * k}px;width:${tw}px;height:${th + 40 * k}px;border-radius:${40 * k}px ${40 * k}px 0 0;background:repeating-linear-gradient(90deg,#86c04a 0 ${34 * k}px,#d9ea6e ${34 * k}px ${68 * k}px);box-shadow:inset 0 ${18 * k}px 0 rgba(0,0,0,.12), inset ${-30 * k}px 0 ${50 * k}px rgba(20,30,90,.25), ${10 * k}px 0 ${40 * k}px rgba(110,160,255,.4)"></div>
    <div style="position:absolute;left:${(tw - hw) / 2}px;top:0;width:${hw}px;height:${hh}px;border-radius:${48 * k}px;background:#efbd8c;transform:rotate(${turn}deg);transform-origin:50% 85%;box-shadow:inset 0 -${14 * k}px 0 rgba(0,0,0,.08), inset ${-22 * k}px 0 ${34 * k}px rgba(40,60,150,.16), ${9 * k}px ${-4 * k}px ${34 * k}px rgba(110,160,255,.5)">
      ${hair}${eye(-1)}${eye(1)}
      ${mouthHTML(hw, k, t, m)}
      <div style="position:absolute;left:${hw / 2 - 128 * k}px;top:${200 * k}px;width:${44 * k}px;height:${22 * k}px;border-radius:50%;background:rgba(255,110,110,.35)"></div><div style="position:absolute;left:${hw / 2 + 84 * k}px;top:${200 * k}px;width:${44 * k}px;height:${22 * k}px;border-radius:50%;background:rgba(255,110,110,.35)"></div></div></div>`;
}

Object.assign(SCENES, {
  // the opening: reels float onto a black stage; "Millions"; one card flies to the middle; counters roll on paper cards
  reelwall(s, lt) {
    const { W, H, V } = SZ(), cols = V ? 4 : 8, rows = V ? 5 : 2, cw = V ? 230 : 200, gx = (W - cols * cw) / (cols + 1), ch = cw * 16 / 9, gy = V ? (H - rows * ch) / (rows + 1) : 70;
    const dim = s.bigAt != null && lt >= s.bigAt ? easeOut((lt - s.bigAt) / 0.4) : 0, hero = s.hero && lt >= s.hero.at ? easeInOut((lt - s.hero.at) / 0.55) : 0;
    let html = "";
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, at = (s.first ?? 0) + i * (s.every ?? 0.05) * (i < 4 ? 3 : 1), q = back((lt - at) / 0.5), o = clamp((lt - at) / 0.12);
      if (o <= 0) continue;
      const x = gx + c * (cw + gx) + Math.sin(i * 1.7 + lt * 0.8) * 6, y = (V ? gy : (H - rows * ch - gy) / 2) + r * (ch + gy) + Math.cos(i * 1.3 + lt * 0.9) * 8;
      html += reel(s.clips[i % s.clips.length], x, y, cw, lt, 2 + (i * 1.9) % 9, `opacity:${o * (1 - 0.55 * Math.max(dim, hero))};transform:scale(${lerp(0.6, 1, q)}) rotate(${((i * 37) % 9) - 4}deg);filter:blur(${Math.max(dim, hero) * 3}px)`);
    }
    if (dim > 0 && !(hero > 0.5)) { const q = pop(lt, s.bigAt, 0.7, 0.5); html += `<div style="position:absolute;left:0;right:0;top:${H / 2 - (V ? 120 : 110)}px;text-align:center;font:900 ${V ? 190 : 210}px Inter;letter-spacing:-0.05em;color:#fff;opacity:${q.o * (1 - hero * 2)};transform:scale(${q.s});filter:blur(${(1 - q.o) * 10}px);text-shadow:0 10px 60px rgba(0,0,0,.6);z-index:30">${esc(s.big)}</div>`; }
    if (hero > 0) {
      const hw = V ? 560 : 400, hh = hw * 16 / 9, hx = (V ? W / 2 : W * 0.38) - hw / 2, hy = (H - hh) / 2 - (V ? 120 : 0);
      const src = s.hero.img ? file(s.hero.img) : frameSrc(s.hero.clip, lt - s.hero.at, s.hero.from ?? 0);
      html += `<div style="position:absolute;left:${hx}px;top:${hy}px;width:${hw}px;height:${hh}px;border-radius:${hw * 0.06}px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,.8);transform:translateY(${(1 - hero) * 300}px) scale(${lerp(0.5, 1, hero)});opacity:${hero};z-index:40"><img src="${src}" style="width:100%;height:100%;object-fit:cover"></div>`;
      if (s.hero.tag && lt >= s.hero.tagAt) { const q = pop(lt, s.hero.tagAt, 0.4, 0.45); html += `<div style="position:absolute;left:${hx + hw * 0.35}px;top:${hy + hh * 0.42}px;z-index:50;font:400 ${V ? 84 : 64}px 'Instrument Serif',serif;font-style:italic;color:#fff;text-shadow:0 4px 24px rgba(0,0,0,.8);transform:rotate(-14deg) scale(${q.s});opacity:${q.o};white-space:nowrap">${esc(s.hero.tag)}</div>`; }
      (s.counters ?? []).forEach((c, i) => {
        if (lt < c.at) return;
        const n = c.value * easeOut(clamp((lt - c.at) / (c.dur ?? 0.9))), x = V ? W / 2 + (i - 0.5) * 420 : hx + hw + 40, y = V ? hy + hh + 50 : hy + 40 + i * 150;
        html += paper({ x, y, w: V ? 380 : 380, text: fmtN(n) + (c.plus ? "+" : ""), sub: c.label, lt, at: c.at, rot: i % 2 ? 3 : -3, size: V ? 62 : 64, anchor: V ? "c" : "l", z: 60 });
      });
    }
    return { bg: "dark", html: `<div class="layer" style="background:#0a0a0b"></div>${html}` };
  },
  // the host talking on a turning sunburst; sticky notes pop on cue (a note can get a blue "not me" strike)
  hostcard(s, lt) {
    const { W, H, V } = SZ(), t = s.start + lt, k = V ? 1.45 : 1.05;
    let html = sunburst(s.color ?? "blue", lt) + host(V ? W / 2 : W * (s.hx ?? 0.5), H + 40, k, t, s.mood);
    for (const n of s.notes ?? []) {
      const side = n.side ?? "l", x = V ? W / 2 : side === "l" ? W * 0.2 : side === "r" ? W * 0.8 : W / 2, y = V ? (n.vy ?? 260) : (n.y ?? 260);
      html += paper({ x, y, w: n.w ?? (V ? 720 : 470), text: n.text, sub: n.sub, lt, at: n.at, rot: n.rot ?? (side === "l" ? -4 : 4), size: n.size ?? (V ? 60 : 46), strike: n.strike, strikeText: n.strikeText, label: n.label, labelColor: n.labelColor, z: 30 });
    }
    return { bg: "dark", html };
  },
  // a dark Claude window typing its log; reel cards land beside it; a frame counter runs
  claudeterm(s, lt) {
    const { W, H, V } = SZ(), ww = V ? 960 : 980, wh = V ? 820 : 640, wx = V ? (W - ww) / 2 : 180, wy = V ? 260 : (H - wh) / 2 - 20, p = pop(lt, 0, 0.9, 0.45);
    const rows = (s.lines ?? []).filter((l) => lt >= l.at).map((l) => {
      const typed = l.kind === "prompt" ? l.text.slice(0, Math.floor(clamp((lt - l.at) / (l.dur ?? 1.2)) * l.text.length)) : l.text;
      const c = l.kind === "prompt" ? "#ece9e1" : l.kind === "ok" ? "#7ee787" : "#9a978f";
      const txt = l.counter ? l.text.replace("{n}", fmtN(Math.min(l.counter[1], l.counter[0] + (lt - l.at) * l.counter[2]))) : typed;
      return `<div style="font:500 ${V ? 30 : 24}px 'JetBrains Mono',Consolas,monospace;color:${c};margin:${l.kind === "prompt" ? "0 0 22px" : "6px 0"};${l.kind === "prompt" ? `background:#2a2a28;border:1px solid #3a3a37;border-radius:12px;padding:16px 20px;` : ""}">${l.kind === "prompt" ? "" : l.kind === "ok" ? "✓ " : "› "}${esc(txt)}</div>`;
    }).join("");
    let html = `<div style="position:absolute;left:${wx}px;top:${wy}px;width:${ww}px;height:${wh}px;border-radius:16px;background:#1f1f1d;border:1px solid #34342f;box-shadow:0 40px 100px rgba(0,0,0,.7);opacity:${p.o};transform:scale(${p.s});overflow:hidden">
      <div style="height:44px;background:#262624;display:flex;align-items:center;gap:9px;padding:0 16px"><i style="width:13px;height:13px;border-radius:50%;background:#ff5f57;display:block"></i><i style="width:13px;height:13px;border-radius:50%;background:#febc2e;display:block"></i><i style="width:13px;height:13px;border-radius:50%;background:#28c840;display:block"></i><span style="margin-left:12px;display:flex;gap:10px;align-items:center;font:600 17px Inter;color:#a8a49b">${claudeMark(20)} Claude</span></div>
      <div style="padding:26px 30px">${rows}</div></div>`;
    (s.cards ?? []).forEach((c, i) => { if (lt < c.at) return; const q = pop(lt, c.at, 0.4, 0.5); const cw = V ? 210 : 170, x = V ? 70 + i * (cw + 26) : wx + ww + 50 + (i % 2) * (cw + 24), y = V ? wy + wh + 60 : 140 + Math.floor(i / 2) * (cw * 16 / 9 + 24); html += reel(c.clip, x, y, cw, lt, 3 + i * 2, `transform:scale(${q.s}) rotate(${(i % 3) * 3 - 3}deg);opacity:${q.o}`); });
    return { bg: "dark", html: `<div class="layer" style="background:#0a0a0b"></div>${html}` };
  },
  // a big paper sheet (a file) whose lines get a yellow marker on their words; optional "Step" title above
  sheet(s, lt) {
    const { W, H, V } = SZ(), w = V ? 940 : 1180, cur = [...(s.marks ?? [])].reverse().find((m) => lt >= m.at)?.line, p = pop(lt, 0, 0.7, 0.5);
    const rows = s.lines.map((l, i) => { const on = i === cur, done = (s.marks ?? []).some((m) => m.line === i && lt >= m.at), m = l.match(/^([A-Z][A-Z0-9 ,.-]*:)(.*)$/);
      return `<div style="padding:${V ? 12 : 9}px 16px;margin:4px 0;border-radius:8px;font:600 ${V ? 38 : 32}px Inter;color:${done || on ? "#151515" : "#9b958a"};background:${on ? "rgba(255,210,31,.75)" : "transparent"}">${m ? `<b style="font-weight:900">${esc(m[1])}</b>${esc(m[2])}` : esc(l)}</div>`; }).join("");
    const title = s.top ? `<div style="position:absolute;left:0;right:0;top:${V ? 150 : 60}px;text-align:center;font:800 ${V ? 64 : 46}px Inter;color:#fff">${esc(s.top)}</div>` : "";
    return { bg: "dark", html: `<div class="layer" style="background:#0a0a0b"></div>${title}<div style="position:absolute;left:${(W - w) / 2}px;top:${V ? 330 : 150}px;width:${w}px;background:${PAPER};border-radius:12px;padding:30px 34px;box-shadow:0 30px 80px rgba(0,0,0,.6);transform:rotate(${s.rot ?? -1.5}deg) scale(${p.s});opacity:${p.o}"><div style="font:700 ${V ? 26 : 20}px 'JetBrains Mono',monospace;color:#8a8478;margin-bottom:12px">${esc(s.file ?? "")}</div>${rows}</div>` };
  },
  // a problem we hit: a red PROBLEM note (+ a real still), then the green FIX note (+ its still) on its word
  problem(s, lt) {
    const { W, H, V } = SZ(), fx = s.fixAt != null && lt >= s.fixAt;
    const img = (src, x, y, w, h, at, rot, bad) => { if (!src || lt < at) return ""; const q = pop(lt, at, 0.6, 0.5); return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:14px;overflow:hidden;box-shadow:0 0 0 6px ${bad ? "#ef4444" : "#22c55e"},0 30px 80px rgba(0,0,0,.6);transform:rotate(${rot}deg) scale(${q.s});opacity:${q.o};background:#000"><img src="${file(src)}" style="width:100%;height:100%;object-fit:${s.fit ?? "cover"};object-position:${s.pos ?? "50% 50%"}"></div>`; };
    let html = `<div class="layer" style="background:#0a0a0b"></div>`;
    if (s.emoji && !s.img) { const q = pop(lt, 0.25, 0.3, 0.5); html += `<div class="emoji" style="position:absolute;left:${V ? W / 2 - 170 : 1300}px;top:${V ? 560 : 170}px;font-size:${V ? 300 : 280}px;line-height:1;opacity:${q.o};transform:scale(${q.s}) rotate(${Math.sin(lt * 3) * 6}deg);filter:drop-shadow(0 20px 40px rgba(0,0,0,.6))${fx ? ";opacity:.25" : ""}">${s.emoji}</div>`; }
    if (V) {
      html += paper({ x: W / 2, y: 180, w: 900, text: s.text, label: s.label ?? "PROBLEM", labelColor: s.labelColor ?? "#ef4444", lt, at: 0.05, rot: -2, size: 52, z: 30 });
      html += img(s.img, 110, 640, 860, s.imgH ?? 640, s.imgAt ?? 0.3, 2, true);
      if (fx) html += paper({ x: W / 2, y: s.img ? 1180 : 760, w: 900, text: s.fix, label: "FIX", labelColor: "#16a34a", lt, at: s.fixAt, rot: 2, size: 50, z: 40 });
      if (fx) html += img(s.fixImg, 140, 1500, 800, 380, s.fixAt + 0.3, -2, false);
    } else {
      html += paper({ x: s.img || s.emoji ? 560 : W / 2, y: 120, w: s.img || s.emoji ? 820 : 1100, text: s.text, label: s.label ?? "PROBLEM", labelColor: s.labelColor ?? "#ef4444", lt, at: 0.05, rot: -2, size: 50, z: 30 });
      html += img(s.img, 1080, 110, 720, s.imgH ?? 470, s.imgAt ?? 0.3, 3, true);
      if (fx) html += paper({ x: s.fixImg ? 560 : W / 2, y: s.img ? 600 : 560, w: s.fixImg ? 820 : 1100, text: s.fix, label: "FIX", labelColor: "#16a34a", lt, at: s.fixAt, rot: 2, size: 46, z: 40 });
      if (fx) html += img(s.fixImg, 1080, 600, 720, 400, s.fixAt + 0.3, -2, false);
    }
    return { bg: "dark", html };
  },
  // the result: the video plays big; a "made with" note on one side, the running time on the other
  result(s, lt) {
    const { W, H, V } = SZ(), ct = Math.max(0, lt + (s.from ?? 0)), mm = Math.floor(ct / 60), ss = Math.floor(ct % 60);
    const vh = V ? H : H - 60, vw = vh * 9 / 16, vx = (W - vw) / 2, vy = V ? 0 : 30;
    let html = `<div class="layer" style="background:#0a0a0b"></div><div style="position:absolute;left:${vx}px;top:${vy}px;width:${vw}px;height:${vh}px;border-radius:${V ? 0 : 18}px;overflow:hidden"><img src="${frameSrc(s.clip, lt, s.from ?? 0)}" style="width:100%;height:100%;object-fit:cover"></div>`;
    const note = `<div style="font:800 ${V ? 30 : 24}px Inter;line-height:1.3">${esc(s.note ?? "Made with Claude + our kit")}</div><div style="font:600 ${V ? 22 : 18}px Inter;color:#8a8478;margin-top:6px">${(s.noteSub ?? []).map(esc).join("<br>")}</div>`;
    if (V) html += `<div style="position:absolute;left:30px;top:60px;width:330px;background:${PAPER};color:#151515;border-radius:10px;padding:18px 20px;transform:rotate(-3deg);box-shadow:0 18px 40px rgba(0,0,0,.5);opacity:.95">${note}</div><div style="position:absolute;right:30px;top:70px;background:${PAPER};color:#151515;border-radius:10px;padding:14px 22px;transform:rotate(3deg);font:900 52px Inter;box-shadow:0 18px 40px rgba(0,0,0,.5)">${mm}:${String(ss).padStart(2, "0")}</div>`;
    else html += `<div style="position:absolute;left:${vx - 420}px;top:${H / 2 - 90}px;width:360px;background:${PAPER};color:#151515;border-radius:10px;padding:22px 24px;transform:rotate(-3deg);box-shadow:0 22px 50px rgba(0,0,0,.6)">${note}</div><div style="position:absolute;left:${vx + vw + 60}px;top:${H / 2 - 70}px;background:${PAPER};color:#151515;border-radius:10px;padding:18px 28px;transform:rotate(3deg);box-shadow:0 22px 50px rgba(0,0,0,.6)"><div style="font:600 18px Inter;color:#8a8478">the full video</div><div style="font:900 72px Inter;letter-spacing:-0.03em">${mm}:${String(ss).padStart(2, "0")}</div></div>`;
    return { bg: "dark", html, noCaps: true };
  },
  // a screenshot card (the real page) on a sunburst, the host small in the corner, notes on cue
  pagecard(s, lt) {
    const { W, H, V } = SZ(), t = s.start + lt, p = pop(lt, 0.05, 0.7, 0.5);
    let iw = V ? 980 : 1240, ih = s.ratio ? iw / s.ratio : iw * 900 / 1600;
    if (s.ratio && ih > (V ? 1100 : 880)) { ih = V ? 1100 : 880; iw = ih * s.ratio; }
    const x = (W - iw) / 2 + (V ? 0 : -120), y = V ? 330 : 90;
    let html = sunburst(s.color ?? "yellow", lt) + host(V ? W / 2 : W - 260, H + 60, V ? 0.9 : 0.62, t, s.mood) +
      `<div style="position:absolute;left:${x}px;top:${y}px;width:${iw}px;height:${ih}px;border-radius:16px;overflow:hidden;box-shadow:0 0 0 6px #fff,0 30px 80px rgba(0,0,0,.45);transform:rotate(-2deg) scale(${p.s});opacity:${p.o};z-index:20"><img src="${file(s.img)}" style="width:100%;height:100%;object-fit:cover;object-position:50% 0"></div>`;
    (s.notes ?? []).forEach((n, i) => { html += paper({ x: V ? W / 2 : 300 + i * 360, y: V ? y + ih + 40 + i * 130 : y + ih - 40 + (i % 2) * 30, w: V ? 760 : 340, text: n.text, lt, at: n.at, rot: i % 2 ? 3 : -3, size: V ? 48 : 36, z: 30 }); });
    return { bg: "dark", html };
  },
});

/* ---------- video 12 ("AI makes these?!"), 9:16: one dark-blue studio behind the presenter all the way through ---------- */
function studioBG(lt) {
  const { W, H } = SZ(), dr = Math.sin(lt * 0.4) * 14;
  let h = `<div class="layer" style="background:radial-gradient(ellipse 95% 60% at 50% 36%, #1d43a0 0%, #10265f 42%, #08112f 78%, #050a1c 100%)"></div>`;
  for (let i = 0; i < 7; i++) { const x = W * (0.06 + i * 0.145) + dr * (0.2 + i * 0.05); h += `<div style="position:absolute;left:${x}px;top:${H * 0.07}px;width:${W * 0.034}px;height:${H * 0.52}px;border-radius:14px;background:linear-gradient(180deg,rgba(90,140,255,${0.05 + 0.05 * (i % 2)}),rgba(150,100,255,.2),rgba(90,140,255,.03));box-shadow:0 0 44px rgba(90,130,255,.28)"></div>`; }
  h += `<img src="${file(TL.logo)}" style="position:absolute;left:${W / 2 - 170}px;top:${H * 0.24}px;width:340px;opacity:.06">`;
  h += `<div style="position:absolute;left:0;right:0;top:${H * 0.75}px;bottom:0;background:linear-gradient(180deg,#0f2058,#060c22)"></div><div style="position:absolute;left:0;right:0;top:${H * 0.75}px;height:3px;background:linear-gradient(90deg,transparent,rgba(120,160,255,.7),transparent)"></div>`;
  h += `<div class="layer" style="background:conic-gradient(from 160deg at 28% -4%, transparent 0deg, rgba(120,160,255,.11) 11deg, transparent 25deg), conic-gradient(from 176deg at 74% -4%, transparent 0deg, rgba(170,120,255,.1) 10deg, transparent 22deg)"></div>`;
  for (let i = 0; i < 16; i++) { const x = (i * 137.5) % W, y = H * 0.08 + ((i * 97) % (H * 0.62)) + Math.sin(lt * 0.6 + i) * 12, r = 18 + (i * 13) % 44; h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${r}px;height:${r}px;border-radius:50%;background:rgba(140,170,255,${0.05 + (i % 3) * 0.03});filter:blur(5px)"></div>`; }
  return h;
}
// words that slam in on their spoken times (s.big.times from the build), with a shake as each lands
function slamWords(b, lt, y, size, color = "#ffd21f") {
  const ws = b.text.split(" "), em = new Set((b.em ?? []).map((x) => x.toLowerCase())); let shake = 0;
  const sp = ws.map((w, i) => { const at = b.times?.[i] ?? (b.at ?? 0.1) + i * (b.step ?? 0.16), x = clamp((lt - at) / 0.14), land = lt - at - 0.14; if (land > 0) shake += Math.exp(-land * 14) * 14;
    const key = w.toLowerCase().replace(/[^a-z0-9.'?!]/g, ""), brk = b.breakAfter?.includes(i - 1) ? `<div style="flex-basis:100%;height:0"></div>` : "";
    return `${brk}<span style="display:inline-block;margin:0 16px;opacity:${clamp(x * 3)};transform:scale(${lerp(2.4, 1, easeOut(x))});filter:blur(${(1 - x) * 12}px);color:${em.has(key) ? color : "#fff"};-webkit-text-stroke:12px #000;paint-order:stroke fill">${esc(w)}</span>`; }).join("");
  const band = b.band ? `<div style="position:absolute;left:0;right:${b.r ? b.r - 40 : 0}px;top:${y - 50}px;height:${size * 1.1 * (1 + (b.breakAfter?.length ?? 0)) + 100}px;background:linear-gradient(180deg,transparent,rgba(5,10,30,.82) 25%,rgba(5,10,30,.82) 75%,transparent);opacity:${clamp((lt - (b.at ?? b.times?.[0] ?? 0)) / 0.15)};z-index:39"></div>` : "";
  return band + `<div style="position:absolute;left:${b.l ?? 40}px;right:${b.r ?? 40}px;top:${y}px;display:flex;flex-wrap:wrap;justify-content:center;font:900 ${size}px Inter;letter-spacing:-0.03em;line-height:1.05;text-transform:uppercase;transform:translate(${Math.sin(lt * 71) * shake}px,${Math.cos(lt * 53) * shake * 0.7}px);z-index:40;text-shadow:0 10px 40px rgba(0,0,0,.5)">${sp}</div>`;
}
const vcard = (inner, x, y, w, h, extra = "", ring = "rgba(255,255,255,.9)") => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:30px;overflow:hidden;background:#000;box-shadow:0 0 0 5px ${ring},0 34px 90px rgba(0,0,0,.65),0 0 70px rgba(90,140,255,.3);${extra}">${inner}</div>`;
const vimg = (src, z = 1, pos = "50% 50%") => `<img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:${pos};transform:scale(${z})">`;

Object.assign(SCENES, {
  // the presenter in the studio (bottom half), with on top: two playing clips, slam words, struck notes or the call to action
  studio(s, lt) {
    if (!SZ().V) return WIDE.studio(s, lt);
    const { W, H } = SZ(), t = s.start + lt;
    const mood = [...(s.moods ?? [])].reverse().find((m) => lt >= m.at)?.mood ?? s.mood ?? "talk";
    let h = studioBG(lt), top = "";
    (s.clips ?? []).forEach((c, i) => { const q = pop(lt, c.at ?? i * 0.1, 0.6, 0.5), cw = c.w ?? 450, ch = c.h ?? 800, x = i ? W / 2 + 14 : W / 2 - 14 - cw, y = c.y ?? 60;
      const src = c.img ? file(c.img) : frameSrc(c.clip, lt, c.from ?? 0);
      top += vcard(vimg(src, lerp(1, 1.06, clamp(lt / 6))) + (c.tag ? `<div style="position:absolute;left:16px;top:16px;padding:7px 16px;border-radius:999px;background:rgba(0,0,0,.62);font:800 22px Inter;color:#fff">${esc(c.tag)}</div>` : ""), x, y, cw, ch, `transform:scale(${q.s}) rotate(${i ? 2.5 : -2.5}deg);opacity:${q.o}`);
      if (c.views && lt >= c.views.at) top += viewsCard(c.views, lt, x + cw / 2, y + ch + 34, 46, cw - 20); });
    for (const n of s.notes ?? []) top += paper({ x: W / 2, y: n.y ?? 260, w: n.w ?? 820, text: n.text, sub: n.sub, lt, at: n.at, rot: n.rot ?? -3, size: n.size ?? 64, strike: n.strike, strikeText: n.strikeText, z: 30 });
    if (s.big) top += slamWords(s.big, lt, s.big.y ?? 330, s.big.size ?? 120, s.big.color);
    if (s.cta && lt >= s.cta.at) {
      const a = pop(lt, s.cta.at, 0.5, 0.45), b = pop(lt, s.cta.at + 0.25, 0.5, 0.45), c = pop(lt, s.cta.at + 0.5, 0.3, 0.5);
      top += `<div style="position:absolute;left:0;right:0;top:150px;text-align:center;font:900 104px Inter;letter-spacing:-0.03em;line-height:1;color:#fff;-webkit-text-stroke:12px #000;paint-order:stroke fill;transform:scale(${a.s});opacity:${a.o}">MAKE YOUR OWN</div>
        <div style="position:absolute;left:0;right:0;top:268px;text-align:center;font:900 112px Inter;letter-spacing:-0.03em;line-height:1;color:#ffd21f;-webkit-text-stroke:12px #000;paint-order:stroke fill;transform:scale(${b.s});opacity:${b.o}">ROBLOX STORIES</div>
        <div style="position:absolute;left:50%;top:470px;width:250px;height:250px;margin-left:-125px;border-radius:50%;background:conic-gradient(from ${lt * 120}deg,#8b5cf6,#5b8cff,#d97757,#8b5cf6);opacity:${c.o};transform:scale(${c.s});filter:blur(2px)"></div>
        <div style="position:absolute;left:50%;top:482px;width:226px;height:226px;margin-left:-113px;border-radius:50%;background:#0b1236;display:grid;place-items:center;opacity:${c.o};transform:scale(${c.s})"><img src="${file(TL.logo)}" style="width:150px;height:150px;object-fit:contain;transform:rotate(${Math.sin(lt * 2) * 6}deg)"></div>
        <div style="position:absolute;left:50%;top:756px;transform:translateX(-50%) scale(${c.s});opacity:${c.o};padding:18px 44px;border-radius:999px;background:#fff;color:#111;font:900 58px Inter;white-space:nowrap;box-shadow:0 20px 60px rgba(0,0,0,.5)">tryzyvo.com</div>`;
    }
    h += top + host(W / 2, H + 40, 1.45, t, mood);
    return { bg: "dark", html: h };
  },
  // the pipeline: a rail of stages lighting up on their words, the current stage's real media in a big panel
  pipe9(s, lt) {
    if (!SZ().V) return WIDE.pipe9(s, lt);
    const { W, H } = SZ(); let h = studioBG(lt);
    const n = s.stages.length, cur = s.stages.reduce((a, st, i) => (lt >= st.at ? i : a), -1), rx = 112, y0 = 360, gap = 1080 / (n - 1);
    const fill = cur < 0 ? 0 : Math.min(n - 1, cur + clamp((lt - s.stages[cur].at) / 0.3) * (cur < n - 1 ? 0 : 0));
    h += `<div style="position:absolute;left:0;right:0;top:120px;text-align:center;font:900 76px Inter;letter-spacing:-0.02em;color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill">HOW IT'S <span style="color:#ffd21f">MADE</span></div>`;
    h += `<div style="position:absolute;left:${rx - 4}px;top:${y0}px;width:8px;height:${gap * (n - 1)}px;border-radius:4px;background:rgba(255,255,255,.12)"></div><div style="position:absolute;left:${rx - 4}px;top:${y0}px;width:8px;height:${gap * fill}px;border-radius:4px;background:linear-gradient(#ff9a5c,#d97757);box-shadow:0 0 22px rgba(217,119,87,.9)"></div>`;
    s.stages.forEach((st, i) => { const on = i <= cur, now = i === cur, q = now ? pop(lt, st.at, 0.5, 0.4) : { s: 1 };
      h += `<div style="position:absolute;left:${rx - 34}px;top:${y0 + i * gap - 34}px;width:68px;height:68px;border-radius:50%;background:${on ? ORANGE : "#1b2550"};border:4px solid ${on ? "#ffd9c4" : "rgba(255,255,255,.18)"};display:grid;place-items:center;font:900 28px Inter;color:#fff;transform:scale(${q.s * (now ? 1.12 : 1)});box-shadow:${now ? "0 0 34px rgba(217,119,87,.95)" : "none"}">${on && !now ? "✓" : i + 1}</div>`;
      h += `<div style="position:absolute;left:${rx - 60}px;top:${y0 + i * gap + 42}px;width:120px;text-align:center;font:900 ${now ? 22 : 18}px Inter;color:${on ? "#fff" : "rgba(255,255,255,.4)"};line-height:1.1">${esc(st.label)}</div>`; });
    const media = (st, d) => st.img ? vimg(file(st.img), lerp(1, 1.05, clamp(d / 3)), st.pos ?? "50% 0") : st.clip ? vimg(frameSrc(st.clip, d * (st.speed ?? 1), st.from ?? 0), lerp(1, 1.05, clamp(d / 3)), st.pos ?? "50% 50%") : st.doc ? `<div style="position:absolute;inset:0;background:#10162e;padding:44px 36px">${`<div style="font:800 26px Inter;color:#8fa0d0;letter-spacing:.1em;margin-bottom:22px">${esc(st.doc.title)}</div>`}${st.doc.lines.map((l, k) => { const o = clamp((d - 0.1 - k * 0.22) / 0.2); return `<div style="display:flex;gap:18px;margin:0 0 18px;opacity:${o};transform:translateY(${(1 - o) * 16}px)"><span style="font:800 26px Inter;color:#4f5d8f">${k + 1}</span><span style="font:700 32px Inter;color:#fff;line-height:1.3">${esc(l)}</span></div>`; }).join("")}</div>` : "";
    const px = 250, py = 300, pw = 780, ph = 1250;
    if (cur >= 0) {
      const st = s.stages[cur], d = lt - st.at, e = easeOut(d / 0.4), prev = cur > 0 ? s.stages[cur - 1] : null;
      if (prev && e < 1) h += vcard(media(prev, lt - prev.at), px, py, pw, ph, `opacity:${1 - e};transform:translateY(${-80 * e}px) scale(${1 - 0.06 * e})`);
      h += vcard(media(st, d), px, py, pw, ph, `opacity:${e};transform:translateY(${100 * (1 - e)}px) scale(${0.9 + 0.1 * e});filter:blur(${(1 - e) * 8}px)`, ORANGE);
      const q = pop(lt, st.at + 0.15, 0.5, 0.4);
      h += `<div style="position:absolute;left:${px + pw / 2}px;top:${py + ph - 50}px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:14px 34px;border-radius:999px;background:${ORANGE};font:900 44px Inter;color:#fff;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5);z-index:20">${esc(st.label)}</div>`;
    }
    return { bg: "dark", html: h };
  },
  // a real bug frame from our early test renders: glitch in, a red BUG stamp, the label; optional the checker's real note
  bug(s, lt) {
    if (!SZ().V) return WIDE.bug(s, lt);
    const { W, H } = SZ(); let h = studioBG(lt);
    const g = clamp(1 - lt / 0.3), sh = Math.exp(-lt * 10) * 18, sx = Math.sin(lt * 80) * sh, sy = Math.cos(lt * 67) * sh;
    const cw = 640, ch = 1138, x = (W - cw) / 2, y = 250, z = lerp(1, 1.07, easeInOut(lt / 2.2)), im = file(s.img);
    const glitch = g > 0 ? `<img src="${im}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:translateX(${16 * g}px) scale(${z});mix-blend-mode:screen;opacity:${0.65 * g};filter:hue-rotate(-60deg) saturate(3)"><img src="${im}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:translateX(${-16 * g}px) scale(${z});mix-blend-mode:screen;opacity:${0.65 * g};filter:hue-rotate(150deg) saturate(3)">` : "";
    h += vcard(vimg(im, z) + glitch + `<div class="layer" style="background:repeating-linear-gradient(0deg,rgba(0,0,0,.14) 0 2px,transparent 2px 5px)"></div>` + (s.tag ? `<div style="position:absolute;left:18px;bottom:18px;padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.65);font:700 20px Inter;color:#ddd">${esc(s.tag)}</div>` : ""), x, y, cw, ch, `transform:translate(${sx}px,${sy}px)`, "#ef4444");
    const q = pop(lt, 0.12, 2.2, 0.3);
    h += `<div style="position:absolute;left:${W / 2}px;top:${y - 64}px;transform:translateX(-50%) rotate(-5deg) scale(${q.s});opacity:${q.o};padding:12px 34px;border:6px solid #ef4444;border-radius:16px;background:rgba(24,6,8,.9);font:900 60px Inter;color:#ef4444;letter-spacing:.08em;white-space:nowrap;z-index:30">${esc(s.stamp ?? "BUG")}</div>`;
    h += paper({ x: W / 2, y: y + ch - 60, w: 900, text: s.text, lt, at: 0.22, rot: -1.5, size: 46, z: 40 });
    if (s.note && lt >= s.noteAt) { const o = clamp((lt - s.noteAt) / 0.2), typed = s.note.slice(0, Math.floor(clamp((lt - s.noteAt) / 1.0) * s.note.length));
      h += `<div style="position:absolute;left:90px;right:90px;top:${y + 60}px;padding:22px 26px;border-radius:18px;background:rgba(6,12,30,.92);border:2px solid #3ddc84;font:600 30px 'JetBrains Mono',Consolas,monospace;color:#7ee787;line-height:1.35;opacity:${o};z-index:35"><div style="font:800 20px Inter;color:#3ddc84;letter-spacing:.1em;margin-bottom:8px">THE CHECKER SAW</div>${esc(typed)}</div>`; }
    return { bg: "dark", html: h };
  },
  // the fixes: our finished frames get checked one by one, then real before -> after pairs with a sliding divider
  fixes(s, lt) {
    if (!SZ().V) return WIDE.fixes(s, lt);
    const { W, H } = SZ(); let h = studioBG(lt);
    const p = lt < s.bAt ? 0 : lt < s.cAt ? 1 : 2;
    if (p === 0) {
      const gw = 300, gh = 533, gx = (W - 3 * gw - 40) / 2, gy = 230;
      s.grid.forEach((g, i) => { const x = gx + (i % 3) * (gw + 20), y = gy + Math.floor(i / 3) * (gh + 20), q = pop(lt, i * 0.06, 0.6, 0.4), ok = lt >= 0.35 + i * 0.18;
        h += vcard(vimg(file(g)) + (ok ? (() => { const c = pop(lt, 0.35 + i * 0.18, 0.2, 0.35); return `<div class="check" style="right:14px;top:14px;width:64px;height:64px;transform:scale(${c.s});opacity:${c.o}">${tick(36)}</div>`; })() : ""), x, y, gw, gh, `transform:scale(${q.s});opacity:${q.o}`, ok ? "#22c55e" : "rgba(255,255,255,.8)"); });
      const sy = gy + ((lt * 600) % (2 * gh + 20));
      h += `<div style="position:absolute;left:${gx - 20}px;width:${3 * gw + 80}px;top:${sy}px;height:6px;border-radius:3px;background:#3ddc84;box-shadow:0 0 30px 8px rgba(61,220,132,.6);z-index:30"></div>`;
    } else {
      const pr = s.pairs[p - 1], d = lt - (p === 1 ? s.bAt : s.cAt), cw = 640, ch = 1138, x = (W - cw) / 2, y = 250, e = easeInOut(clamp((d - 0.35) / 0.6)), cut = cw * (1 - e);
      h += vcard(vimg(file(pr.before)) + `<div style="position:absolute;inset:0;clip-path:inset(0 0 0 ${cut}px)">${vimg(file(pr.after))}</div>` + `<div style="position:absolute;left:${cut - 4}px;top:0;bottom:0;width:8px;background:#fff;box-shadow:0 0 24px rgba(255,255,255,.9)"></div><div style="position:absolute;left:${cut - 34}px;top:${ch / 2 - 34}px;width:68px;height:68px;border-radius:50%;background:#fff;display:grid;place-items:center;font:900 30px Inter;color:#111">⇆</div>`
        + `<div style="position:absolute;left:18px;top:18px;padding:8px 18px;border-radius:10px;background:#ef4444;font:900 26px Inter;color:#fff;opacity:${1 - e}">BEFORE</div><div style="position:absolute;right:18px;top:18px;padding:8px 18px;border-radius:10px;background:#16a34a;font:900 26px Inter;color:#fff;opacity:${e}">AFTER</div>`, x, y, cw, ch, `transform:scale(${lerp(0.94, 1, easeOut(d / 0.3))})`, e > 0.5 ? "#22c55e" : "#ef4444");
      h += paper({ x: W / 2, y: y + ch - 60, w: 900, text: pr.text, label: "FIXED", labelColor: "#16a34a", lt, at: (p === 1 ? s.bAt : s.cAt) + 0.5, rot: 1.5, size: 44, z: 40 });
    }
    return { bg: "dark", html: h };
  },
  // full-bleed clips (switching on cue), a slow push, word chips; can enter with a flash
  fullv(s, lt) {
    const { W, H } = SZ(), list = s.clips ?? [{ clip: s.clip, from: s.from ?? 0, at: 0 }];
    const c = [...list].reverse().find((x) => lt >= (x.at ?? 0)) ?? list[0], d = lt - (c.at ?? 0);
    const ent = s.flash ? easeOut(clamp(lt / 0.35)) : 1, z = lerp(1, s.push ?? 1.08, easeInOut(lt / (s.dur || 4))) * lerp(1.25, 1, ent);
    const src = frameSrc(c.clip, d * (c.speed ?? 1), c.from ?? 0), tall = !SZ().V && (c.tall ?? s.tall);
    let h;
    if (tall) {   // a 9:16 video on the 16:9 stage: the same frame blurred behind, the video itself in a tall card
      const vh = H - 40, vw = vh * 9 / 16;
      h = `<div class="layer" style="overflow:hidden;background:#000"><img src="${src}" style="position:absolute;inset:-60px;width:calc(100% + 120px);height:calc(100% + 120px);object-fit:cover;filter:blur(34px) brightness(.42);transform:scale(${z})"></div>`
        + `<div style="position:absolute;left:${(W - vw) / 2}px;top:20px;width:${vw}px;height:${vh}px;border-radius:22px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,.7),0 0 0 4px rgba(255,255,255,.85);transform:scale(${lerp(0.9, 1, ent)})"><img src="${src}" style="width:100%;height:100%;object-fit:cover;transform-origin:50% ${c.origin ?? s.origin ?? 50}%;transform:scale(${lerp(1, 1.04, easeInOut(lt / (s.dur || 4))) * (c.crop ?? s.crop ?? 1)});filter:blur(${(1 - ent) * 10}px)"></div>`;
    } else {
      // crop (video 15): a zoom anchored at `origin` (0 = top) that keeps a render's own burned-in captions out of frame;
      // zoom [from, to, dur]: a quick push on this clip; shakes: a jolt at each time
      const cz = c.crop ?? s.crop ?? 1, zz = c.zoom ? lerp(c.zoom[0], c.zoom[1], easeOut(d / (c.zoom[2] ?? 0.4))) : 1;
      const sh = (s.shakes ?? []).reduce((a, x) => a + (lt >= x ? Math.exp(-(lt - x) * 11) * 18 : 0), 0);
      h = `<div class="layer" style="overflow:hidden;background:#000;transform:translate(${Math.sin(lt * 77) * sh}px,${Math.cos(lt * 59) * sh}px)"><img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% ${c.origin ?? s.origin ?? 50}%;transform:scale(${z * cz * zz});filter:blur(${(1 - ent) * 10}px)"></div>`;
    }
    if (s.flash && lt < 0.3) h += `<div class="layer" style="background:#fff;opacity:${0.8 * (1 - lt / 0.3)}"></div>`;
    const V_ = SZ().V;
    (s.chips ?? []).forEach((k, i) => { if (lt < k.at) return; const q = pop(lt, k.at, 0.4, 0.4); h += `<div style="position:absolute;left:60px;top:${(V_ ? 150 : 110) + i * (V_ ? 110 : 96)}px;transform:scale(${q.s}) rotate(-2deg);transform-origin:0 50%;opacity:${q.o};padding:16px 30px;border-radius:999px;background:${ORANGE};font:900 ${V_ ? 46 : 40}px Inter;color:#fff;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5)">${esc(k.text)}</div>`; });
    // video 20: kinetic titles over the footage (each word lands in turn), shown from at until until
    for (const ti of s.titles ?? []) if (lt >= ti.at && lt < (ti.until ?? 1e9)) h += kTitle(ti.lines, lt, ti.at, { y: ti.y ?? 330, size: ti.size ?? 118, em: ti.em ?? [] });
    // video 22: Milo rises into the bottom corner of the footage (milo: { at, x, k, mood })
    if (s.milo && lt >= (s.milo.at ?? 0)) { const m = s.milo, up = easeOut(clamp((lt - (m.at ?? 0)) / 0.35)); h += host(m.x ?? W - 200, H + 70 + (1 - up) * 500, m.k ?? 0.62, s.start + lt, m.mood ?? "wow"); }
    return { bg: "dark", html: h, noCaps: !!s.noCaps };
  },
  // the real page on a phone in the studio: page frames, finger taps, and the typed line big above it
  phone2(s, lt) {
    const { W, H, V } = SZ(); let h = s.bg15 ? bg15(s.bg15, lt) : studioBG(lt);
    const SH = V ? 1100 : 900, SW = Math.round(SH * 390 / 844), B = 18, x0 = V ? (W - SW) / 2 - B : 560 - SW / 2 - B, y0 = V ? 400 : 70, p = pop(lt, 0, 0.85, 0.5), k = SW / 390;
    const page = [...s.pages].reverse().find((q) => lt >= (q.at ?? 0)) ?? s.pages[0];
    const tq = s.typeAt != null ? clamp((lt - s.typeAt) / (s.typeEnd - s.typeAt)) : 0;
    let src;
    if (page.clip) src = frameSrc(page.clip, Math.max(0, (lt - (page.at ?? 0)) * (page.speed ?? 1)), page.from ?? 0);   // a real-time recording of the page
    else { let img = page.img; if (page.frames) img = page.frames.replace("{n}", String(Math.round(tq * page.count)).padStart(2, "0")); src = file(img); }
    h += `<div style="position:absolute;left:${x0}px;top:${y0}px;width:${SW + 2 * B}px;height:${SH + 2 * B}px;border-radius:70px;background:#0d0d10;box-shadow:0 0 0 3px #3a3a48,0 50px 120px rgba(0,0,0,.6),0 0 90px rgba(90,140,255,.35);opacity:${p.o};transform:scale(${p.s})"><div style="position:absolute;left:${B}px;top:${B}px;width:${SW}px;height:${SH}px;border-radius:54px;overflow:hidden;background:#000"><img src="${src}" style="width:100%;display:block"></div><div style="position:absolute;left:50%;top:${B + 14}px;transform:translateX(-50%);width:120px;height:34px;border-radius:20px;background:#000"></div></div>`;
    if (page.sped) h += `<div style="position:absolute;left:${x0 + SW + 2 * B - 20}px;top:${y0 + 40}px;transform:translateX(-100%);padding:8px 16px;border-radius:10px;background:rgba(0,0,0,.75);font:900 22px Inter;color:#ffd21f;z-index:45">» SPED UP</div>`;
    for (const t of s.taps ?? []) { const d = lt - t.at; if (d < -0.3 || d > 0.6) continue; const ring = clamp(d / 0.5), px = x0 + B + t.x * k, py = y0 + B + t.y * k;
      h += `<div style="position:absolute;left:${px - 36}px;top:${py - 36}px;width:72px;height:72px;border-radius:50%;background:rgba(255,255,255,.6);opacity:${d < 0 ? clamp((d + 0.3) / 0.3) : 1 - ring};transform:scale(${d < 0 ? 1.3 : 0.8})"></div>${d >= 0 ? `<div style="position:absolute;left:${px - 44}px;top:${py - 44}px;width:88px;height:88px;border-radius:50%;border:5px solid #ffd21f;opacity:${1 - ring};transform:scale(${lerp(0.5, 1.7, ring)})"></div>` : ""}`; }
    if (s.typed && lt >= s.typeAt - 0.25) { const q = pop(lt, s.typeAt - 0.25, 0.7, 0.4), n = Math.floor(tq * s.typed.length), caret = Math.floor(lt * 2.4) % 2 === 0 || tq < 1;
      h += `<div style="position:absolute;${V ? "left:60px;right:60px;top:110px" : "left:960px;right:90px;top:300px"};padding:26px 34px;border-radius:26px;background:#fff;box-shadow:0 30px 80px rgba(0,0,0,.5),0 0 0 6px #ffd21f;transform:scale(${q.s});opacity:${q.o};z-index:40"><div style="font:800 22px Inter;color:#8a8478;letter-spacing:.1em;margin-bottom:8px">YOUR ONE LINE</div><div style="font:800 46px Inter;color:#111;line-height:1.2;min-height:112px">${esc(s.typed.slice(0, n))}${caret ? `<span style="display:inline-block;width:4px;height:1em;background:#111;vertical-align:-0.12em;margin-left:3px"></span>` : ""}</div></div>`; }
    const bd = [...(s.badges ?? (s.badge ? [s.badge] : []))].reverse().find((b) => lt >= b.at);
    if (bd) { const q = pop(lt, bd.at, 0.4, 0.4); h += `<div style="position:absolute;left:${V ? "50%" : "1390px"};top:${bd.y ?? (V ? 230 : 200)}px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:16px 36px;border-radius:999px;background:${ORANGE};font:900 48px Inter;color:#fff;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5);z-index:40">${esc(bd.text)}</div>`; }
    // video 15: paper notes popping out of the phone (a real line of the script), and an address bar that types
    for (const n of s.notes ?? []) h += paper({ x: W / 2, y: n.y ?? 900, w: n.w ?? 900, text: n.text, label: n.label, labelColor: n.labelColor ?? "#2a5bff", lt, at: n.at, rot: n.rot ?? -3, size: n.size ?? 50, z: 50 });
    if (s.url && lt >= s.url.at - 0.25) { const q = pop(lt, s.url.at - 0.25, 0.6, 0.4), n = Math.floor(clamp((lt - s.url.at) / s.url.dur) * s.url.text.length), caret = Math.floor(lt * 2.4) % 2 === 0 || n < s.url.text.length;
      h += `<div style="position:absolute;left:110px;right:110px;top:${s.url.y ?? 170}px;height:124px;border-radius:62px;background:#fff;display:flex;align-items:center;gap:22px;padding:0 44px;box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 7px #ffd21f;transform:scale(${q.s});opacity:${q.o};z-index:45">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>
        <span style="font:800 64px Inter;color:#111;letter-spacing:-0.02em">${esc(s.url.text.slice(0, n))}</span>${caret ? `<span style="display:inline-block;width:5px;height:64px;background:#111;margin-left:-14px"></span>` : ""}</div>`; }
    return { bg: "dark", html: h };
  },
});

/* ---------- videos 13/14: the same dark-blue studio at 16:9 (presenter on the right), + the new scenes ---------- */
const AREA = () => ({ cx: (SZ().W - 560) / 2 + 20 });   // the content area left of the presenter
function fitTall(src, z = 1, pos = "50% 50%") { return `<img src="${src}" style="position:absolute;inset:-40px;width:calc(100% + 80px);height:calc(100% + 80px);object-fit:cover;filter:blur(28px) brightness(.45)"><img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:${pos};transform:scale(${z})">`; }
const media16 = (src, tall, z, pos) => (tall ? fitTall(src, z, pos) : vimg(src, z, pos ?? "50% 50%"));
// a paper card whose number rolls up to a REAL count (the label says where/when it was read)
function viewsCard(v, lt, x, y, size = 44, w = 420) { const n = v.value * easeOut(clamp((lt - v.at) / (v.dur ?? 1))); return paper({ x, y, w, text: fmtN(n), sub: v.label, lt, at: v.at, rot: v.rot ?? -2, size, z: 60 }); }
function trackerHTML(i) {
  const L = TL.tracker; if (!L || i == null) return "";
  return `<div style="position:absolute;left:26px;top:22px;z-index:110;display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;background:rgba(6,10,28,.74);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.35)">${L.map((l, k) => `<span style="font:900 16px Inter;letter-spacing:.06em;padding:6px 12px;border-radius:999px;${k === i ? `background:${ORANGE};color:#fff;box-shadow:0 0 18px rgba(217,119,87,.8)` : k < i ? "color:#fff" : "color:rgba(255,255,255,.38)"}">${k < i ? "✓ " : ""}${esc(l)}</span>${k < L.length - 1 ? `<span style="color:rgba(255,255,255,.3);font:900 15px Inter">→</span>` : ""}`).join("")}</div>`;
}
const docHTML = (doc, d, fs = 30) => `<div style="position:absolute;inset:0;background:#10162e;padding:40px 44px"><div style="font:800 ${fs * 0.8}px Inter;color:#8fa0d0;letter-spacing:.1em;margin-bottom:20px">${esc(doc.title)}</div>${doc.lines.map((l, k) => { const o = clamp((d - 0.1 - k * 0.22) / 0.2); return `<div style="display:flex;gap:18px;margin:0 0 16px;opacity:${o};transform:translateY(${(1 - o) * 16}px)"><span style="font:800 ${fs * 0.8}px Inter;color:#4f5d8f">${k + 1}</span><span style="font:700 ${fs}px Inter;color:#fff;line-height:1.3">${esc(l)}</span></div>`; }).join("")}</div>`;
const THUMB = (n, c, fill) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24"><path d="M2 21h4V9H2v12zm20-11c0-1.1-.9-2-2-2h-6.3l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L13.17 2 6.59 8.59C6.22 8.95 6 9.45 6 10v9c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" fill="${fill ? c : "none"}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const BELL = (n, c) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" fill="${c}"/></svg>`;
// the cursor heading to each click (0.5 s before it), pressed on it, a ring after it; positions already on screen
function clickTrail(clicks, lt, toScreen, rest = [1500, 760]) {
  if (!clicks?.length) return "";
  const nx = clicks.find((c) => c.at > lt - 0.6), pv = [...clicks].reverse().find((c) => c.at <= lt - 0.6);
  const from = pv ? toScreen(pv.x, pv.y) : rest; let pos = from, down = false, ring = "";
  if (nx) { const to = toScreen(nx.x, nx.y), e = easeInOut((lt - (nx.at - 0.55)) / 0.55); pos = [lerp(from[0], to[0], e), lerp(from[1], to[1], e)]; down = Math.abs(lt - nx.at) < 0.12; }
  for (const c of clicks) { const d = lt - c.at; if (d >= 0 && d < 0.55) { const [x, y] = toScreen(c.x, c.y), r = clamp(d / 0.5); ring += `<div style="position:absolute;left:${x - 40}px;top:${y - 40}px;width:80px;height:80px;border-radius:50%;border:5px solid #ffd21f;opacity:${1 - r};transform:scale(${lerp(0.4, 1.6, r)});z-index:59"></div>`; } }
  return ring + cursor(pos[0], pos[1], down);
}
const WIDE = {
  studio(s, lt) {
    const { W, H } = SZ(), t = s.start + lt, A = AREA();
    const mood = [...(s.moods ?? [])].reverse().find((m) => lt >= m.at)?.mood ?? s.mood ?? "talk";
    let h = studioBG(lt), top = "";
    const items = s.clips ?? [], dims = items.map((c) => (c.img && !c.tall ? { w: c.w ?? 560, h: c.h ?? 315 } : { w: c.w ?? (c.views ? 380 : 430), h: c.h ?? (c.views ? 676 : 764) }));
    const gap = 44, total = dims.reduce((a, d) => a + d.w, 0) + gap * Math.max(0, items.length - 1); let x = A.cx - total / 2;
    items.forEach((c, i) => {
      const d = dims[i], y = (c.y ?? (c.img && !c.tall ? 250 : 60)) + Math.sin(lt * 1.3 + i * 1.7) * 6, q = pop(lt, c.at ?? i * 0.1, 0.6, 0.5);
      const src = c.img ? file(c.img) : frameSrc(c.clip, lt, c.from ?? 0);
      top += vcard(vimg(src, lerp(1, 1.06, clamp(lt / 6))) + (c.tag ? `<div style="position:absolute;left:16px;top:16px;padding:7px 16px;border-radius:999px;background:rgba(0,0,0,.62);font:800 22px Inter;color:#fff">${esc(c.tag)}</div>` : ""), x, y, d.w, d.h, `transform:perspective(1400px) rotateY(${(i - (items.length - 1) / 2) * -7}deg) scale(${q.s});opacity:${q.o}`);
      if (c.views && lt >= c.views.at) top += viewsCard(c.views, lt, x + d.w / 2, y + d.h + 36, 44, Math.max(360, d.w - 20));
      x += d.w + gap;
    });
    for (const n of s.notes ?? []) top += paper({ x: n.x ?? A.cx, y: n.y ?? 260, w: n.w ?? 780, text: n.text, sub: n.sub, lt, at: n.at, rot: n.rot ?? -3, size: n.size ?? 60, strike: n.strike, strikeText: n.strikeText, label: n.label, labelColor: n.labelColor, z: 30 });
    if (s.big) top += slamWords({ ...s.big, l: 40, r: 600 }, lt, s.big.y ?? 330, s.big.size ?? 112, s.big.color);
    if (s.cta && lt >= s.cta.at) {
      const a = pop(lt, s.cta.at, 0.5, 0.45), b = pop(lt, s.cta.at + 0.25, 0.5, 0.45), c = pop(lt, s.cta.at + 0.5, 0.3, 0.5), cx = A.cx;
      top += `<div style="position:absolute;left:${cx - 680}px;width:1360px;top:120px;text-align:center;font:900 112px Inter;letter-spacing:-0.03em;line-height:1;color:#fff;-webkit-text-stroke:12px #000;paint-order:stroke fill;transform:scale(${a.s});opacity:${a.o}">MAKE YOUR OWN</div>
        <div style="position:absolute;left:${cx - 680}px;width:1360px;top:245px;text-align:center;font:900 120px Inter;letter-spacing:-0.03em;line-height:1;color:#ffd21f;-webkit-text-stroke:12px #000;paint-order:stroke fill;transform:scale(${b.s});opacity:${b.o}">ROBLOX STORIES</div>
        <div style="position:absolute;left:${cx - 120}px;top:420px;width:240px;height:240px;border-radius:50%;background:conic-gradient(from ${lt * 120}deg,#8b5cf6,#5b8cff,#d97757,#8b5cf6);opacity:${c.o};transform:scale(${c.s});filter:blur(2px)"></div>
        <div style="position:absolute;left:${cx - 108}px;top:432px;width:216px;height:216px;border-radius:50%;background:#0b1236;display:grid;place-items:center;opacity:${c.o};transform:scale(${c.s})"><img src="${file(TL.logo)}" style="width:144px;height:144px;object-fit:contain;transform:rotate(${Math.sin(lt * 2) * 6}deg)"></div>
        <div style="position:absolute;left:${cx}px;top:700px;transform:translateX(-50%) scale(${c.s});opacity:${c.o};padding:18px 46px;border-radius:999px;background:#fff;color:#111;font:900 60px Inter;white-space:nowrap;box-shadow:0 20px 60px rgba(0,0,0,.5)">tryzyvo.com</div>`;
    }
    h += top + host(W - 330, H + 40, 1.15, t, mood);
    return { bg: "dark", html: h };
  },
  pipe9(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = studioBG(lt);
    const n = s.stages.length, cur = s.stages.reduce((a, st, i) => (lt >= st.at ? i : a), -1), rx = 110, y0 = 150, gap = (H - 330) / (n - 1);
    h += `<div style="position:absolute;left:${rx - 4}px;top:${y0}px;width:8px;height:${gap * (n - 1)}px;border-radius:4px;background:rgba(255,255,255,.12)"></div>`;
    s.stages.forEach((st, i) => { const on = i <= cur, now = i === cur, q = now ? pop(lt, st.at, 0.5, 0.4) : { s: 1 };
      h += `<div style="position:absolute;left:${rx - 30}px;top:${y0 + i * gap - 30}px;width:60px;height:60px;border-radius:50%;background:${on ? ORANGE : "#1b2550"};border:4px solid ${on ? "#ffd9c4" : "rgba(255,255,255,.18)"};display:grid;place-items:center;font:900 24px Inter;color:#fff;transform:scale(${q.s * (now ? 1.12 : 1)});box-shadow:${now ? "0 0 34px rgba(217,119,87,.95)" : "none"}">${on && !now ? "✓" : i + 1}</div>`;
      h += `<div style="position:absolute;left:${rx - 70}px;top:${y0 + i * gap + 36}px;width:140px;text-align:center;font:900 ${now ? 19 : 16}px Inter;color:${on ? "#fff" : "rgba(255,255,255,.4)"};line-height:1.1">${esc(st.label)}</div>`; });
    const z = (d) => lerp(1, 1.05, clamp(d / 3));
    const media = (st, d) => (st.img ? media16(file(st.img), st.tall, z(d), st.pos) : st.clip ? media16(frameSrc(st.clip, d * (st.speed ?? 1), st.from ?? 0), st.tall, z(d), st.pos) : st.doc ? docHTML(st.doc, d, 30) : "");
    const px = 250, py = 110, pw = 1110, ph = 624;
    if (cur >= 0) {
      const st = s.stages[cur], d = lt - st.at, e = easeOut(d / 0.4), prev = cur > 0 ? s.stages[cur - 1] : null;
      if (prev && e < 1) h += vcard(media(prev, lt - prev.at), px, py, pw, ph, `opacity:${1 - e};transform:translateX(${-90 * e}px) scale(${1 - 0.06 * e})`);
      h += vcard(media(st, d), px, py, pw, ph, `opacity:${e};transform:translateX(${110 * (1 - e)}px) scale(${0.92 + 0.08 * e});filter:blur(${(1 - e) * 8}px)`, ORANGE);
      const q = pop(lt, st.at + 0.15, 0.5, 0.4);
      h += `<div style="position:absolute;left:${px + pw / 2}px;top:${py + ph - 40}px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:12px 32px;border-radius:999px;background:${ORANGE};font:900 40px Inter;color:#fff;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5);z-index:20">${esc(st.label)}</div>`;
    }
    h += host(W - 250, H + 40, 0.8, t, s.mood);
    return { bg: "dark", html: h };
  },
  bug(s, lt) {
    const { W, H } = SZ(); let h = studioBG(lt);
    const g = clamp(1 - lt / 0.3), sh = Math.exp(-lt * 10) * 18, sx = Math.sin(lt * 80) * sh, sy = Math.cos(lt * 67) * sh;
    const cw = 500, ch = 889, x = 330, y = 120, z = lerp(1, 1.14, easeOut(lt / 0.7)) * lerp(1, 1.04, easeInOut(lt / 3)), im = file(s.img);
    const glitch = g > 0 ? `<img src="${im}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:translateX(${16 * g}px) scale(${z});mix-blend-mode:screen;opacity:${0.65 * g};filter:hue-rotate(-60deg) saturate(3)"><img src="${im}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:translateX(${-16 * g}px) scale(${z});mix-blend-mode:screen;opacity:${0.65 * g};filter:hue-rotate(150deg) saturate(3)">` : "";
    h += vcard(vimg(im, z) + glitch + `<div class="layer" style="background:repeating-linear-gradient(0deg,rgba(0,0,0,.14) 0 2px,transparent 2px 5px)"></div>` + (s.tag ? `<div style="position:absolute;left:18px;bottom:18px;padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.65);font:700 20px Inter;color:#ddd">${esc(s.tag)}</div>` : ""), x, y, cw, ch, `transform:translate(${sx}px,${sy}px)`, "#ef4444");
    const q = pop(lt, 0.12, 2.2, 0.3);
    h += `<div style="position:absolute;left:${x + cw / 2}px;top:${y - 70}px;transform:translateX(-50%) rotate(-5deg) scale(${q.s});opacity:${q.o};padding:10px 32px;border:6px solid #ef4444;border-radius:16px;background:rgba(24,6,8,.9);font:900 56px Inter;color:#ef4444;letter-spacing:.08em;white-space:nowrap;z-index:30">${esc(s.stamp ?? "BUG")}</div>`;
    h += paper({ x: 1340, y: 300, w: 900, text: s.text, lt, at: 0.22, rot: -1.5, size: 58, z: 40 });
    if (s.note && lt >= s.noteAt) { const o = clamp((lt - s.noteAt) / 0.2), typed = s.note.slice(0, Math.floor(clamp((lt - s.noteAt) / (s.noteDur ?? 1.4)) * s.note.length));
      h += `<div style="position:absolute;left:900px;right:90px;top:560px;padding:24px 28px;border-radius:18px;background:rgba(6,12,30,.92);border:2px solid #3ddc84;font:600 32px 'JetBrains Mono',Consolas,monospace;color:#7ee787;line-height:1.35;opacity:${o};z-index:35"><div style="font:800 20px Inter;color:#3ddc84;letter-spacing:.1em;margin-bottom:8px">THE CHECKER WROTE</div>${esc(typed)}</div>`; }
    return { bg: "dark", html: h };
  },
  fixes(s, lt) {
    const { W, H } = SZ(); let h = studioBG(lt);
    const hasGrid = !!s.grid?.length, bAt = s.bAt ?? 0, cAt = s.cAt ?? 1e9, p = hasGrid && lt < bAt ? 0 : lt < cAt ? 1 : 2;
    if (p === 0) {
      const gw = 260, gh = 462, gx = (W - 6 * gw - 5 * 22) / 2, gy = 250;
      s.grid.forEach((g, i) => { const x = gx + i * (gw + 22), q = pop(lt, i * 0.06, 0.6, 0.4), ok = lt >= 0.35 + i * 0.18;
        h += vcard(vimg(file(g)) + (ok ? (() => { const c = pop(lt, 0.35 + i * 0.18, 0.2, 0.35); return `<div class="check" style="right:14px;top:14px;width:60px;height:60px;transform:scale(${c.s});opacity:${c.o}">${tick(34)}</div>`; })() : ""), x, gy, gw, gh, `transform:scale(${q.s});opacity:${q.o}`, ok ? "#22c55e" : "rgba(255,255,255,.8)"); });
      const sy = gy + ((lt * 520) % gh);
      h += `<div style="position:absolute;left:${gx - 20}px;width:${6 * gw + 150}px;top:${sy}px;height:6px;border-radius:3px;background:#3ddc84;box-shadow:0 0 30px 8px rgba(61,220,132,.6);z-index:30"></div>`;
    } else {
      const pr = s.pairs[p - 1], d = lt - (p === 1 ? bAt : cAt), cw = 500, ch = 889, x = 330, y = 120, e = easeInOut(clamp((d - 0.35) / 0.6)), cut = cw * (1 - e);
      h += vcard(vimg(file(pr.before)) + `<div style="position:absolute;inset:0;clip-path:inset(0 0 0 ${cut}px)">${vimg(file(pr.after))}</div>` + `<div style="position:absolute;left:${cut - 4}px;top:0;bottom:0;width:8px;background:#fff;box-shadow:0 0 24px rgba(255,255,255,.9)"></div><div style="position:absolute;left:${cut - 34}px;top:${ch / 2 - 34}px;width:68px;height:68px;border-radius:50%;background:#fff;display:grid;place-items:center;font:900 30px Inter;color:#111">⇆</div>`
        + `<div style="position:absolute;left:18px;top:18px;padding:8px 18px;border-radius:10px;background:#ef4444;font:900 26px Inter;color:#fff;opacity:${1 - e}">BEFORE</div><div style="position:absolute;right:18px;top:18px;padding:8px 18px;border-radius:10px;background:#16a34a;font:900 26px Inter;color:#fff;opacity:${e}">AFTER</div>`, x, y, cw, ch, `transform:scale(${lerp(0.94, 1, easeOut(d / 0.3))})`, e > 0.5 ? "#22c55e" : "#ef4444");
      h += paper({ x: 1340, y: 360, w: 880, text: pr.text, label: "FIXED", labelColor: "#16a34a", lt, at: (p === 1 ? bAt : cAt) + 0.5, rot: 1.5, size: 56, z: 40 });
    }
    return { bg: "dark", html: h };
  },
};
Object.assign(SCENES, {
  // the real page in a browser window in the studio: a real-time recording (pages = cuts into it, with speed), the
  // camera zooming to a spot, the cursor clicking, highlight boxes; positions are page pixels (1440 x 810)
  desk(s, lt) {
    const { W, H } = SZ(); let h = studioBG(lt);
    const bw = 1600, bh = 900, bar = 46, bx = (W - bw) / 2, by = 36, k = bw / 1440, p = pop(lt, 0, 0.92, 0.5);
    const page = [...s.pages].reverse().find((q) => lt >= (q.at ?? 0)) ?? s.pages[0];
    const src = page.clip ? frameSrc(page.clip, Math.max(0, (lt - (page.at ?? 0)) * (page.speed ?? 1)), page.from ?? 0) : file(page.img);
    let Z = { x: 720, y: 405, s: 1 };
    for (const z of s.zooms ?? []) { if (lt < z.at) break; const e = easeInOut((lt - z.at) / (z.d ?? 0.6)); Z = { x: lerp(Z.x, z.x ?? 720, e), y: lerp(Z.y, z.y ?? 405, e), s: lerp(Z.s, z.s ?? 1, e) }; }
    const sc = k * Z.s, ox = clamp(bw / 2 - Z.x * sc, bw - 1440 * sc, 0), oy = clamp(bh / 2 - Z.y * sc, bh - 810 * sc, 0);
    const toScreen = (x, y) => [bx + ox + x * sc, by + bar + oy + y * sc];
    h += `<div style="position:absolute;left:${bx}px;top:${by}px;width:${bw}px;height:${bh + bar}px;border-radius:18px;overflow:hidden;background:#0b0e10;box-shadow:0 40px 120px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.1),0 0 80px rgba(90,140,255,.25);transform:scale(${p.s});opacity:${p.o}">
      <div style="height:${bar}px;background:#1c1f24;display:flex;align-items:center;gap:9px;padding:0 18px"><i style="width:13px;height:13px;border-radius:50%;background:#ff5f57;display:block"></i><i style="width:13px;height:13px;border-radius:50%;background:#febc2e;display:block"></i><i style="width:13px;height:13px;border-radius:50%;background:#28c840;display:block"></i><div style="margin-left:22px;width:620px;height:30px;border-radius:9px;background:#111316;color:#cfd2d6;font:500 17px Inter;display:flex;align-items:center;padding:0 14px">🔒&nbsp; ${esc(page.url ?? s.url ?? "tryzyvo.com/workspace/in-this-town")}</div></div>
      <div style="position:relative;width:${bw}px;height:${bh}px;overflow:hidden"><img src="${src}" style="position:absolute;left:${ox}px;top:${oy}px;width:${1440 * sc}px;height:${810 * sc}px"></div></div>`;
    for (const b of s.boxes ?? []) if (lt >= b.at && lt < (b.until ?? 1e9)) { const [x, y] = toScreen(b.x, b.y); h += hlBox(x, y, b.w * sc, b.h * sc, lt, b.at); }
    if (page.sped) h += `<div style="position:absolute;left:${bx + bw - 24}px;top:${by + bar + 20}px;transform:translateX(-100%);padding:8px 18px;border-radius:10px;background:rgba(0,0,0,.78);font:900 24px Inter;color:#ffd21f;z-index:45">» SPED UP</div>`;
    h += clickTrail(s.clicks, lt, toScreen);
    for (const n of s.notes ?? []) h += paper({ x: n.x ?? 1480, y: n.y ?? 200, w: n.w ?? 600, text: n.text, sub: n.sub, label: n.label, labelColor: n.labelColor, lt, at: n.at, rot: n.rot ?? (n.y % 2 ? 2 : -2), size: n.size ?? 36, z: 70 });
    return { bg: "dark", html: h };
  },
  // real thumbnails of viral In This Town videos floating in 3D, each with its real view count rolling up under it
  thumbs(s, lt) {
    const { W } = SZ(); let h = studioBG(lt);
    const n = s.items.length, tw = 540, th = 304, gap = 56, x0 = (W - (n * tw + (n - 1) * gap)) / 2, cur = s.items.reduce((a, it, i) => (lt >= it.at ? i : a), -1);
    s.items.forEach((it, i) => { if (lt < it.at) return;
      const q = pop(lt, it.at, 0.5, 0.55), x = x0 + i * (tw + gap), y = 190 + Math.sin(lt * 1.2 + i * 2) * 8, on = i === cur;
      h += vcard(vimg(file(it.img), lerp(1, 1.06, clamp((lt - it.at) / 5))), x, y, tw, th, `transform:perspective(1200px) rotateY(${(i - (n - 1) / 2) * -12}deg) rotateX(5deg) scale(${q.s * (on ? 1.05 : 0.95)});opacity:${q.o * (on ? 1 : 0.7)}`, on ? "#ffd21f" : "rgba(255,255,255,.85)");
      h += `<div style="position:absolute;left:${x + tw / 2}px;top:${y + th + 24}px;transform:translateX(-50%);opacity:${q.o};padding:6px 16px;border-radius:999px;background:rgba(0,0,0,.6);font:800 22px Inter;color:#fff;white-space:nowrap">${esc(it.channel)}</div>`;
      h += viewsCard({ value: it.value, label: s.label, at: it.at + 0.15, rot: i % 2 ? 2 : -2 }, lt, x + tw / 2, y + th + 80, 54, 440); });
    return { bg: "dark", html: h };
  },
  // the like / subscribe moment: the presenter, a Like button pressed with a particle burst, Subscribe -> Subscribed
  likesub(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = studioBG(lt);
    h += host(560, H + 40, 1.2, t, s.pressAt != null && lt > s.pressAt ? "wow" : "smug");
    const bx = 1290, clicks = [];
    if (s.like !== false && lt >= (s.likeAt ?? 0)) {
      const q = pop(lt, s.likeAt ?? 0, 0.4, 0.5), d = lt - (s.pressAt ?? 1e9), press = d >= 0 && d < 0.1 ? 0.86 : d >= 0.1 && d < 0.5 ? lerp(1.2, 1, easeOut((d - 0.1) / 0.4)) : 1, on = d >= 0.08;
      h += `<div style="position:absolute;left:${bx}px;top:220px;transform:translateX(-50%) scale(${q.s * press});opacity:${q.o};display:flex;align-items:center;gap:22px;padding:28px 58px;border-radius:999px;background:${on ? "#2f6bff" : "#fff"};color:${on ? "#fff" : "#111"};font:900 70px Inter;white-space:nowrap;box-shadow:0 30px 80px rgba(0,0,0,.5),0 0 ${on ? 70 : 0}px rgba(70,120,255,.85);z-index:20">${THUMB(76, on ? "#fff" : "#111", on)}<span>${on ? "Liked" : "Like"}</span></div>`;
      if (d > 0.08 && d < 1.1) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.2, r = easeOut((d - 0.08) / 0.6) * (170 + (i % 3) * 50), o = 1 - (d - 0.08) / 1.0;
        h += `<div style="position:absolute;left:${bx + Math.cos(a) * r * 1.5 - 10}px;top:${290 + Math.sin(a) * r - 10}px;width:${i % 2 ? 22 : 16}px;height:${i % 2 ? 22 : 16}px;border-radius:${i % 3 ? "50%" : "4px"};background:${["#ffd21f", "#5b8cff", ORANGE, "#fff"][i % 4]};opacity:${o};z-index:21"></div>`; }
      if (s.pressAt != null) clicks.push({ at: s.pressAt, x: bx + 70, y: 300 });
    }
    if (s.subAt != null && lt >= s.subAt) {
      const e = easeOut((lt - s.subAt) / 0.5), done = lt >= (s.subbedAt ?? 1e9), dq = done ? pop(lt, s.subbedAt, 0.8, 0.35).s : 1, y = s.like === false ? 200 : 500;
      h += `<div style="position:absolute;left:${bx}px;top:${y}px;transform:translateX(-50%) translateX(${(1 - e) * 520}px) scale(${dq});opacity:${e};display:flex;align-items:center;gap:20px;padding:28px 60px;border-radius:999px;background:${done ? "#2b2f3a" : "#ff2d2d"};color:#fff;font:900 62px Inter;letter-spacing:.02em;white-space:nowrap;box-shadow:0 30px 80px rgba(0,0,0,.5);z-index:20">${done ? `<span style="display:inline-block;transform:rotate(${Math.sin((lt - s.subbedAt) * 18) * 18 * Math.exp(-(lt - s.subbedAt) * 3)}deg)">${BELL(60, "#fff")}</span>SUBSCRIBED ✓` : "SUBSCRIBE"}</div>`;
      if (s.subbedAt != null) clicks.push({ at: s.subbedAt, x: bx + 90, y: y + 75 });
    }
    (s.clips ?? []).forEach((c, i) => { const q = pop(lt, c.at ?? 0.2 + i * 0.15, 0.6, 0.5); h += vcard(vimg(frameSrc(c.clip, lt, c.from ?? 0)), 1000 + i * 330, 400, 290, 516, `transform:rotate(${i ? 3 : -3}deg) scale(${q.s});opacity:${q.o}`); });
    h += clickTrail(clicks, lt, (x, y) => [x, y], [1700, 900]);
    return { bg: "dark", html: h };
  },
  // our real first-check preview sheets, scanned; real failing shots boxed red; the failure count rolls (real rounds)
  counter(s, lt) {
    const { W } = SZ(); let h = studioBG(lt);
    const sw = 860, k = sw / 1728, shh = 812 * k, y = 360;
    (s.sheets ?? []).forEach((src, i) => { const q = pop(lt, 0.05 + i * 0.12, 0.8, 0.5), x = (W - 2 * sw - 40) / 2 + i * (sw + 40);
      h += vcard(vimg(file(src)) + (s.dim ? `<div class="layer" style="background:rgba(5,8,25,${0.35 * clamp((lt - (s.steps?.[0]?.at ?? 0)) / 0.4)})"></div>` : ""), x, y, sw, shh, `transform:scale(${q.s});opacity:${q.o}`, "rgba(255,255,255,.85)");
      for (const f of (s.fails ?? []).filter((f) => f.sheet === i && lt >= f.at)) { const qq = pop(lt, f.at, 1.6, 0.3); h += `<div style="position:absolute;left:${x + f.col * 216 * k}px;top:${y + f.row * 406 * k}px;width:${216 * k}px;height:${406 * k}px;border:5px solid #ef4444;border-radius:6px;background:rgba(239,68,68,.18);transform:scale(${qq.s});opacity:${qq.o};z-index:20;display:grid;place-items:center"><span style="font:900 22px Inter;color:#fff;background:#ef4444;padding:3px 8px;border-radius:6px;transform:rotate(-8deg)">FAIL</span></div>`; } });
    if (s.scan !== false) { const x0 = (W - 2 * sw - 40) / 2, sx = x0 + ((lt * 640) % (2 * sw + 40)); h += `<div style="position:absolute;top:${y - 16}px;height:${shh + 32}px;left:${sx}px;width:6px;border-radius:3px;background:#3ddc84;box-shadow:0 0 30px 8px rgba(61,220,132,.6);z-index:25"></div>`; }
    const st = [...(s.steps ?? [])].reverse().find((x) => lt >= x.at);
    if (!st && s.title && lt >= (s.titleAt ?? 0)) { const q = pop(lt, s.titleAt ?? 0, 0.6, 0.45); h += `<div style="position:absolute;left:80px;right:80px;top:110px;text-align:center;font:900 76px Inter;letter-spacing:-0.02em;line-height:1.1;color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill;transform:scale(${q.s});opacity:${q.o};z-index:40">${esc(s.title)}</div>`; }
    if (st) { const i = s.steps.indexOf(st), prevN = i > 0 ? s.steps[i - 1].n : 0, e = easeOut((lt - st.at) / (st.dur ?? 0.8)), n = Math.round(lerp(prevN, st.n, e)), land = lt - st.at - (st.dur ?? 0.8), shake = land > 0 ? Math.exp(-land * 12) * 12 : 0;
      h += `<div style="position:absolute;left:0;right:0;top:40px;text-align:center;font:900 190px Inter;letter-spacing:-0.04em;line-height:1;color:${st.color ?? "#ef4444"};-webkit-text-stroke:12px #000;paint-order:stroke fill;transform:translate(${Math.sin(lt * 71) * shake}px,0);z-index:40">${n}<span style="font-size:90px;color:#fff"> / ${s.total}</span></div>
        <div style="position:absolute;left:0;right:0;top:250px;text-align:center;font:900 44px Inter;letter-spacing:.04em;color:#fff;text-transform:uppercase;z-index:40;opacity:${clamp((lt - st.at) / 0.2)}">${esc(st.label)}</div>`; }
    if (s.stampAt != null && lt >= s.stampAt) { const q = pop(lt, s.stampAt, 2.2, 0.3); h += `<div style="position:absolute;left:50%;top:560px;transform:translate(-50%,-50%) rotate(-6deg) scale(${q.s});opacity:${q.o};padding:18px 44px;border:8px solid #ffd21f;border-radius:20px;background:rgba(10,12,30,.92);font:900 84px Inter;color:#ffd21f;white-space:nowrap;z-index:50">${esc(s.stampText)}</div>`; }
    return { bg: "dark", html: h };
  },
  // one sentence on the left, the full story it became on the right (a beam between them), chips for what's inside
  split(s, lt) {
    const { W } = SZ(); let h = studioBG(lt);
    h += paper({ x: 500, y: 330, w: 720, text: s.text, label: "ONE SENTENCE", labelColor: ORANGE, lt, at: 0.05, rot: -2, size: 56, z: 30 });
    const va = s.vAt ?? 0.8;
    if (lt >= va - 0.35) { const e = easeOut((lt - va + 0.35) / 0.4); h += `<div style="position:absolute;left:880px;top:500px;width:${300 * e}px;height:10px;border-radius:5px;background:linear-gradient(90deg,rgba(255,210,31,0),#ffd21f);box-shadow:0 0 30px rgba(255,210,31,.8);z-index:25"></div><div style="position:absolute;left:${880 + 300 * e - 10}px;top:480px;font:900 50px Inter;color:#ffd21f;opacity:${e};z-index:26">▶</div>`; }
    if (lt >= va) { const q = pop(lt, va, 0.6, 0.5); h += vcard(vimg(frameSrc(s.clip, lt - va, s.from ?? 0)) + `<div style="position:absolute;left:14px;top:14px;padding:7px 14px;border-radius:999px;background:rgba(0,0,0,.65);font:900 22px Inter;color:#fff">ONE FULL STORY</div>`, 1210, 80, 430, 764, `transform:rotate(2deg) scale(${q.s});opacity:${q.o}`, "#ffd21f"); }
    (s.chips ?? []).forEach((c, i) => { if (lt < c.at) return; const q = pop(lt, c.at, 0.4, 0.4); h += `<div style="position:absolute;left:1670px;top:${170 + i * 96}px;transform:scale(${q.s}) rotate(${i % 2 ? 2 : -2}deg);transform-origin:0 50%;opacity:${q.o};padding:12px 24px;border-radius:999px;background:${ORANGE};font:900 32px Inter;color:#fff;white-space:nowrap;box-shadow:0 12px 30px rgba(0,0,0,.5);z-index:30">${esc(c.text)}</div>`; });
    return { bg: "dark", html: h };
  },
  // the verdict: two columns, what worked (green) and what still needs work (amber), each row on its word
  verdict(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = studioBG(lt);
    const col = (i) => ({ x: i ? 760 : 90, c: i ? "#f59e0b" : "#22c55e", head: i ? "STILL NEEDS WORK" : "WHAT WORKED", at: i ? s.bAt : s.aAt });
    for (const i of [0, 1]) { const C = col(i); if (C.at == null || lt < C.at) continue; const q = pop(lt, C.at, 0.5, 0.45);
      h += `<div style="position:absolute;left:${C.x}px;top:70px;transform:scale(${q.s});transform-origin:0 50%;opacity:${q.o};padding:12px 28px;border-radius:14px;background:${C.c};font:900 40px Inter;color:#0b0f1c;letter-spacing:.03em">${C.head}</div>`;
      (s.items ?? []).filter((it) => it.col === i).forEach((it, k) => { if (lt < it.at) return; const qq = pop(lt, it.at, 0.6, 0.45);
        h += `<div style="position:absolute;left:${C.x}px;top:${180 + k * 128}px;width:620px;transform:translateX(${(1 - qq.o) * -40}px) scale(${qq.s});transform-origin:0 50%;opacity:${qq.o};display:flex;gap:18px;align-items:center;padding:20px 24px;border-radius:18px;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.12);border-left:10px solid ${C.c};box-shadow:0 16px 40px rgba(0,0,0,.35)"><span style="flex:none;width:54px;height:54px;border-radius:50%;background:${C.c};display:grid;place-items:center;font:900 32px Inter;color:#0b0f1c">${i ? "!" : "✓"}</span><span style="font:800 36px Inter;color:#fff;line-height:1.15">${esc(it.text)}</span></div>`; }); }
    h += host(W - 270, H + 40, 0.95, t, s.mood);
    return { bg: "dark", html: h };
  },
  // the old way by hand: the steps pile up as cards, a clock spins, then the stamp
  oldway(s, lt) {
    const { W } = SZ(); let h = studioBG(lt);
    (s.items ?? []).forEach((it, i) => { if (lt < it.at) return; const row = i < 4 ? 0 : 1, c = row ? i - 4 : i, x = row ? 330 + c * 420 : 120 + c * 420, y = row ? 380 : 160;
      const q = pop(lt, it.at, 0.5, 0.45);
      h += `<div style="position:absolute;left:${x}px;top:${y}px;width:380px;transform:rotate(${((i * 37) % 7) - 3}deg) scale(${q.s});opacity:${q.o};background:${PAPER};border-radius:12px;padding:20px 24px;box-shadow:0 22px 50px rgba(0,0,0,.45);color:#151515"><div style="font:900 22px Inter;color:#ef4444;letter-spacing:.08em">STEP ${i + 1}</div><div style="font:800 38px Inter;line-height:1.12;margin-top:4px">${esc(it.text)}</div></div>`; });
    if (lt >= (s.clockAt ?? 0.3)) { const d = lt - (s.clockAt ?? 0.3), q = pop(lt, s.clockAt ?? 0.3, 0.5, 0.4), cx = W / 2, cy = 720, a = d * 540, b = d * 45;
      h += `<div style="position:absolute;left:${cx - 110}px;top:${cy - 110}px;width:220px;height:220px;border-radius:50%;background:#fff;border:10px solid #1b2550;box-shadow:0 20px 60px rgba(0,0,0,.5);transform:scale(${q.s});opacity:${q.o};z-index:20">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((m) => `<div style="position:absolute;left:96px;top:6px;width:8px;height:18px;background:#1b2550;transform-origin:4px 94px;transform:rotate(${m * 30}deg)"></div>`).join("")}<div style="position:absolute;left:96px;top:30px;width:8px;height:72px;border-radius:4px;background:#ef4444;transform-origin:4px 70px;transform:rotate(${a}deg)"></div><div style="position:absolute;left:95px;top:50px;width:10px;height:52px;border-radius:5px;background:#111;transform-origin:5px 50px;transform:rotate(${b}deg)"></div></div>`; }
    if (s.stampAt != null && lt >= s.stampAt) { const q = pop(lt, s.stampAt, 2.2, 0.3); h += `<div style="position:absolute;left:50%;top:700px;transform:translate(-50%,-50%) rotate(-6deg) scale(${q.s});opacity:${q.o};padding:18px 44px;border:8px solid #ef4444;border-radius:20px;background:rgba(24,6,8,.94);font:900 84px Inter;color:#ef4444;white-space:nowrap;z-index:50">${esc(s.stampText)}</div>`; }
    return { bg: "dark", html: h };
  },
});

/* ---------- video 16 (episode 2, 16:9): our real analytics, the measured pace, the old Short against the new one ---------- */
Object.assign(SCENES, {
  // our first Short playing on the left, its REAL numbers rolling up on paper cards (the label says where they come from)
  stats16(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = studioBG(lt);
    const cw = 400, ch = 711, cx = 170, cy = 150, q = pop(lt, 0.02, 0.7, 0.5);
    h += vcard(vimg(frameSrc(s.clip, lt, s.from ?? 0), lerp(1, 1.05, clamp(lt / 6))) + (s.tag ? `<div style="position:absolute;left:14px;top:14px;padding:7px 14px;border-radius:999px;background:rgba(0,0,0,.7);font:900 22px Inter;color:#fff">${esc(s.tag)}</div>` : ""), cx, cy, cw, ch, `transform:perspective(1400px) rotateY(9deg) scale(${q.s});opacity:${q.o}`, s.ring ?? "#ef4444");
    (s.items ?? []).forEach((it, i) => {
      if (lt < it.at) return;
      const n = it.value * easeOut(clamp((lt - it.at) / (it.dur ?? 0.9))), txt = (it.prefix ?? "") + (it.decimals ? n.toFixed(it.decimals) : fmtN(n)) + (it.suffix ?? "");
      const x = 900 + (i % 2) * 520, y = 150 + Math.floor(i / 2) * 270;
      h += paper({ x, y, w: 470, text: txt, sub: it.label, label: it.tag, labelColor: it.tagColor ?? "#ef4444", lt, at: it.at, rot: i % 2 ? 2.5 : -2.5, size: it.size ?? 84, z: 40 });
    });
    if (s.source) h += `<div style="position:absolute;left:640px;right:40px;bottom:34px;text-align:center;font:700 22px Inter;color:rgba(255,255,255,.62);z-index:50">${esc(s.source)}</div>`;
    h += host(W - 160, H + 40, 0.62, t, s.mood ?? "mad");
    return { bg: "dark", html: h };
  },
  // the measured pace: the reference creator's bar against ours, row by row, each bar on its word
  bars16(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = studioBG(lt);
    if (s.title) { const q = pop(lt, 0.05, 0.6, 0.45); h += `<div style="position:absolute;left:80px;right:560px;top:60px;text-align:center;font:900 66px Inter;letter-spacing:-0.02em;color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill;transform:scale(${q.s});opacity:${q.o};z-index:30">${esc(s.title)}</div>`; }
    const x0 = 420, maxW = 820;
    (s.rows ?? []).forEach((r, i) => {
      const y = 230 + i * 250, q = pop(lt, Math.min(r.ref?.at ?? 99, r.ours?.at ?? 99), 0.7, 0.4);
      if (lt < Math.min(r.ref?.at ?? 99, r.ours?.at ?? 99)) return;
      h += `<div style="position:absolute;left:70px;top:${y + 20}px;width:320px;font:900 34px Inter;line-height:1.15;color:#fff;opacity:${q.o}">${esc(r.label)}</div>`;
      [["ref", "THE CREATOR", "#22c55e", 0], ["ours", "OUR FIRST SHORT", "#ef4444", 1]].forEach(([k, name, col, j]) => {
        const b = r[k]; if (!b || lt < b.at) return;
        const e = easeOut(clamp((lt - b.at) / 0.6)), w = Math.max(14, maxW * (b.v / r.max) * e), yy = y + j * 96;
        h += `<div style="position:absolute;left:${x0}px;top:${yy}px;font:800 18px Inter;letter-spacing:.1em;color:${col};opacity:${clamp(e * 3)}">${name}</div>
          <div style="position:absolute;left:${x0}px;top:${yy + 26}px;width:${w}px;height:54px;border-radius:12px;background:linear-gradient(90deg,${col},${col}cc);box-shadow:0 0 30px ${col}66;z-index:20"></div>
          <div style="position:absolute;left:${x0 + w + 18}px;top:${yy + 26}px;font:900 46px Inter;color:#fff;line-height:54px;opacity:${clamp(e * 2)};-webkit-text-stroke:6px #000;paint-order:stroke fill;z-index:21">${esc(b.text)}</div>`;
      });
    });
    if (s.source) h += `<div style="position:absolute;left:60px;right:560px;bottom:34px;text-align:center;font:700 22px Inter;color:rgba(255,255,255,.6)">${esc(s.source)}</div>`;
    h += host(W - 250, H + 40, 0.8, t, s.mood ?? "talk");
    return { bg: "dark", html: h };
  },
  // the first Short against the rebuilt one, both playing (optionally only their first 2 seconds, on a loop), a lesson note
  versus16(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = studioBG(lt);
    const cw = 420, ch = 747, y = 170, xs = [150, 650];
    [["a", s.a], ["b", s.b]].forEach(([k, c], i) => {
      if (!c) return; const at = c.at ?? i * 0.12, q = pop(lt, at, 0.6, 0.5), d = Math.max(0, lt - at), ct = s.loop2 ? d % 2.0 : d * (c.speed ?? 1);
      const ring = i ? "#22c55e" : "#ef4444", pulse = s.loop2 && d % 2.0 < 0.12 ? 1 : 0;
      h += vcard(vimg(frameSrc(c.clip, ct, c.from ?? 0)) + (s.loop2 ? `<div style="position:absolute;right:14px;bottom:14px;padding:6px 12px;border-radius:8px;background:rgba(0,0,0,.72);font:900 24px Inter;color:#ffd21f">0:0${Math.min(1, Math.floor(ct))}.${Math.floor((ct % 1) * 10)}</div>` : ""), xs[i], y, cw, ch, `transform:rotate(${i ? 2 : -2}deg) scale(${q.s * (1 + 0.02 * pulse)});opacity:${q.o}`, ring);
      h += `<div style="position:absolute;left:${xs[i] + cw / 2}px;top:${y - 70}px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:10px 26px;border-radius:999px;background:${ring};font:900 32px Inter;color:#0b0f1c;white-space:nowrap;z-index:20">${esc(c.label)}</div>`;
      if (c.chip && lt >= (c.chipAt ?? 0)) { const qq = pop(lt, c.chipAt ?? 0, 0.4, 0.4); h += `<div style="position:absolute;left:${xs[i] + cw / 2}px;top:${y + ch + 22}px;transform:translateX(-50%) scale(${qq.s});opacity:${qq.o};padding:10px 28px;border-radius:14px;background:#fff;font:900 46px Inter;color:#111;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5);z-index:20">${esc(c.chip)}</div>`; }
    });
    for (const n of s.notes ?? []) h += paper({ x: n.x ?? 1450, y: n.y ?? 200, w: n.w ?? 640, text: n.text, sub: n.sub, label: n.label, labelColor: n.labelColor ?? ORANGE, lt, at: n.at, rot: n.rot ?? -2, size: n.size ?? 50, z: 40 });
    if (s.stampAt != null && lt >= s.stampAt) { const q = pop(lt, s.stampAt, 2.2, 0.3); h += `<div style="position:absolute;left:${(xs[0] + xs[1] + cw) / 2}px;top:${y + ch / 2}px;transform:translate(-50%,-50%) rotate(-6deg) scale(${q.s});opacity:${q.o};padding:16px 40px;border:8px solid #ffd21f;border-radius:20px;background:rgba(10,12,30,.92);font:900 70px Inter;color:#ffd21f;white-space:nowrap;z-index:50">${esc(s.stampText)}</div>`; }
    h += host(W - 230, H + 40, 0.72, t, s.mood ?? "smug");
    return { bg: "dark", html: h };
  },
});

/* ---------- video 15 (9:16, ~25 s, the creator pace): one moving canvas, a word at a time, colour flashes between chapters ---------- */
// moving backgrounds of our own, one per chapter: Roblox-style studs on a floor, a blueprint grid, a scan field, a warm sky
function bg15(kind, lt, palette) {
  const { W, H } = SZ();
  if (kind === "blueprint") {
    const o = (lt * 40) % 300;
    return `<div class="layer" style="background:radial-gradient(ellipse 90% 70% at 50% 40%,#1550c8 0%,#0b2f86 55%,#061a4f 100%)"></div>
      <div class="layer" style="background-image:linear-gradient(rgba(170,210,255,.28) 2px,transparent 2px),linear-gradient(90deg,rgba(170,210,255,.28) 2px,transparent 2px),linear-gradient(rgba(170,210,255,.1) 1px,transparent 1px),linear-gradient(90deg,rgba(170,210,255,.1) 1px,transparent 1px);background-size:300px 300px,300px 300px,60px 60px,60px 60px;background-position:${o}px ${o * 0.6}px"></div>
      <div class="layer" style="background:radial-gradient(ellipse 75% 65% at 50% 45%,transparent 45%,rgba(2,8,30,.75) 100%)"></div>`;
  }
  if (kind === "scan") {
    const o = (lt * 120) % 12;
    return `<div class="layer" style="background:radial-gradient(ellipse 90% 70% at 50% 42%,#0f4a52 0%,#08292f 55%,#03131a 100%)"></div>
      <div class="layer" style="background:repeating-linear-gradient(0deg,rgba(80,255,200,.07) 0 2px,transparent 2px 12px);background-position:0 ${o}px"></div>
      <div style="position:absolute;left:0;right:0;top:${((lt * 0.45) % 1) * H - 200}px;height:200px;background:linear-gradient(180deg,transparent,rgba(61,220,160,.12),transparent)"></div>
      <div class="layer" style="background:radial-gradient(ellipse 75% 65% at 50% 45%,transparent 45%,rgba(0,8,10,.8) 100%)"></div>`;
  }
  if (kind === "warm") {
    return `<div class="layer" style="background:linear-gradient(165deg,#ffb347 0%,#ff6a3d 32%,#e8336f 62%,#5a1fb8 100%)"></div>
      <div class="layer" style="background:repeating-conic-gradient(from ${lt * 10}deg at 50% 38%,rgba(255,255,255,.09) 0deg 8deg,transparent 8deg 20deg);-webkit-mask-image:radial-gradient(circle at 50% 38%,#000 10%,transparent 75%)"></div>
      <div class="layer" style="background:radial-gradient(ellipse 80% 70% at 50% 45%,transparent 45%,rgba(40,0,40,.5) 100%)"></div>`;
  }
  // studs: a floor of Roblox-style studs running toward the horizon (perspective), under a blue night glow
  const o = (lt * 150) % 120;
  const base = palette?.base ?? "#2453c9 0%,#122f86 45%,#071442 80%,#040a24 100%";
  const stud = palette?.stud ?? "150,190,255", floor = palette?.floor ?? "40,80,200", grid = palette?.grid ?? "120,160,255";
  const rim = palette?.rim ?? "130,170,255";
  const side = 27 + Math.sin(lt * 0.53) * 14;
  return `<div class="layer" style="background:radial-gradient(ellipse 95% 70% at 50% 34%,${base})"></div>
    ${palette?.accent ? `<div class="layer" style="background:radial-gradient(ellipse 56% 42% at ${side}% 14%,rgba(${palette.accent},.30),transparent 78%)"></div>` : ""}
    <div class="layer" style="overflow:hidden;perspective:700px;perspective-origin:50% 30%"><div style="position:absolute;left:-60%;width:220%;top:${H * 0.42}px;height:${H * 1.6}px;transform:rotateX(68deg);transform-origin:50% 0;background-image:radial-gradient(circle at 50% 50%,rgba(${stud},.55) 0 17px,rgba(${floor},.45) 18px 24px,transparent 25px),linear-gradient(rgba(${grid},.18) 2px,transparent 2px),linear-gradient(90deg,rgba(${grid},.18) 2px,transparent 2px);background-size:120px 120px;background-position:0 ${o}px;-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 25%)"></div></div>
    <div style="position:absolute;left:0;right:0;top:${H * 0.36}px;height:${H * 0.12}px;background:radial-gradient(ellipse 60% 50% at 50% 50%,rgba(${rim},.35),transparent 70%)"></div>`;
}
// one word at a time, big and bold, popping on the spoken word (accent words in yellow)
function wordCapHTML(t, capY) {
  const ws = TL.words; let i = -1;
  for (let k = 0; k < ws.length; k++) { if (t >= ws[k].t - 0.03) i = k; else break; }
  if (i < 0) return "";
  const w = ws[i]; if (t > w.e + 0.35) return "";
  const txt = w.w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "").toUpperCase(), em = (TL.capEm ?? []).includes(txt.toLowerCase());
  const q = easeOut((t - w.t + 0.03) / 0.1), size = TL.capSize ?? 118;
  return `<div style="position:absolute;left:24px;right:24px;top:${capY}px;z-index:120;text-align:center;font:900 ${txt.length > 9 ? size * 0.86 : size}px Inter;letter-spacing:-0.02em;line-height:1;white-space:nowrap;transform:scale(${lerp(1.3, 1, q)});opacity:${clamp(q * 2)};color:${em ? "#ffd21f" : "#fff"};-webkit-text-stroke:15px #000;paint-order:stroke fill;filter:drop-shadow(0 10px 24px rgba(0,0,0,.55))">${esc(txt)}</div>`;
}
// the chapter wipe: a warm (or cool) radial flash that swells over the last frames of a scene and fades off the next
function flashHTML(t, s) {
  const i = TL.scenes.indexOf(s), nx = TL.scenes[i + 1];
  let o = 0, kind = null;
  if (s.flashIn && t - s.start < 0.3) { o = 1 - (t - s.start) / 0.3; kind = s.flashIn; }
  if (nx?.flashIn && t > nx.start - 0.1) { o = Math.max(o, (t - (nx.start - 0.1)) / 0.1); kind = nx.flashIn; }
  if (o <= 0) return "";
  const g = kind === "cool" ? "#ffffff 0%,#c9f0ff 20%,#5fb4ff 45%,rgba(90,70,255,.85) 72%,rgba(30,20,120,.0) 100%" : "#ffffff 0%,#fff0c8 18%,#ffa340 42%,rgba(255,70,120,.9) 70%,rgba(130,40,170,0) 100%";
  return `<div class="layer" style="z-index:300;background:radial-gradient(circle ${Math.round(lerp(300, 1700, easeOut(o)))}px at 50% 52%,${g});opacity:${clamp(o * 1.4)}"></div>`;
}
// a clip that keeps a render's burned-in captions out of frame (zoomed from the top)
const cropImg = (src, z, origin = 0) => `<img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% ${origin}%;transform:scale(${z})">`;

Object.assign(SCENES, {
  // "this whole video came from one sentence": the playing shot shrinks into a tilted card, the sentence lands on paper, a beam joins them
  reveal15(s, lt) {
    const { W, H } = SZ(); let h = bg15(s.bg15 ?? "studs", lt);
    const e = easeInOut(clamp((lt - 0.05) / 0.5)), cw = lerp(W, 470, e), ch = lerp(H, 836, e), cx = lerp(0, 575, e), cy = lerp(0, 430, e), rot = lerp(0, 5, e);
    const src = frameSrc(s.clip, lt, s.from ?? 0);
    const b = s.beamAt != null ? easeOut(clamp((lt - s.beamAt) / 0.35)) : 0;
    if (b > 0) {   // a glowing arrow curls from the sentence down into the video
      const L = 640, pulse = 0.6 + 0.4 * Math.sin(lt * 18), hx = lerp(240, 560, b), hy = lerp(900, 1120, b);
      h += `<svg class="draw" style="left:0;top:0;z-index:35" width="${W}" height="${H}"><path d="M 240 880 Q 230 1180 560 1120" fill="none" stroke="#ffd21f" stroke-width="${18 + 6 * pulse}" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - b)}" style="filter:drop-shadow(0 0 22px #ffd21f)"/>${b > 0.95 ? `<path d="M 528 1082 L 572 1118 L 524 1150" fill="none" stroke="#ffd21f" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>` : ""}</svg>`; }
    h += `<div style="position:absolute;left:${cx}px;top:${cy}px;width:${cw}px;height:${ch}px;border-radius:${34 * e}px;overflow:hidden;transform:rotate(${rot}deg);box-shadow:0 0 0 ${7 * e}px #fff,0 40px 100px rgba(0,0,0,.6),0 0 ${90 * b}px rgba(255,210,31,${0.6 * b});z-index:20">${cropImg(src, (s.crop ?? 1.3) * lerp(1, 1.04, clamp(lt / 2)))}</div>`;
    if (lt >= (s.paperAt ?? 0.4)) h += paper({ x: 290, y: 600, w: 470, text: s.text, label: s.label ?? "1 SENTENCE", labelColor: s.labelColor ?? "#e8336f", lt, at: s.paperAt ?? 0.4, rot: -5, size: 44, z: 30 });
    return { bg: "dark", html: h };
  },
  // "films every shot": real shots fly in on a tilted plane, each one playing
  wall15(s, lt) {
    const { W, H } = SZ(); let h = bg15(s.bg15 ?? "blueprint", lt), cards = "";
    const cw = 222, ch = 395, gap = 22, cols = 4, rows = 2, gw = cols * cw + (cols - 1) * gap, gh = rows * ch + gap;
    for (let i = 0; i < cols * rows; i++) {
      const at = i * 0.06, q = back((lt - at) / 0.42), o = clamp((lt - at) / 0.1), x = (i % cols) * (cw + gap), y = Math.floor(i / cols) * (ch + gap);
      cards += `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;border-radius:22px;overflow:hidden;opacity:${o};transform:translateY(${(1 - q) * 260}px) scale(${lerp(0.5, 1, q)});box-shadow:0 0 0 5px #fff,0 24px 60px rgba(0,0,0,.55)">${cropImg(frameSrc(s.clip, lt, i * 1.5 + 0.05), 1.3)}</div>`;
    }
    const drift = lerp(60, -90, easeInOut(lt / Math.max(0.8, s.dur)));
    h += `<div style="position:absolute;left:${(W - gw) / 2 + drift}px;top:${(H - gh) / 2 - 80}px;width:${gw}px;height:${gh}px;transform:perspective(1500px) rotateY(-14deg) rotateX(9deg) rotateZ(-3deg) scale(${lerp(0.98, 1.08, clamp(lt / 1.5))});transform-origin:50% 50%">${cards}</div>`;
    return { bg: "dark", html: h };
  },
  // "it watches its own previews": our real preview sheets on a tilted plane, a scan bar sweeping every shot; the presenter peeks up
  scan15(s, lt) {
    const { W, H } = SZ(); let h = bg15(s.bg15 ?? "scan", lt);
    const sw = 1000, sh = Math.round(sw * (s.aspect ?? 812 / 1728));   // video 20: s.aspect (sheet h/w), s.label
    (s.sheets ?? []).forEach((src, k) => {
      const q = pop(lt, k * 0.1, 0.6, 0.45), y = 250 + k * (sh + 50), u = clamp((lt - 0.2 - k * 0.15) / 0.95), bx = u * sw;
      h += `<div style="position:absolute;left:${(W - sw) / 2}px;top:${y}px;width:${sw}px;height:${sh}px;transform:perspective(1600px) rotateX(14deg) rotateZ(${k ? 2 : -2}deg) scale(${q.s});opacity:${q.o};border-radius:16px;overflow:hidden;box-shadow:0 0 0 5px rgba(255,255,255,.9),0 30px 80px rgba(0,0,0,.6)">
        <img src="${file(src)}" style="width:100%;height:100%;display:block">
        <div style="position:absolute;left:0;top:0;bottom:0;width:${bx}px;background:rgba(61,220,160,.16)"></div>
        ${u > 0 && u < 1 ? `<div style="position:absolute;left:${bx - 4}px;top:-10px;bottom:-10px;width:8px;background:#3ddca0;box-shadow:0 0 30px 10px rgba(61,220,160,.75)"></div>` : ""}</div>`;
    });
    const q = pop(lt, 0.05, 0.6, 0.4);
    h += `<div style="position:absolute;left:50%;top:130px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:14px 34px;border-radius:999px;background:#3ddca0;color:#04221a;font:900 46px Inter;letter-spacing:.04em;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5)">${esc(s.label ?? "CHECKING EVERY SHOT")}</div>`;
    if (s.peekAt != null) { const up = easeOut(clamp((lt - s.peekAt) / 0.3)) * (1 - easeInOut(clamp((lt - s.peekAt - 0.9) / 0.3))); if (up > 0) h += host(W - 230, H + 70 + (1 - up) * 560, 0.78, s.start + lt, "wow"); }
    return { bg: "dark", html: h };
  },
  // a real bug frame: it jolts in red on its word, then wipes to the real fix with a FIXED stamp
  fix15(s, lt) {
    const { W, H } = SZ(); let h = bg15(s.bg15 ?? "scan", lt);
    const cw = 720, ch = 1280, x = (W - cw) / 2, y = 190, q = pop(lt, 0, 0.8, 0.4);
    const sh = s.boxAt != null && lt >= s.boxAt ? Math.exp(-(lt - s.boxAt) * 10) * 20 : 0, sx = Math.sin(lt * 80) * sh, sy = Math.cos(lt * 63) * sh;
    const wq = s.fixAt != null ? easeInOut(clamp((lt - s.fixAt + 0.04) / 0.24)) : 0, cut = s.dir === "r" ? cw * wq : cw * (1 - wq);
    const clip = s.dir === "r" ? `inset(0 ${cw - cut}px 0 0)` : `inset(0 0 0 ${cut}px)`, bad = s.boxAt != null && lt >= s.boxAt && wq < 0.5;
    h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;border-radius:30px;overflow:hidden;transform:translate(${sx}px,${sy}px) scale(${q.s * lerp(1, 1.04, clamp(lt / 1.5))});opacity:${q.o};box-shadow:0 0 0 ${bad ? 9 : 6}px ${wq > 0.5 ? "#22c55e" : bad ? "#ef4444" : "#fff"},0 40px 100px rgba(0,0,0,.6)">
      ${vimg(file(s.before))}${wq > 0 ? `<div style="position:absolute;inset:0;clip-path:${clip}">${vimg(file(s.after))}</div><div style="position:absolute;left:${cut - 5}px;top:0;bottom:0;width:10px;background:#fff;box-shadow:0 0 30px rgba(255,255,255,.9);opacity:${wq < 1 ? 1 : 0}"></div>` : ""}
      ${bad ? `<div class="layer" style="background:rgba(239,68,68,${0.18 + 0.1 * Math.sin(lt * 20)})"></div>` : ""}
      <div style="position:absolute;left:18px;bottom:18px;padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.65);font:700 22px Inter;color:#ddd">${esc(wq > 0.5 ? s.afterTag ?? "after the fix" : s.tag ?? "our early test render")}</div></div>`;
    if (s.fixAt != null && lt >= s.fixAt + 0.12) { const p = pop(lt, s.fixAt + 0.12, 2.2, 0.28);
      h += `<div style="position:absolute;left:${W / 2}px;top:${y + 120}px;transform:translateX(-50%) rotate(-8deg) scale(${p.s});opacity:${p.o};padding:14px 44px;border:9px solid #22c55e;border-radius:22px;background:rgba(4,30,14,.9);font:900 104px Inter;color:#3ddc84;letter-spacing:.06em;white-space:nowrap;z-index:40">FIXED</div>`; }
    return { bg: "dark", html: h };
  },
  // "one sentence in": the sentence on paper drops into the final shot (a ring where it lands), "a whole story out" plays big
  drop15(s, lt) {
    const { W, H } = SZ(), z = lerp(1, 1.1, easeInOut(lt / Math.max(1, s.dur))) * (s.crop ?? 1.3);
    let h = `<div class="layer" style="overflow:hidden;background:#000">${cropImg(frameSrc(s.clip, lt, s.from ?? 0), z)}</div>`;
    const d = s.dropAt != null ? easeInOut(clamp((lt - s.dropAt) / 0.32)) : 0;
    if (d < 1) h += `<div style="position:absolute;left:0;right:0;top:0;height:${H}px;transform:translateY(${lerp(0, 760, d)}px) scale(${lerp(1, 0.12, d)});transform-origin:50% 300px;opacity:${1 - d * 0.6};z-index:30">${paper({ x: W / 2, y: 190, w: 900, text: s.text, label: "1 SENTENCE", labelColor: "#e8336f", lt, at: 0, rot: -2, size: 50, z: 30 })}</div>`;
    const r = s.dropAt != null ? clamp((lt - s.dropAt - 0.3) / 0.5) : 0;
    if (r > 0 && r < 1) h += `<div style="position:absolute;left:${W / 2 - 60}px;top:${1060 - 60}px;width:120px;height:120px;border-radius:50%;border:10px solid #ffd21f;transform:scale(${lerp(0.4, 9, easeOut(r))});opacity:${1 - r};z-index:31;box-shadow:0 0 40px #ffd21f"></div><div class="layer" style="background:#fff;opacity:${0.5 * (1 - easeOut(r * 3))};z-index:29"></div>`;
    return { bg: "dark", html: h };
  },
  // "what would yours be? comment it below": our own comment box types a rule, the send button pops, then the film loops to frame 0
  comment15(s, lt) {
    const { W, H } = SZ(); let h = bg15(s.bg15 ?? "studs", lt);
    const q = pop(lt, 0.02, 0.6, 0.45), n = s.typeAt != null ? Math.floor(clamp((lt - s.typeAt) / (s.typeDur ?? 0.7)) * s.typed.length) : 0, caret = Math.floor(lt * 2.4) % 2 === 0;
    const sent = s.sendAt != null ? clamp((lt - s.sendAt) / 0.3) : 0, fly = easeInOut(clamp((lt - (s.sendAt ?? 99) - 0.05) / 0.35));
    h += `<div style="position:absolute;left:60px;right:60px;top:${640 + fly * 520}px;height:170px;display:flex;align-items:center;gap:26px;padding:0 26px;border-radius:85px;background:#fff;box-shadow:0 30px 90px rgba(0,0,0,.5);transform:scale(${q.s * lerp(1, 0.85, fly)});opacity:${q.o * (1 - fly * 0.9)};z-index:30">
      <div style="flex:none;width:118px;height:118px;border-radius:50%;background:#0b1236;display:grid;place-items:center;box-shadow:0 0 0 5px #ffd21f"><img src="${file(TL.logo)}" style="width:80px;height:80px;object-fit:contain"></div>
      <div style="flex:1;min-width:0;font:800 56px Inter;color:${n ? "#111" : "#9a9a9a"};white-space:nowrap;overflow:hidden">${n ? esc(s.typed.slice(0, n)) : "Add a comment…"}${n && caret ? `<span style="display:inline-block;width:5px;height:56px;background:#111;vertical-align:-8px;margin-left:4px"></span>` : ""}</div>
      <div style="flex:none;width:112px;height:112px;border-radius:50%;background:#ffd21f;display:grid;place-items:center;transform:scale(${1 + 0.25 * Math.sin(Math.PI * sent)})"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></div></div>`;
    if (s.sendAt != null && lt >= s.sendAt && lt < s.sendAt + 0.5) { const r = clamp((lt - s.sendAt) / 0.5); h += `<div style="position:absolute;left:${W - 60 - 26 - 56 - 60}px;top:${640 + 85 - 60}px;width:120px;height:120px;border-radius:50%;border:7px solid #ffd21f;transform:scale(${lerp(0.6, 2.2, r)});opacity:${1 - r};z-index:31"></div>`; }
    const up = easeOut(clamp((lt - 0.05) / 0.35));
    h += host(W / 2, H + 40 + (1 - up) * 700, 1.25, s.start + lt, "smug");
    // the loop: the last moments become frame 0 (the giant Milo shot), so the replay starts seamlessly
    if (s.loop) { const lo = easeInOut(clamp((lt - (s.dur - (s.loop.d ?? 0.4))) / (s.loop.d ?? 0.4))); if (lo > 0) h += `<div class="layer" style="overflow:hidden;background:#000;opacity:${lo};z-index:200">${cropImg(frameSrc(s.loop.clip, 0, s.loop.from ?? 0), s.loop.crop ?? 1.3)}</div>`; }
    return { bg: "dark", html: h, noCaps: lt > s.dur - 0.35 };
  },
});

/* ---------- video 17 (9:16, ~21 s): "Can you tell which one is AI?" A on top, B below, the reveal, the comment CTA ---------- */
const LIME = "#bef264";
// a 9:16 clip inside a panel of pw x ph: zoom z, the window centred on y (0 top .. 1 bottom of the source), clamped
function panelImg(src, pw, ph, z = 1, y = 0.42) {
  const iw = pw * z, ih = iw * 16 / 9, top = clamp(ph / 2 - y * ih, ph - ih, 0);
  return `<img src="${src}" style="position:absolute;left:${(pw - iw) / 2}px;top:${top}px;width:${iw}px;height:${ih}px;object-fit:cover">`;
}
// the clip of a list that is showing at lt ({ clip, from, at, speed, z, y }) and its frame
function listFrame(list, lt) {
  const c = [...list].reverse().find((x) => lt >= (x.at ?? 0)) ?? list[0], d = lt - (c.at ?? 0);
  return { c, d, src: frameSrc(c.clip, d * (c.speed ?? 1), c.from ?? 0) };
}
function badge(letter, x, y, q, lit = false) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:150px;height:150px;border-radius:50%;display:grid;place-items:center;transform:scale(${q.s});opacity:${q.o};background:${lit ? LIME : "#fff"};color:#0b0d0f;font:900 104px Inter;box-shadow:0 0 0 8px #0b0d0f,0 14px 40px rgba(0,0,0,.55)${lit ? `,0 0 50px ${LIME}` : ""};z-index:60">${letter}</div>`;
}
Object.assign(SCENES, {
  // two clips stacked, A over B, labelled from frame 0; a punch-in on each spoken cue; then the suspense: the outlines
  // flip between A and B faster and faster under a big "A or B?"
  split17(s, lt) {
    const { W, H } = SZ(), PH = 940, GAP = 40, push = lerp(1, 1.05, clamp(lt / Math.max(1, s.dur)));
    const sus = s.suspenseAt != null && lt >= s.suspenseAt ? lt - s.suspenseAt : -1;
    const flips = sus >= 0 ? Math.floor(sus * 2.2 + sus * sus * 1.6) : -1, litSide = flips < 0 ? null : flips % 2 === 0 ? "a" : "b";
    let h = `<div class="layer" style="background:#07090a"></div>`;
    for (const side of ["a", "b"]) {
      const y0 = side === "a" ? 0 : PH + GAP, f = listFrame(s[side], lt);
      const pu = (s.punches ?? []).filter((p) => (p.side ?? "both") === "both" || p.side === side).map((p) => p.at).filter((a) => lt >= a).pop();
      const kick = pu != null ? 1 + 0.13 * Math.exp(-(lt - pu) * 7) : 1, sw = pu != null && lt - pu < 0.12 ? 1 : 0;
      const lit = litSide === side, dim = litSide && !lit;
      h += `<div style="position:absolute;left:0;top:${y0}px;width:${W}px;height:${PH}px;overflow:hidden;background:#000;filter:${dim ? "brightness(.55) saturate(.7)" : "none"};transform:scale(${lit ? 1.015 : 1})">${panelImg(f.src, W, PH, (f.c.z ?? 1) * push * kick, f.c.y ?? 0.42)}${sw ? `<div class="layer" style="background:#fff;opacity:.35"></div>` : ""}</div>`;
      h += `<div style="position:absolute;left:0;top:${y0}px;width:${W}px;height:${PH}px;box-shadow:inset 0 0 0 ${lit ? 14 : 6}px ${lit ? LIME : "rgba(255,255,255,.9)"}${lit ? `,inset 0 0 80px rgba(190,242,100,.55)` : ""};z-index:40;pointer-events:none"></div>`;
      h += badge(side.toUpperCase(), 40, y0 + 40, pop(lt, side === "a" ? -0.14 : -0.06, 0.5, 0.35), lit);
    }
    // the seam: a lime line across the middle
    h += `<div style="position:absolute;left:0;right:0;top:${PH + GAP / 2 - 3}px;height:6px;background:linear-gradient(90deg,transparent,${LIME},transparent);z-index:45;box-shadow:0 0 30px ${LIME}"></div>`;
    if (sus >= 0) {
      const q = pop(lt, s.suspenseAt, 0.4, 0.35), beat = 1 + 0.06 * Math.sin(sus * (14 + sus * 10));
      h += `<div style="position:absolute;left:50%;top:${PH + GAP / 2}px;transform:translate(-50%,-50%) scale(${q.s * beat});opacity:${q.o};padding:22px 56px;border-radius:999px;background:#0b0d0f;border:8px solid ${LIME};font:900 104px Inter;color:#fff;letter-spacing:-0.02em;white-space:nowrap;z-index:70;box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 60px rgba(190,242,100,.5)">A <span style="color:${LIME}">or</span> B?</div>`;
    }
    return { bg: "dark", html: h, noCaps: sus >= 0 };
  },
  // "B!": B bursts from the bottom half to the full screen, A greys out and slides away, the AI-GENERATED stamp lands;
  // then a short proof card: the real Roblox Studio screen recording of A
  reveal17(s, lt) {
    const { W, H } = SZ(), PH = 940, GAP = 40, e = easeInOut(clamp(lt / 0.42));
    let h = `<div class="layer" style="background:#07090a"></div>`;
    const a = listFrame([s.a], 0.6 + lt), b = listFrame(s.b, lt);
    h += `<div style="position:absolute;left:0;top:${-PH * e * 1.05}px;width:${W}px;height:${PH}px;overflow:hidden;filter:grayscale(${e}) brightness(${1 - 0.55 * e})">${panelImg(a.src, W, PH, s.a.z ?? 1, s.a.y ?? 0.42)}</div>`;
    const top = lerp(PH + GAP, 0, e), ph = lerp(PH, H, e), z = lerp(b.c.z ?? 1, 1.3, e), y = lerp(b.c.y ?? 0.45, (H / 2) / (W * 1.3 * 16 / 9), e);
    const sh = lt > 0.4 ? Math.exp(-(lt - 0.4) * 9) * 22 : 0;
    h += `<div style="position:absolute;left:0;top:${top}px;width:${W}px;height:${ph}px;overflow:hidden;transform:translate(${Math.sin(lt * 80) * sh}px,${Math.cos(lt * 61) * sh}px)">${panelImg(b.src, W, ph, z * lerp(1, 1.06, clamp((lt - 0.4) / 3)), y)}</div>`;
    const ring = clamp((lt - 0.38) / 0.5);
    h += `<div style="position:absolute;inset:0;box-shadow:inset 0 0 0 ${lerp(6, 16, e)}px ${LIME},inset 0 0 ${120 * e}px rgba(190,242,100,${0.5 * (1 - ring * 0.6)});z-index:40"></div>`;
    if (lt > 0.36 && lt < 0.7) h += `<div class="layer" style="background:#fff;opacity:${0.65 * (1 - (lt - 0.36) / 0.34)};z-index:41"></div>`;
    h += badge("B", lerp(40, W / 2 - 75, e), lerp(PH + GAP + 40, 110, e), { s: lerp(1, 1.25, e), o: 1 }, true);
    if (lt >= 0.32) { const q = pop(lt, 0.32, 2.3, 0.3); h += `<div style="position:absolute;left:50%;top:330px;transform:translateX(-50%) rotate(-7deg) scale(${q.s});opacity:${q.o};padding:18px 46px;border:10px solid ${LIME};border-radius:24px;background:rgba(10,16,6,.9);font:900 96px Inter;color:${LIME};letter-spacing:.04em;white-space:nowrap;z-index:50;box-shadow:0 20px 60px rgba(0,0,0,.6)">AI-GENERATED</div>`; }
    if (s.proofAt != null && lt >= s.proofAt - 0.05 && lt < s.proofAt + (s.proofDur ?? 1.6) + 0.3) {
      const d = lt - s.proofAt, inE = easeOut(clamp(d / 0.3)), outE = easeInOut(clamp((d - (s.proofDur ?? 1.6)) / 0.3)), x = lerp(W + 40, 70, inE) - outE * (W + 120), cw = W - 140, ch = Math.round(cw * 1112 / 1920);
      const src = frameSrc(s.proof.clip, Math.max(0, d), s.proof.from ?? 0);
      h += `<div style="position:absolute;left:${x}px;top:600px;width:${cw}px;z-index:80;transform:rotate(-2deg)">
        <div style="position:relative;width:${cw}px;height:${ch}px;border-radius:22px;overflow:hidden;box-shadow:0 0 0 7px #fff,0 30px 90px rgba(0,0,0,.7)"><img src="${src}" style="width:100%;height:100%;object-fit:cover;display:block"></div>
        <div style="margin:-34px auto 0;position:relative;width:max-content;padding:16px 34px;border-radius:16px;background:#fff;font:900 50px Inter;color:#0b0d0f;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5)"><span style="display:inline-grid;place-items:center;width:62px;height:62px;border-radius:50%;background:#0b0d0f;color:#fff;font:900 40px Inter;margin-right:16px;vertical-align:middle">A</span>made in Roblox Studio</div></div>`;
    }
    return { bg: "dark", html: h, noCaps: s.proofAt != null && lt >= s.proofAt && lt < s.proofAt + (s.proofDur ?? 1.6) };
  },
  // "Comment A or B, and follow": our AI character big, two comment bubbles pop on their words, a follow button pulses;
  // the last moments fade back into the opening split, so a replay starts seamlessly
  cta17(s, lt) {
    const { W, H } = SZ(), f = listFrame(s.clips, lt), z = lerp(1, 1.08, easeInOut(lt / Math.max(1, s.dur))) * (f.c.z ?? 1.3);
    let h = `<div class="layer" style="overflow:hidden;background:#000">${cropImg(f.src, z, 0)}</div><div class="layer" style="background:linear-gradient(180deg,rgba(0,0,0,.05) 40%,rgba(0,0,0,.55))"></div>`;
    const bubble = (letter, at, x, lit) => {
      if (at == null || lt < at) return "";
      const q = pop(lt, at, 0.3, 0.4), r = clamp((lt - at) / 0.5);
      return `<div style="position:absolute;left:${x}px;top:1270px;transform:scale(${q.s}) rotate(${lit ? 4 : -4}deg);opacity:${q.o};z-index:60">
        <div style="display:flex;align-items:center;gap:18px;padding:20px 34px 20px 20px;border-radius:44px;background:${lit ? LIME : "#fff"};box-shadow:0 20px 60px rgba(0,0,0,.55)"><span style="display:grid;place-items:center;width:96px;height:96px;border-radius:50%;background:#0b0d0f;color:#fff;font:900 64px Inter">${letter}</span><span style="font:900 54px Inter;color:#0b0d0f">${lit ? "it's B!" : "it's A"}</span></div>
        <div style="position:absolute;left:${lit ? 60 : 200}px;bottom:-26px;width:0;height:0;border-left:26px solid transparent;border-right:26px solid transparent;border-top:30px solid ${lit ? LIME : "#fff"}"></div>
        ${r < 1 ? `<div style="position:absolute;inset:-10px;border-radius:54px;border:7px solid ${lit ? LIME : "#fff"};opacity:${1 - r};transform:scale(${lerp(1, 1.3, r)})"></div>` : ""}</div>`;
    };
    h += bubble("A", s.aAt, 70, false) + bubble("B", s.bAt, 560, true);
    if (s.followAt != null && lt >= s.followAt) { const q = pop(lt, s.followAt, 0.4, 0.4), beat = 1 + 0.04 * Math.sin((lt - s.followAt) * 9);
      h += `<div style="position:absolute;left:50%;top:1560px;transform:translateX(-50%) scale(${q.s * beat});opacity:${q.o};display:flex;align-items:center;gap:18px;padding:24px 50px;border-radius:999px;background:#fe2c55;font:900 58px Inter;color:#fff;white-space:nowrap;z-index:60;box-shadow:0 20px 60px rgba(0,0,0,.55)"><span style="font-size:70px;line-height:1">+</span>Follow for the tutorial</div>`; }
    h += `<div style="position:absolute;left:50%;top:120px;transform:translateX(-50%);padding:12px 30px;border-radius:999px;background:rgba(11,13,15,.75);border:4px solid ${LIME};font:900 40px Inter;color:${LIME};letter-spacing:.06em;white-space:nowrap;z-index:55">MADE WITH AI</div>`;
    if (s.loop) { const d = s.loop.d ?? 0.45, lo = easeInOut(clamp((lt - (s.dur - d)) / d));
      if (lo > 0) { const PH = 940, GAP = 40, fa = frameSrc(s.loop.a.clip, 0, s.loop.a.from ?? 0), fb = frameSrc(s.loop.b.clip, 0, s.loop.b.from ?? 0);
        h += `<div class="layer" style="background:#07090a;opacity:${lo};z-index:200"><div style="position:absolute;left:0;top:0;width:${W}px;height:${PH}px;overflow:hidden">${panelImg(fa, W, PH, s.loop.a.z ?? 1, s.loop.a.y ?? 0.42)}</div><div style="position:absolute;left:0;top:${PH + GAP}px;width:${W}px;height:${PH}px;overflow:hidden">${panelImg(fb, W, PH, s.loop.b.z ?? 1, s.loop.b.y ?? 0.45)}</div></div>`; } }
    return { bg: "dark", html: h, noCaps: s.loop && lt > s.dur - 0.3 };
  },
});

/* ---------- video 19 (9:16, ~52 s): the real tutorial. Milo presents from the bottom 45 %, the top stage shows each step ---------- */
const STAGE = { x: 40, y: 64, w: 1000, h: 960 };
const YEL19 = "#ffd21f";
// floating blocks behind the stage, each at its own depth (parallax)
function depthBlocks(lt) {
  let h = "";
  for (let i = 0; i < 9; i++) {
    const d = 0.3 + (i % 3) * 0.35, sz = 40 + (i % 3) * 34, x = ((i * 271 + lt * 30 * d) % 1240) - 80, y = 80 + ((i * 197) % 900) + Math.sin(lt * 0.9 + i) * 14 * d;
    h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${sz}px;height:${sz}px;border-radius:${sz * 0.18}px;background:linear-gradient(140deg,rgba(150,190,255,${0.18 + d * 0.15}),rgba(40,80,200,${0.1 + d * 0.1}));border:2px solid rgba(170,205,255,${0.2 + d * 0.2});transform:rotate(${i * 23 + lt * 8 * d}deg);filter:blur(${(1 - d) * 3}px)"></div>`;
  }
  return h;
}
// kinetic title: each word drops in with a 3D extrude, on its own beat
function kTitle(lines, lt, at, { y = 380, size = 120, color = "#fff", em = [], gap = 1.05 } = {}) {
  if (lt < at) return "";
  let h = "", k = 0;
  lines.forEach((ln, r) => {
    const ws = ln.split(" ");
    h += `<div style="position:absolute;left:0;right:0;top:${y + r * size * gap}px;text-align:center;white-space:nowrap;z-index:70">`;
    for (const w of ws) {
      const q = back((lt - at - k * 0.07) / 0.38), o = clamp((lt - at - k * 0.07) / 0.1), c = em.includes(w.replace(/[^A-Za-z0-9>]/g, "").toUpperCase()) ? YEL19 : color;
      h += `<span style="display:inline-block;margin:0 ${size * 0.12}px;font:900 ${size}px Inter;letter-spacing:-0.03em;color:${c};opacity:${o};transform:translateY(${(1 - q) * -80}px) rotateX(${(1 - q) * 70}deg) scale(${lerp(1.4, 1, q)});-webkit-text-stroke:${size * 0.11}px #0b0d1f;paint-order:stroke fill;text-shadow:0 ${size * 0.05}px 0 #0b0d1f,0 ${size * 0.09}px 0 #1a2a6b,0 ${size * 0.13}px 0 #0b0d1f,0 ${size * 0.25}px ${size * 0.3}px rgba(0,0,0,.55)">${esc(w)}</span>`;
      k++;
    }
    h += `</div>`;
  });
  return h;
}
function chip19(text, x, y, q, { bg = YEL19, fg = "#111", size = 46, rot = -2, z = 75, icon = "" } = {}) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%) scale(${q.s}) rotate(${rot}deg);opacity:${q.o};padding:${size * 0.32}px ${size * 0.66}px;border-radius:999px;background:${bg};color:${fg};font:900 ${size}px Inter;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5),0 0 0 5px #0b0d1f;z-index:${z}">${icon}${esc(text)}</div>`;
}
const checkSvg = (c = "#22c55e", s = 70) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="${c}"/><path d="M6.5 12.5l3.5 3.5 7.5-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const xSvg = (s = 70) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#ef4444"/><path d="M7.5 7.5l9 9M16.5 7.5l-9 9" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/></svg>`;
function camAt19(keys, lt) {   // eased keyframes [{at, fx, fy, z}] -> the current one
  if (!keys?.length) return { fx: 0.5, fy: 0.5, z: 1 };
  let a = keys[0], b = keys[0];
  for (const k of keys) { if (lt >= k.at) { a = k; b = k; } else { b = k; break; } }
  if (a === b) return a;
  const e = easeInOut(clamp((lt - a.at) / Math.max(0.01, Math.min(0.7, b.at - a.at))));
  return { fx: lerp(a.fx, b.fx, e), fy: lerp(a.fy, b.fy, e), z: lerp(a.z, b.z, e) };
}
// a screen recording in an app frame: the camera pans and zooms inside it; nothing there yet = a clear placeholder slot
function recFrame(r, lt, { x, y, w, h }) {
  const bar = 58, iw = w, ih = h - bar;
  let inner;
  if (TL.clips[r.clip]) {
    const c = camAt19(r.cam, lt), sw = r.srcW ?? 1440, sh = r.srcH ?? 810, base = Math.max(iw / sw, ih / sh), sc = base * c.z;
    const left = clamp(iw / 2 - c.fx * sw * sc, iw - sw * sc, 0), top = clamp(ih / 2 - c.fy * sh * sc, ih - sh * sc, 0);
    inner = `<img src="${frameSrc(r.clip, lt * (r.speed ?? 1), r.from ?? 0)}" style="position:absolute;left:${left}px;top:${top}px;width:${sw * sc}px;height:${sh * sc}px">`;
  } else {
    inner = `<div class="layer" style="background:repeating-linear-gradient(135deg,#14182e 0 26px,#191e3a 26px 52px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px"><div style="font:900 52px Inter;color:${LIME};text-align:center;line-height:1.15;white-space:pre-line">${esc(r.placeholder ?? "YOUR RECORDING")}</div><div style="font:700 30px Inter;color:rgba(255,255,255,.6)">goes here: Videos / Captures</div></div>`;
  }
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:26px;overflow:hidden;background:#101114;box-shadow:0 0 0 5px rgba(255,255,255,.92),0 40px 100px rgba(0,0,0,.6)">
    <div style="position:absolute;left:0;right:0;top:0;height:${bar}px;background:#1d1f24;display:flex;align-items:center;gap:12px;padding:0 22px"><span style="width:16px;height:16px;border-radius:50%;background:#ff5f57"></span><span style="width:16px;height:16px;border-radius:50%;background:#febc2e"></span><span style="width:16px;height:16px;border-radius:50%;background:#28c840"></span><span style="margin-left:18px;flex:1;height:34px;border-radius:17px;background:#2c2f36;color:#cfd3dc;font:700 22px Inter;display:flex;align-items:center;padding:0 18px">${esc(r.url ?? "")}</span>${r.tag ? `<span style="font:900 20px Inter;color:${YEL19}">${esc(r.tag)}</span>` : ""}</div>
    <div style="position:absolute;left:0;top:${bar}px;width:${iw}px;height:${ih}px;overflow:hidden">${inner}</div></div>`;
}
function stepBadge(n, text, lt, at = 0) {
  if (n == null || lt < at) return "";
  const q = pop(lt, at, 0.5, 0.4);
  return `<div style="position:absolute;left:${STAGE.x + 10}px;top:${STAGE.y - 30}px;transform:scale(${q.s});transform-origin:0 50%;opacity:${q.o};display:flex;align-items:center;gap:14px;padding:10px 26px 10px 10px;border-radius:999px;background:#0b0d1f;border:4px solid ${LIME};z-index:90;box-shadow:0 12px 30px rgba(0,0,0,.5)"><span style="display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:${LIME};font:900 32px Inter;color:#0b0d1f">${n}</span><span style="font:900 34px Inter;color:#fff;letter-spacing:.04em">${esc(text)}</span></div>`;
}
// Milo, the presenter: talks with the voice, reacts (mood changes), bounces on beats, points up at the end
function presenter(s, lt, t) {
  const { W, H } = SZ(), k = s.presenterScale ?? 1.22, bottom = H + (s.presenterBottom ?? 120);
  const mood = [...(s.reacts ?? [])].reverse().find((r) => lt >= r.at)?.mood ?? s.mood ?? "talk";
  const b = (s.bounces ?? []).filter((a) => lt >= a).pop(), jump = b != null ? Math.sin(clamp((lt - b) / 0.32) * Math.PI) * 46 : 0;
  const sway = Math.sin(t * 1.3) * 10;
  let h = `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform:translate(${sway}px,${-jump}px);z-index:30">${host(W / 2, bottom, k, t, mood, s.expressive)}</div>`;
  if (s.point != null && lt >= s.point) {   // a blocky arm (striped sleeve, skin hand) pointing up at the text
    const time = lt - s.point, e = back(time / 0.4), retract = s.pointFor == null ? 1 : 1 - easeInOut(clamp((time - s.pointFor) / 0.38));
    const aw = 92 * k, al = 360 * k, sx = W / 2 + 470 * k / 2 - 70 * k + sway, sy = bottom - 360 * k + 60 * k - jump;
    h += `<div style="position:absolute;left:${sx - aw / 2}px;top:${sy - al}px;width:${aw}px;height:${al}px;transform-origin:50% 100%;transform:rotate(${lerp(150, 17, e * retract) + Math.sin(time * 4) * 2 * retract}deg);z-index:31">
      <div style="position:absolute;left:0;top:${aw}px;width:${aw}px;height:${al - aw}px;border-radius:${18 * k}px;background:repeating-linear-gradient(0deg,#86c04a 0 ${30 * k}px,#d9ea6e ${30 * k}px ${60 * k}px);box-shadow:inset -10px 0 20px rgba(20,30,90,.25)"></div>
      <div style="position:absolute;left:${-4 * k}px;top:0;width:${aw + 8 * k}px;height:${aw + 10 * k}px;border-radius:${22 * k}px;background:#efbd8c;box-shadow:inset -8px -6px 14px rgba(40,60,150,.18)"></div></div>`;
  }
  return h;
}
function stageWrap(inner, lt, tilt = 1) {
  const ry = Math.sin(lt * 0.55) * 3.5 * tilt, rx = 5 * tilt + Math.sin(lt * 0.4) * 1.2 * tilt;
  return `<div style="position:absolute;left:0;top:0;width:${SZ().W}px;height:${STAGE.y + STAGE.h + 60}px;perspective:1800px;perspective-origin:50% 40%;z-index:20"><div style="position:absolute;inset:0;transform:rotateX(${rx}deg) rotateY(${ry}deg);transform-origin:50% 60%;transform-style:preserve-3d">${inner}</div></div>`;
}
function vCard(src, x, y, w, rot, z = 1, extra = "", origin = 0) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${w * 16 / 9}px;border-radius:26px;overflow:hidden;transform:rotate(${rot}deg);box-shadow:0 0 0 6px #fff,0 40px 90px rgba(0,0,0,.6);background:#000;${extra}">${cropImg(src, z, origin)}</div>`;
}

Object.assign(SCENES, {
  tut(s, lt) {
    const { W, H } = SZ(), t = s.start + lt;
    let h = bg15("studs", lt) + depthBlocks(lt), top = "", over = "";
    const T = s.top ?? {};
    if (T.kind === "two") {   // two stories playing side by side; a punch on each kick
      const kick = (T.kicks ?? []).filter((a) => lt >= a).pop(), kz = kick != null ? 1 + 0.12 * Math.exp(-(lt - kick) * 7) : 1, cw = 440, y0 = 140;
      const fa = listFrame(T.a, lt), fb = listFrame(T.b, lt), dr = Math.sin(lt * 1.1) * 10;
      top += vCard(fa.src, 70 + dr, y0 + 10, cw, -5, 1.3 * kz * lerp(1, 1.08, clamp(lt / 6)), `transform:rotate(-5deg) translateZ(40px)`);
      top += vCard(fb.src, W - 70 - cw - dr, y0 - 20, cw, 5, 1.3 * kz * lerp(1.04, 1, clamp(lt / 6)), `transform:rotate(5deg) translateZ(80px)`);
      for (const ti of T.titles ?? []) if (lt >= ti.at && lt < (ti.until ?? 1e9)) over += kTitle(ti.lines, lt, ti.at, { y: ti.y ?? 330, size: ti.size ?? 118, em: ti.em ?? [] });
    }
    if (T.kind === "rec") {
      top += recFrame(T.rec, lt, { x: STAGE.x, y: STAGE.y + 40, w: STAGE.w, h: T.h ?? 880 });
      for (const c of T.callouts ?? []) if (lt >= c.at && lt < (c.until ?? 1e9)) over += chip19(c.text, c.x ?? W / 2, c.y ?? 900, pop(lt, c.at, 0.4, 0.38), { rot: c.rot ?? -3, size: c.size ?? 44, bg: c.bg ?? YEL19 });
      for (const hl of T.highlights ?? []) if (lt >= hl.at && lt < (hl.until ?? hl.at + 1.4)) { const q = easeOut(clamp((lt - hl.at) / 0.35));
        over += `<div style="position:absolute;left:${hl.x}px;top:${hl.y}px;width:${hl.w * q}px;height:${hl.h}px;border-radius:10px;background:rgba(255,210,31,.32);box-shadow:0 0 0 4px ${YEL19};z-index:60"></div>`; }
    }
    if (T.kind === "chat") {   // our own animated Claude chat (owner 2026-11-20): the prompt types, is sent, the answer streams
      const x = STAGE.x, y = STAGE.y + 40, w = STAGE.w, h = 880, bar = 74;
      let msgs = "", hgt = 0;
      for (const m of T.msgs) {
        if (m.role === "user") {
          if (lt < m.sendAt) continue;
          const q = pop(lt, m.sendAt, 0.85, 0.3);
          msgs += `<div style="display:flex;justify-content:flex-end;margin:0 0 22px;opacity:${q.o};transform:scale(${q.s});transform-origin:100% 100%"><div style="max-width:78%;padding:20px 26px;border-radius:26px 26px 8px 26px;background:#3a3631;font:600 31px Inter;line-height:1.35;color:#f3efe8">${esc(m.text)}</div></div>`;
          hgt += 60 + Math.ceil(m.text.length / 34) * 42;
        } else {
          if (lt < m.at) continue;
          const all = m.lines.join("\n"), n = Math.floor(clamp((lt - m.at) / Math.max(0.3, m.dur)) * all.length), shown = all.slice(0, n).split("\n");
          const hlOn = m.hl != null && lt >= m.hlAt;
          msgs += `<div style="display:flex;gap:18px;margin:0 0 22px"><div style="flex:none;margin-top:4px">${claudeMark(46, ORANGE)}</div><div style="flex:1;min-width:0;font:500 30px Inter;line-height:1.42;color:#ece7df">${shown.map((ln, i) => `<div style="margin:0 0 10px;${i === 0 && m.title ? "font-weight:900;font-size:34px;color:#fff" : ""};${hlOn && i === m.hl ? `background:rgba(255,210,31,.28);box-shadow:0 0 0 4px ${YEL19};border-radius:8px;padding:2px 8px` : ""}">${esc(ln)}${i === shown.length - 1 && n < all.length ? `<span style="display:inline-block;width:14px;height:28px;margin-left:4px;vertical-align:-4px;background:${ORANGE};border-radius:3px"></span>` : ""}</div>`).join("")}</div></div>`;
          hgt += shown.reduce((a, ln) => a + 52 + Math.floor(ln.length / 46) * 42, 0) + 22;
        }
      }
      const area = h - bar - 170, scroll = Math.max(0, hgt - area);
      const typing = T.msgs.find((m) => m.role === "user" && lt >= m.typeAt && lt < m.sendAt);
      const tn = typing ? Math.floor(clamp((lt - typing.typeAt) / Math.max(0.2, typing.sendAt - typing.typeAt - 0.15)) * typing.text.length) : 0;
      top += `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:26px;overflow:hidden;background:#262421;box-shadow:0 0 0 5px rgba(255,255,255,.92),0 40px 100px rgba(0,0,0,.6)">
        <div style="position:absolute;left:0;right:0;top:0;height:${bar}px;background:#1f1d1a;display:flex;align-items:center;gap:16px;padding:0 28px;border-bottom:2px solid #34312c">${claudeMark(40, ORANGE)}<span style="font:800 32px Inter;color:#f3efe8">Claude</span><span style="margin-left:auto;font:700 22px Inter;color:#9c958a">${esc(T.chatTitle ?? "New chat")}</span></div>
        <div style="position:absolute;left:34px;right:34px;top:${bar + 28}px;height:${area}px;overflow:hidden"><div style="transform:translateY(${-scroll}px);transition:none">${msgs}</div></div>
        <div style="position:absolute;left:30px;right:30px;bottom:28px;min-height:110px;border-radius:26px;background:#302e2a;border:2px solid #48443e;padding:22px 120px 22px 26px;font:500 29px Inter;line-height:1.35;color:${tn ? "#f3efe8" : "#8d877d"}">${tn ? esc(typing.text.slice(0, tn)) + `<span style="display:inline-block;width:3px;height:30px;background:#f3efe8;vertical-align:-5px;margin-left:2px;opacity:${Math.floor(lt * 2.4) % 2 ? 1 : 0.2}"></span>` : "Reply to Claude…"}
          <div style="position:absolute;right:20px;bottom:20px;width:68px;height:68px;border-radius:18px;background:${tn ? ORANGE : "#4a463f"};display:grid;place-items:center"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></div></div></div>`;
      for (const c of T.callouts ?? []) if (lt >= c.at && lt < (c.until ?? 1e9)) over += chip19(c.text, c.x ?? W / 2, c.y ?? 960, pop(lt, c.at, 0.4, 0.38), { rot: c.rot ?? -3, size: c.size ?? 44, bg: c.bg ?? YEL19 });
      if (T.label) over += `<div style="position:absolute;left:${x + w - 20}px;top:${y + bar + 14}px;transform:translateX(-100%);padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.6);font:800 20px Inter;color:#bbb;z-index:85">${esc(T.label)}</div>`;
    }
    if (T.kind === "cards") {   // the story becomes scene cards: a stack fans out, then opens into a storyboard grid
      const g = T.gridAt != null ? easeInOut(clamp((lt - T.gridAt) / 0.55)) : 0;
      T.cards.forEach((c, i) => {
        const at = (T.first ?? 0.1) + i * (T.every ?? 0.18), q = back((lt - at) / 0.42), o = clamp((lt - at) / 0.12);
        if (o <= 0) return;
        const fanX = W / 2 - 290 + (i - 2.5) * 34, fanY = 290 + i * 22, fanR = (i - 2.5) * 4.5;
        const col = i % 3, row = Math.floor(i / 3), gx = 50 + col * 330, gy = 120 + row * 450;
        const x = lerp(fanX, gx, g), y = lerp(fanY, gy, g), w = lerp(580, 310, g), rot = lerp(fanR, 0, g);
        top += `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;transform:translateY(${(1 - q) * 300}px) rotate(${rot}deg) scale(${lerp(0.6, 1, q)});opacity:${o};border-radius:22px;background:#fffdf7;box-shadow:0 0 0 5px #0b0d1f,0 26px 60px rgba(0,0,0,.5);overflow:hidden;z-index:${10 + i}">
          <div style="height:${lerp(0, 170, g)}px;overflow:hidden;position:relative;background:#000">${g > 0.05 ? cropImg(file(c.img), 1.35, 0) : ""}</div>
          <div style="padding:16px 20px 18px"><div style="font:900 22px Inter;color:#e8336f;letter-spacing:.08em">SCENE ${i + 1}</div>
          <div style="font:800 ${lerp(36, 21, g)}px Inter;color:#111;line-height:1.22;margin-top:6px">&ldquo;${esc(c.say)}&rdquo;</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">${c.who.map((x) => `<span style="padding:5px 12px;border-radius:999px;background:#dff1ff;font:800 ${lerp(20, 16, g)}px Inter;color:#1550c8">👤 ${esc(x)}</span>`).join("")}<span style="padding:5px 12px;border-radius:999px;background:#fff1c7;font:800 ${lerp(20, 16, g)}px Inter;color:#8a5a00">🎥 ${esc(c.cam)}</span></div></div></div>`;
      });
      for (const c of T.chips ?? []) if (lt >= c.at) over += chip19(c.text, c.x, c.y, pop(lt, c.at, 0.4, 0.38), { rot: c.rot ?? -3, bg: c.bg ?? YEL19, size: 42 });
    }
    if (T.kind === "consist") {   // the same Milo in three scenes (checks on hair, shirt, face), then a changed one (red X)
      const bad = T.badAt != null ? easeInOut(clamp((lt - T.badAt) / 0.35)) : 0, cw = 300;
      T.imgs.forEach((src, i) => {
        const at = 0.05 + i * 0.12, q = back((lt - at) / 0.4), x = 40 + i * (cw + 30), y = 170;
        const wrong = bad > 0 && T.wrong?.includes(i);
        top += `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${cw * 16 / 9}px;border-radius:22px;overflow:hidden;transform:scale(${lerp(0.6, 1, q)}) rotate(${(i - 1) * 2}deg);opacity:${clamp(q * 2)};box-shadow:0 0 0 6px ${wrong ? "#ef4444" : bad > 0 ? "#22c55e" : "#fff"},0 30px 70px rgba(0,0,0,.55)">
          ${cropImg(file(src), 1.3, 0)}
          ${wrong ? `<img src="${file(src)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 0;filter:hue-rotate(${150 + i * 40}deg) saturate(1.4);transform:scale(-1.3,1.3);opacity:${bad}">` : ""}</div>`;
        const ck = T.checkAt != null && lt >= T.checkAt + i * 0.15 ? pop(lt, T.checkAt + i * 0.15, 0.3, 0.35) : null;
        if (ck) over += `<div style="position:absolute;left:${x + cw / 2 - 40}px;top:${y + cw * 16 / 9 - 50}px;transform:scale(${ck.s});opacity:${ck.o};z-index:70">${wrong ? xSvg(84) : checkSvg("#22c55e", 84)}</div>`;
      });
      for (const c of T.chips ?? []) if (lt >= c.at && lt < (c.until ?? 1e9)) over += chip19(c.text, c.x, c.y, pop(lt, c.at, 0.4, 0.38), { rot: c.rot ?? -3, bg: c.bg ?? YEL19, fg: c.fg ?? "#111", size: c.size ?? 40 });
      if (bad > 0) over += `<div style="position:absolute;left:50%;top:150px;transform:translateX(-50%) rotate(-3deg) scale(${lerp(0.6, 1, bad)});opacity:${bad};padding:12px 30px;border-radius:14px;background:#ef4444;font:900 40px Inter;color:#fff;white-space:nowrap;z-index:80;box-shadow:0 14px 40px rgba(0,0,0,.5)">✕ CHARACTER CHANGES · EXAMPLE (EDITED)</div>`;
    }
    if (T.kind === "zyvo") {   // the real page (free test mode), then the clips appear one by one, then the finished video
      const toShots = T.shotsAt != null ? easeInOut(clamp((lt - T.shotsAt) / 0.45)) : 0;
      // first the address typed big (tryzyvo.com), then it drops into the page's own address bar
      const ua = T.url, pageIn = ua ? easeInOut(clamp((lt - ua.pageAt) / 0.4)) : 1, recLt = ua ? Math.max(0, lt - ua.pageAt) : lt;
      if (ua && pageIn < 1) { const q = pop(lt, ua.at, 0.6, 0.4), n = Math.floor(clamp((lt - ua.at - 0.15) / ua.dur) * ua.text.length), caret = Math.floor(lt * 2.4) % 2 === 0 || n < ua.text.length;
        over += `<div style="position:absolute;left:90px;right:90px;top:${lerp(380, 150, pageIn)}px;height:150px;border-radius:75px;background:#fff;display:flex;align-items:center;gap:26px;padding:0 50px;box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 8px ${YEL19};transform:scale(${q.s * lerp(1, 0.6, pageIn)});opacity:${q.o * (1 - pageIn)};z-index:90">
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>
          <span style="font:900 82px Inter;color:#111;letter-spacing:-0.02em">${esc(ua.text.slice(0, n))}</span>${caret ? `<span style="display:inline-block;width:6px;height:80px;background:#111;margin-left:-18px"></span>` : ""}</div>`; }
      if (toShots < 1 && pageIn > 0) top += `<div style="position:absolute;inset:0;opacity:${(1 - toShots) * pageIn};transform:scale(${lerp(1, 0.9, toShots) * lerp(0.92, 1, pageIn)})">${recFrame(T.rec, recLt, { x: STAGE.x, y: STAGE.y + 40, w: STAGE.w, h: 700 })}</div>`;
      if (toShots > 0) {
        const cw = 290, ch = cw * 16 / 9 * 0.62;
        T.shots.forEach((src, i) => {
          const at = T.shotsAt + 0.25 + i * (T.every ?? 0.32), q = back((lt - at) / 0.38), o = clamp((lt - at) / 0.1), done = lt >= at + 0.28;
          if (o <= 0) return;
          const x = 55 + (i % 3) * (cw + 25), y = 140 + Math.floor(i / 3) * (ch + 70);
          top += `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;border-radius:18px;overflow:hidden;transform:scale(${lerp(0.5, 1, q)});opacity:${o};box-shadow:0 0 0 5px ${done ? LIME : "#fff"},0 24px 60px rgba(0,0,0,.5)">
            <div class="layer" style="filter:${done ? "none" : "blur(6px) brightness(.7)"}">${cropImg(file(src), 1.3, 0)}</div>
            <div style="position:absolute;left:12px;top:10px;padding:4px 12px;border-radius:999px;background:rgba(0,0,0,.7);font:900 20px Inter;color:#fff">CLIP ${i + 1}</div>
            ${done ? `<div style="position:absolute;right:10px;bottom:10px">${checkSvg("#22c55e", 46)}</div>` : `<div class="layer" style="background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.35) 50%,transparent 70%);transform:translateX(${((lt * 2.2) % 2 - 1) * 100}%)"></div>`}</div>`;
        });
      }
      if (T.finalAt != null && lt >= T.finalAt) { const q = pop(lt, T.finalAt, 0.5, 0.45); top += `<div style="position:absolute;left:${W / 2 - 230}px;top:110px;transform:scale(${q.s}) rotate(-2deg);opacity:${q.o};z-index:40">${vCard(frameSrc(T.final.clip, lt - T.finalAt, T.final.from ?? 0), 0, 0, 460, 0, 1.3)}</div>`;
        over += chip19("READY TO POST", W / 2 + 230, 300, pop(lt, T.finalAt + 0.3, 0.4, 0.38), { bg: LIME, rot: 6, size: 40 }); }
      if (T.testMode && toShots < 1 && pageIn > 0) over += `<div style="position:absolute;left:${STAGE.x + STAGE.w - 20}px;top:${STAGE.y + 64}px;transform:translateX(-100%);padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.75);font:800 22px Inter;color:#ddd;white-space:nowrap;z-index:85;opacity:${(1 - toShots) * pageIn}">free test mode · sped up</div>`;
    }
    if (T.kind === "secret") {   // weak opening vs strong opening: their first 2 seconds, side by side, a timer
      const cw = 420, sp = T.splitAt != null ? easeInOut(clamp((lt - T.splitAt) / 0.45)) : 0, timer = T.timerAt != null ? clamp((lt - T.timerAt) / 2) : 0;
      const loop2 = (at) => (lt < at ? 0 : (lt - at) % 1.8);
      const wx = lerp(W / 2 - cw / 2, 60, sp), sx = lerp(W / 2 - cw / 2, W - 60 - cw, sp);
      if (sp > 0) top += vCard(frameSrc(T.weak.clip, loop2(T.splitAt), T.weak.from ?? 0), wx, 190, cw, -3, 1, `filter:grayscale(${T.judgeAt != null && lt >= T.judgeAt ? 0.7 : 0}) brightness(${T.judgeAt != null && lt >= T.judgeAt ? 0.7 : 1})`);
      top += vCard(frameSrc(T.strong.clip, loop2(T.splitAt ?? 0), T.strong.from ?? 0), sx, 170, cw, 3, 1, `box-shadow:0 0 0 6px ${T.judgeAt != null && lt >= T.judgeAt ? "#22c55e" : "#fff"},0 40px 90px rgba(0,0,0,.6)`);
      if (T.judgeAt != null && lt >= T.judgeAt) {
        over += `<div style="position:absolute;left:${wx + cw / 2 - 45}px;top:${190 + cw * 16 / 9 - 110}px;transform:scale(${pop(lt, T.judgeAt, 0.3, 0.35).s});z-index:70">${xSvg(90)}</div>`;
        over += `<div style="position:absolute;left:${sx + cw / 2 - 45}px;top:${170 + cw * 16 / 9 - 110}px;transform:scale(${pop(lt, T.judgeAt + 0.12, 0.3, 0.35).s});z-index:70">${checkSvg("#22c55e", 90)}</div>`;
        over += chip19(T.weak.label, wx + cw / 2, 165, pop(lt, T.judgeAt, 0.4, 0.38), { bg: "#ef4444", fg: "#fff", size: 30, rot: -4 });
        over += chip19(T.strong.label, sx + cw / 2, 145, pop(lt, T.judgeAt + 0.12, 0.4, 0.38), { bg: "#22c55e", fg: "#fff", size: 30, rot: 4 });
      }
      if (T.timerAt != null && lt >= T.timerAt) { const q = pop(lt, T.timerAt, 0.5, 0.4);
        over += `<div style="position:absolute;left:50%;top:${lerp(560, 920, sp)}px;transform:translate(-50%,-50%) scale(${q.s});opacity:${q.o};padding:14px 40px;border-radius:999px;background:#0b0d1f;border:6px solid ${YEL19};font:900 64px Inter;color:#fff;white-space:nowrap;z-index:80;font-variant-numeric:tabular-nums">⏱ ${(timer * 2).toFixed(1)} s</div>`; }
      if (T.swipeAt != null && lt >= T.swipeAt) { const e = easeInOut(clamp((lt - T.swipeAt) / 0.5));
        over += `<div style="position:absolute;left:${wx + cw / 2}px;top:${560 - e * 420}px;transform:translate(-50%,-50%);opacity:${1 - e};font:900 120px Inter;z-index:85">👆</div>`; }
      for (const ti of T.titles ?? []) if (lt >= ti.at && lt < (ti.until ?? 1e9)) over += kTitle(ti.lines, lt, ti.at, { y: ti.y ?? 380, size: ti.size ?? 110, em: ti.em ?? [] });
    }
    if (T.kind === "recap") {   // the whole process in five icons, one after another, joined by a line
      const items = T.items, n = items.length, gx = (W - 260) / (n - 1);
      items.forEach((it, i) => {
        const at = 0.05 + i * (T.every ?? 0.13), q = back((lt - at) / 0.38), x = 130 + i * gx, y = 520;
        if (i > 0) { const e = clamp((lt - at + 0.05) / 0.15); top += `<div style="position:absolute;left:${x - gx}px;top:${y - 4}px;width:${gx * e}px;height:8px;background:${LIME};box-shadow:0 0 18px ${LIME};border-radius:4px"></div>`; }
        top += `<div style="position:absolute;left:${x - 68}px;top:${y - 68}px;width:136px;height:136px;border-radius:34px;background:#0b0d1f;border:6px solid ${LIME};display:grid;place-items:center;font:900 60px Inter;transform:scale(${lerp(0.3, 1, q)});opacity:${clamp(q * 2)};box-shadow:0 20px 50px rgba(0,0,0,.5)">${it.icon}</div>`;
        top += `<div style="position:absolute;left:${x - 90}px;top:${y + 86}px;width:180px;text-align:center;font:900 27px Inter;line-height:1.15;color:#fff;opacity:${clamp((lt - at - 0.1) / 0.2)};-webkit-text-stroke:6px #0b0d1f;paint-order:stroke fill">${esc(it.label)}</div>`;
      });
      for (const ti of T.titles ?? []) if (lt >= ti.at) over += kTitle(ti.lines, lt, ti.at, { y: ti.y ?? 170, size: ti.size ?? 96, em: ti.em ?? [] });
    }
    if (T.kind === "cta") {
      const fa = listFrame(T.a, lt), fb = listFrame(T.b, lt), cw = 360;
      top += vCard(fa.src, 60, 300, cw, -7, 1.3, `opacity:.95`);
      top += vCard(fb.src, W - 60 - cw, 280, cw, 7, 1.3, `opacity:.95`);
      for (const ti of T.titles ?? []) if (lt >= ti.at) over += kTitle(ti.lines, lt, ti.at, { y: ti.y ?? 120, size: ti.size ?? 128, em: ti.em ?? [] });
      if (T.followAt != null && lt >= T.followAt) { const q = pop(lt, T.followAt, 0.4, 0.4), beat = 1 + 0.04 * Math.sin((lt - T.followAt) * 9);
        over += `<div style="position:absolute;left:50%;top:${T.followY ?? 930}px;transform:translate(-50%,-50%) scale(${q.s * beat});opacity:${q.o};display:flex;align-items:center;gap:16px;padding:22px 50px;border-radius:999px;background:#fe2c55;font:900 56px Inter;color:#fff;white-space:nowrap;z-index:85;box-shadow:0 20px 60px rgba(0,0,0,.55),0 0 0 6px #0b0d1f"><span style="font-size:66px;line-height:1">+</span>Follow</div>`; }
      if (T.loop) { const d = T.loop.d ?? 0.45, lo = easeInOut(clamp((lt - (s.dur - d)) / d)); if (lo > 0) over += `<div class="layer" style="z-index:300;opacity:${lo};background:#000">${cropImg(frameSrc(T.loop.clip, 0, T.loop.from ?? 0), 1.3, 0)}</div>`; }
    }
    h += stageWrap(top, lt, s.tilt ?? 1) + over;
    h += stepBadge(s.step?.n, s.step?.text, lt, s.step?.at ?? 0.05);
    h += presenter(s, lt, t);
    return { bg: "dark", html: h, noCaps: !!(s.top?.loop && lt > s.dur - 0.3) };
  },
});

Object.assign(SCENES, {
  // video 20: "No AI video subscription. Just Claude Pro and Roblox Studio." A subscription card gets a red X drawn on
  // its word and flies off; the two real tools pop in as app tiles with a "+", the free kit chip glows under them
  need20(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = bg15(s.bg15 ?? "studs", lt);
    const swap = s.swapAt ?? 1.2, out = easeInOut(clamp((lt - swap) / 0.35));
    if (out < 1) {
      const q = pop(lt, 0, 0.6, 0.45), cw = 760, ch = 560, x = (W - cw) / 2, y = 420 - out * 900, rot = -4 - out * 10;
      const xk = s.xAt != null ? easeOut(clamp((lt - s.xAt) / 0.3)) : 0, L = 1400;
      h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;transform:rotate(${rot}deg) scale(${q.s});opacity:${q.o * (1 - out)};border-radius:36px;background:linear-gradient(160deg,#ffffff,#e9eefc);box-shadow:0 40px 100px rgba(0,0,0,.55);z-index:20;overflow:hidden">
        <div style="position:absolute;left:56px;top:54px;font:800 34px Inter;color:#6b7280;letter-spacing:.08em">AI VIDEO APP</div>
        <div style="position:absolute;left:56px;top:110px;font:900 88px Inter;color:#111;letter-spacing:-.03em;line-height:1.02">Monthly<br>subscription</div>
        <div style="position:absolute;left:56px;bottom:60px;right:56px;height:96px;border-radius:24px;background:#2a5bff;color:#fff;font:900 44px Inter;display:grid;place-items:center">Subscribe</div>
        <svg style="position:absolute;left:0;top:0" width="${cw}" height="${ch}"><path d="M 90 90 L ${cw - 90} ${ch - 90} M ${cw - 90} 90 L 90 ${ch - 90}" fill="none" stroke="#ef4444" stroke-width="34" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - xk)}"/></svg></div>`;
    }
    const tile = (at, x, label, sub, icon) => {
      if (lt < at) return "";
      const q = pop(lt, at, 0.4, 0.5), fl = Math.sin((lt - at) * 2 + x) * 10;
      return `<div style="position:absolute;left:${x}px;top:${470 + fl}px;width:440px;transform:translateX(-50%) scale(${q.s}) rotate(${x < W / 2 ? -4 : 4}deg);opacity:${q.o};z-index:30;text-align:center">
        <div style="width:290px;height:290px;margin:0 auto;border-radius:72px;background:#fff;display:grid;place-items:center;box-shadow:0 30px 80px rgba(0,0,0,.5),0 0 0 8px rgba(255,255,255,.25)">${icon}</div>
        <div style="margin-top:32px;font:900 62px Inter;color:#fff;letter-spacing:-.02em;white-space:nowrap;text-shadow:0 6px 24px rgba(0,0,0,.5)">${esc(label)}</div>
        <div style="margin-top:6px;font:800 38px Inter;color:#bcd2ff">${esc(sub)}</div></div>`;
    };
    const claude = `<div style="width:180px;height:180px">${String(TL.claudeSvg ?? "").replace(/<svg /, '<svg width="180" height="180" ')}</div>`;
    const studio = `<div style="width:160px;height:160px;border-radius:30px;background:#101318;transform:rotate(15deg);display:grid;place-items:center"><div style="width:58px;height:58px;background:#fff;border-radius:8px"></div></div>`;
    const aAt = s.aAt ?? swap + 0.2, bAt = s.bAt ?? swap + 0.6;
    h += tile(aAt, 280, "Claude", "Pro plan", claude);
    if (lt >= bAt) { const q = pop(lt, bAt, 0.3, 0.4); h += `<div style="position:absolute;left:${W / 2}px;top:610px;transform:translate(-50%,-50%) scale(${q.s});opacity:${q.o};font:900 130px Inter;color:#ffd21f;z-index:31;text-shadow:0 8px 30px rgba(0,0,0,.5)">+</div>`; }
    h += tile(bAt, 800, "Roblox Studio", "free", studio);
    if (s.kitAt != null && lt >= s.kitAt) {
      const q = pop(lt, s.kitAt, 0.5, 0.45), glow = 0.6 + 0.4 * Math.sin(lt * 6);
      h += `<div style="position:absolute;left:50%;top:1050px;transform:translateX(-50%) scale(${q.s});opacity:${q.o};padding:22px 54px;border-radius:999px;background:#bef264;color:#11150d;font:900 58px Inter;letter-spacing:.04em;white-space:nowrap;box-shadow:0 0 ${50 * glow}px rgba(190,242,100,.85),0 18px 50px rgba(0,0,0,.5);z-index:32">+ OUR FREE KIT</div>`;
    }
    const mood = s.xAt != null && lt >= s.xAt && lt < swap ? "wow" : "smug", up = easeOut(clamp((lt - 0.15) / 0.35));
    h += host(W - 210, H + 70 + (1 - up) * 500, 0.72, t, mood);
    return { bg: "dark", html: h };
  },
  // video 20: "Claude builds it live in Roblox Studio": one big Studio card on the blueprint, Claude's real blockout
  // wiping to the lit town on "the town", then its real cast shots on "the characters"; two real shots float behind
  build20(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = bg15(s.bg15 ?? "blueprint", lt);
    const cw = 1000, ch = Math.round(cw * 790 / 1605), x = (W - cw) / 2, y = s.y ?? 470;
    (s.behind ?? []).forEach((src, k) => {
      const q = pop(lt, 0.05 + k * 0.08, 0.6, 0.5), bw = 520, bh = Math.round(bw * 790 / 1605), dx = (k ? 1 : -1) * (250 + 20 * Math.sin(lt * 0.8 + k)), dy = k ? ch + 70 : -bh - 60;
      h += `<div style="position:absolute;left:${W / 2 + dx - bw / 2}px;top:${y + dy}px;width:${bw}px;height:${bh}px;border-radius:18px;overflow:hidden;opacity:${0.8 * q.o};transform:perspective(1400px) rotateY(${k ? -18 : 18}deg) rotateZ(${k ? 4 : -4}deg) scale(${q.s});box-shadow:0 0 0 4px rgba(255,255,255,.7),0 24px 60px rgba(0,0,0,.5);z-index:10"><img src="${file(src)}" style="width:100%;height:100%;object-fit:cover"></div>`;
    });
    const castOn = s.castAt != null && lt >= s.castAt, wipe = s.wipeAt != null ? easeInOut(clamp((lt - s.wipeAt) / 0.7)) : 0;
    let inner;
    if (!castOn) {
      inner = `<img src="${file(s.before)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
        <div style="position:absolute;left:0;top:0;bottom:0;width:${wipe * 100}%;overflow:hidden"><img src="${file(s.after)}" style="position:absolute;left:0;top:0;width:${cw}px;height:${ch}px;object-fit:cover"></div>
        ${wipe > 0 && wipe < 1 ? `<div style="position:absolute;left:${wipe * cw - 4}px;top:-6px;bottom:-6px;width:8px;background:#ffd21f;box-shadow:0 0 30px 10px rgba(255,210,31,.7)"></div>` : ""}`;
    } else {
      const list = s.cast ?? [], every = s.every ?? 0.5, k = (lt - s.castAt) / every, i = Math.min(list.length - 1, Math.floor(k));
      inner = `<img src="${file(list[i])}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(${1 + 0.06 * (k % 1)})">`;
    }
    const q = pop(lt, 0, 0.7, 0.45), ry = Math.sin(lt * 0.7) * 6, flip = castOn ? 1 - easeOut(clamp((lt - s.castAt) / 0.3)) : 0;
    const tags = s.tagText ?? ["BLOCKOUT", "LIT TOWN", "THE CAST"], tag = !castOn && wipe > 0.5 ? tags[1] : castOn ? tags[2] : tags[0];
    h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;border-radius:24px;overflow:hidden;transform:perspective(1600px) rotateY(${ry + flip * 70}deg) rotateX(6deg) scale(${q.s * lerp(1, 1.05, clamp(lt / 3))});opacity:${q.o};box-shadow:0 0 0 7px #fff,0 40px 100px rgba(0,0,0,.6);z-index:20">${inner}
      <div style="position:absolute;left:18px;top:16px;padding:6px 14px;border-radius:10px;background:rgba(0,0,0,.62);color:#fff;font:800 24px Inter;letter-spacing:.06em">ROBLOX STUDIO · ${tag}</div></div>`;
    for (const c of s.chips ?? []) if (lt >= c.at && lt < (c.until ?? 1e9)) h += chip19(c.text, c.x ?? W / 2, c.y ?? 330, pop(lt, c.at, 0.4, 0.38), { rot: c.rot ?? -3, size: c.size ?? 60, bg: c.bg ?? YEL19 });
    const up = easeOut(clamp((lt - 0.1) / 0.35));
    h += host(190, H + 70 + (1 - up) * 500, 0.66, t, s.mood ?? "wow");
    return { bg: "dark", html: h };
  },
});

Object.assign(SCENES, {
  // video 22: Claude's real first try of a shot (its saved v1 frame) over the fixed final frame of the same shot, a red X
  // on the first and a green check on the fix; pairs: [{ at, before, after, afterAt, xAt, checkAt, beforeLabel, afterLabel }]
  fix22(s, lt) {
    const { W, H } = SZ(), t = s.start + lt; let h = bg15(s.bg15 ?? "blueprint", lt);
    const cur = [...s.pairs].reverse().find((p) => lt >= (p.at ?? 0)) ?? s.pairs[0];
    const cw = 900, ch = Math.round(cw * 771 / 1285), x = (W - cw) / 2, y0 = s.y ?? 150;
    const card = (src, y, at, label, good, judgeAt, rot) => {
      if (lt < at) return "";
      const q = pop(lt, at, 0.5, 0.45), j = judgeAt != null && lt >= judgeAt, col = j ? (good ? "#22c55e" : "#ef4444") : "#fff";
      let c = `<div style="position:absolute;left:${x}px;top:${y}px;width:${cw}px;height:${ch}px;border-radius:24px;overflow:hidden;transform:perspective(1600px) rotateX(4deg) rotate(${rot}deg) scale(${q.s});opacity:${q.o};box-shadow:0 0 0 6px ${col},0 34px 90px rgba(0,0,0,.6);z-index:20">
        <img src="${file(src)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(${1 + 0.05 * clamp((lt - at) / 2.5)})">${!good && j ? `<div class="layer" style="background:rgba(0,0,0,.28)"></div>` : ""}</div>`;
      c += chip19(label, x + 180, y + 14, pop(lt, at + 0.1, 0.4, 0.38), { rot: -4, size: 38, bg: good ? LIME : "#e5e7eb" });
      if (j) c += `<div style="position:absolute;left:${x + cw - 130}px;top:${y + ch - 130}px;transform:scale(${pop(lt, judgeAt, 0.3, 0.35).s});z-index:40">${good ? checkSvg("#22c55e", 100) : xSvg(100)}</div>`;
      return c;
    };
    h += card(cur.before, y0, cur.at ?? 0, cur.beforeLabel ?? "FIRST TRY", false, cur.xAt, -1.5);
    if (cur.after) h += card(cur.after, y0 + ch + 50, cur.afterAt ?? (cur.at ?? 0) + 0.3, cur.afterLabel ?? "FIXED", true, cur.checkAt ?? cur.afterAt, 1.5);
    for (const c of s.chips ?? []) if (lt >= c.at && lt < (c.until ?? 1e9)) h += chip19(c.text, c.x ?? W / 2, c.y ?? 120, pop(lt, c.at, 0.4, 0.38), { rot: c.rot ?? -3, size: c.size ?? 50, bg: c.bg ?? YEL19 });
    const up = easeOut(clamp((lt - 0.1) / 0.35));
    h += host(s.hx ?? W - 190, H + 70 + (1 - up) * 500, s.hk ?? 0.62, t, s.mood ?? "wow");
    return { bg: "dark", html: h };
  },
});

/* VIDEO 23: the "Zyvo checklist" format (owner's brief 2026-11-23). One continuous stage: premium dark-blue depth, two
   tilted previews on top, the moment's content in the middle, Milo at a glass desk at the bottom. TikTok safe area:
   nothing important left of x 162, right of x 918, above y 192, or below ~1600. Layout values morph from the scene
   before (0.5 s), so the whole video reads as one designed piece, not cuts between clips. */
const S23 = { x0: 162, x1: 918, y0: 192, cx: 540 };
const ICON23 = {
  idea: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>`,
  gen: `<svg width="64" height="64" viewBox="0 0 24 24" fill="currentColor"><path d="M10 2l1.8 5.2L17 9l-5.2 1.8L10 16l-1.8-5.2L3 9l5.2-1.8zM18 13l.9 2.6 2.6.9-2.6.9L18 20l-.9-2.6-2.6-.9 2.6-.9z"/></svg>`,
  video: `<svg width="64" height="64" viewBox="0 0 24 24" fill="currentColor"><rect x="2.5" y="5" width="19" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M10 9l5 3-5 3z"/></svg>`,
};
function bg23(t) {
  const { W, H } = SZ(), dx = Math.sin(t * 0.33) * 26, dy = Math.cos(t * 0.27) * 18;
  let h = `<div class="layer" style="background:radial-gradient(ellipse 90% 58% at ${50 + dx / 18}% 30%, #2152c9 0%, #133282 36%, #0a1b4c 68%, #040b24 100%)"></div>`;
  h += `<div class="layer" style="background:conic-gradient(from 166deg at 50% -6%, transparent 0deg, rgba(150,190,255,.13) 11deg, transparent 28deg)"></div>`;
  for (const [x, y, r, c, p] of [[0.1, 0.2, 420, "rgba(80,120,255,.26)", 1], [0.92, 0.46, 460, "rgba(150,90,255,.2)", 0.6], [0.16, 0.74, 500, "rgba(40,160,255,.16)", 0.8], [0.84, 0.1, 340, "rgba(90,200,255,.14)", 1.3]])
    h += `<div style="position:absolute;left:${x * W - r / 2 + dx * p * 2}px;top:${y * H - r / 2 + dy * p * 2}px;width:${r}px;height:${r}px;border-radius:50%;background:radial-gradient(circle,${c},transparent 70%)"></div>`;
  const o = (t * 40) % 110;   // a faint perspective floor under the desk
  h += `<div class="layer" style="overflow:hidden;perspective:800px;perspective-origin:50% 0%"><div style="position:absolute;left:-50%;width:200%;top:${H * 0.79}px;height:${H}px;transform:rotateX(70deg);transform-origin:50% 0;background-image:linear-gradient(rgba(130,170,255,.16) 2px,transparent 2px),linear-gradient(90deg,rgba(130,170,255,.16) 2px,transparent 2px);background-size:110px 110px;background-position:0 ${o}px;-webkit-mask-image:linear-gradient(180deg,#000,transparent 60%)"></div></div>`;
  for (let i = 0; i < 24; i++) { const x = (i * 137.5) % W, y = H - ((t * (14 + (i % 5) * 6) + i * 211) % (H * 1.05)), r = 3 + (i % 4) * 2; h += `<div style="position:absolute;left:${x + Math.sin(t + i) * 10}px;top:${y}px;width:${r}px;height:${r}px;border-radius:50%;background:rgba(190,210,255,${0.18 + (i % 3) * 0.1})"></div>`; }
  h += `<div class="layer" style="background:radial-gradient(ellipse 80% 75% at 50% 45%,transparent 50%,rgba(2,6,24,.7) 100%)"></div>`;
  return h;
}
const glass23 = (x, y, w, h, extra = "", r = 28) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;background:linear-gradient(160deg,rgba(255,255,255,.16),rgba(255,255,255,.05) 45%,rgba(120,150,255,.08));border:1.5px solid rgba(255,255,255,.22);box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.3);backdrop-filter:blur(8px);${extra}"></div>`;
// the clip of a list [{ clip, from, at, speed }] showing at lt, and how long since it came in
function pick23(list, lt) { const c = [...list].reverse().find((x) => lt >= (x.at ?? 0)) ?? list[0]; return { c, d: lt - (c.at ?? 0) }; }
// one preview: a 9:16 render, cropped from the top so its burned-in captions stay out, tilted, with a gloss and a glow
function pv23(list, lt, x, y, w, ry, o, z = 20, tilt = 0) {
  if (o <= 0.01 || !list?.length) return "";
  const { c, d } = pick23(list, lt), h = w * 16 / 9, kick = 1 + 0.05 * Math.exp(-d * 9) * (c.at > 0 ? 1 : 0);
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;opacity:${o};z-index:${z};transform:perspective(1500px) rotate(${tilt}deg) rotateY(${ry}deg) scale(${kick});border-radius:${w * 0.08}px;overflow:hidden;background:#000;box-shadow:0 0 0 4px rgba(255,255,255,.88),0 30px 80px rgba(0,0,0,.6),0 0 80px rgba(90,140,255,.35)">
    <img src="${frameSrc(c.clip, d * (c.speed ?? 1), c.from ?? 0)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% ${c.origin ?? 0}%;transform:scale(${c.crop ?? 1.34})">
    <div class="layer" style="background:linear-gradient(125deg,rgba(255,255,255,.2) 0%,rgba(255,255,255,0) 32%)"></div></div>`;
}
// the lead-in from the scene before: 0 -> 1 over `d` s (a value set in the scene morphs from the previous scene's)
function morph23(s, lt, key, def, d = 0.5) {
  const i = TL.scenes.indexOf(s), prev = TL.scenes[i - 1]?.[key] ?? s[key] ?? def, cur = s[key] ?? def, e = easeInOut(lt / d);
  if (typeof cur === "number") return lerp(typeof prev === "number" ? prev : cur, cur, e);
  return Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, typeof v === "number" && typeof prev?.[k] === "number" ? lerp(prev[k], v, e) : v]));
}
function check23(x, y, n, on, lt, at) {   // a checkbox whose tick draws itself, with a burst ring when it completes
  const p = on ? clamp((lt - at) / 0.28) : 0, ring = on ? clamp((lt - at) / 0.5) : 0, L = 26;
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${n}px;height:${n}px;border-radius:${n * 0.26}px;background:${p > 0 ? `rgba(190,242,100,${0.25 + 0.75 * p})` : "rgba(255,255,255,.08)"};border:3px solid ${p > 0 ? LIME : "rgba(255,255,255,.5)"};box-shadow:${p > 0 ? `0 0 ${30 * p}px rgba(190,242,100,.55)` : "none"};transform:scale(${on ? lerp(1.25, 1, back(p)) : 1})">
    <svg width="${n}" height="${n}" viewBox="0 0 24 24" style="position:absolute;left:-3px;top:-3px"><path d="M5.5 12.5l4.3 4.3L18.5 8" fill="none" stroke="#0b1530" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - p)}"/></svg>
    ${ring > 0 && ring < 1 ? `<div style="position:absolute;left:${-n * 0.5 * ring}px;top:${-n * 0.5 * ring}px;width:${n * (1 + ring)}px;height:${n * (1 + ring)}px;border-radius:${n * 0.4}px;border:3px solid rgba(190,242,100,${1 - ring})"></div>` : ""}</div>`;
}
function phone23(P, lt, x, y, w, o) {   // the real page in a phone, its screen from the page recording (390 x 844 css px)
  if (o <= 0.01) return "";
  const k = w / 390, h = 844 * k, b = 14, { c, d } = pick23(P.cuts, lt);
  let hl = "";
  for (const r of P.hl ?? []) if (lt >= r.at && lt < (r.until ?? 1e9)) { const q = pop(lt, r.at, 1.2, 0.35); hl += `<div style="position:absolute;left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px;border-radius:${12 * k}px;box-shadow:0 0 0 ${4}px ${YEL19},0 0 34px rgba(255,210,31,.55);opacity:${q.o};transform:scale(${q.s})"></div>`; }
  return `<div style="position:absolute;left:${x - b}px;top:${y - b}px;width:${w + 2 * b}px;height:${h + 2 * b}px;border-radius:${56 * k}px;background:linear-gradient(150deg,#3a4256,#141823);box-shadow:0 0 0 2px rgba(255,255,255,.25),0 40px 100px rgba(0,0,0,.65),0 0 90px rgba(90,140,255,.3);opacity:${o};z-index:30">
    <div style="position:absolute;left:${b}px;top:${b}px;width:${w}px;height:${h}px;border-radius:${44 * k}px;overflow:hidden;background:#000"><img src="${frameSrc(c.clip, d * (c.speed ?? 1), c.from ?? 0)}" style="width:100%;height:100%;object-fit:cover">${hl}</div></div>`;
}
// MAESTRO short: a desktop screen recording (sw x sh source px) in a card, with a camera that pans/zooms over it.
// s.screenBox { x (centre), y, w, h, o } morphs from the scene before; s.screen { cuts, cam: [{ at, x, y, w, d }] (the
// source rect's left/top/width; its height follows the card's shape), hl / clicks / blur in source px, tags }
function cam23(list, lt) {
  const i = list.reduce((k, c, j) => (lt >= (c.at ?? 0) ? j : k), 0), cur = list[i], prev = list[i - 1] ?? cur;
  const e = easeInOut(clamp((lt - (cur.at ?? 0)) / (cur.d ?? 0.5)));
  return { x: lerp(prev.x, cur.x, e), y: lerp(prev.y, cur.y, e), w: lerp(prev.w, cur.w, e) };
}
function screen23(s, lt) {
  const S = s.screen, b = morph23(s, lt, "screenBox", { x: 540, y: 214, w: 760, h: 800, o: 1 });
  if (b.o <= 0.01) return "";
  const cam = cam23(S.cam, lt), k = b.w / cam.w, { c, d } = pick23(S.cuts, lt), sw = S.sw ?? 1920, sh = S.sh ?? 1080;
  const X = (x) => (x - cam.x) * k, Y = (y) => (y - cam.y) * k;
  let o = "";
  for (const r of S.blur ?? []) if (lt >= (r.at ?? 0) && lt < (r.until ?? 1e9)) o += `<div style="position:absolute;left:${X(r.x)}px;top:${Y(r.y)}px;width:${r.w * k}px;height:${r.h * k}px;border-radius:${8 * k}px;backdrop-filter:blur(${10 * k}px);background:rgba(20,24,32,.55)"></div>`;
  for (const r of S.hl ?? []) if (lt >= r.at && lt < (r.until ?? 1e9)) { const q = pop(lt, r.at, 1.15, 0.35); o += `<div style="position:absolute;left:${X(r.x) - 6}px;top:${Y(r.y) - 6}px;width:${r.w * k + 12}px;height:${r.h * k + 12}px;border-radius:${(r.r ?? 12) * k + 6}px;box-shadow:0 0 0 4px ${r.color ?? YEL19},0 0 30px rgba(255,210,31,.5);opacity:${q.o};transform:scale(${q.s})"></div>`; }
  for (const p of S.clicks ?? []) if (lt >= p.at && lt < p.at + 0.6) { const f = (lt - p.at) / 0.6; o += `<div style="position:absolute;left:${X(p.x) - 40 * f - 8}px;top:${Y(p.y) - 40 * f - 8}px;width:${80 * f + 16}px;height:${80 * f + 16}px;border-radius:50%;border:5px solid rgba(255,210,31,${1 - f});background:rgba(255,210,31,${0.35 * (1 - f)})"></div>`; }
  for (const a of S.arrows ?? []) if (lt >= a.at && lt < (a.until ?? 1e9)) { const q = back(clamp((lt - a.at) / 0.35)), bob = Math.sin((lt - a.at) * 7) * 8; o += `<div style="position:absolute;left:${X(a.x) - 36}px;top:${Y(a.y) - 92 + bob}px;transform:scale(${q});transform-origin:50% 100%;filter:drop-shadow(0 6px 14px rgba(0,0,0,.6))"><svg width="72" height="84" viewBox="0 0 72 84"><path d="M24 4h24v40h20L36 80 4 44h20z" fill="${YEL19}" stroke="#0b1530" stroke-width="4" stroke-linejoin="round"/></svg></div>`; }
  let h = `<div style="position:absolute;left:${b.x - b.w / 2}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;opacity:${b.o};z-index:30;border-radius:26px;overflow:hidden;background:#05070f;box-shadow:0 0 0 4px rgba(255,255,255,.9),0 40px 100px rgba(0,0,0,.65),0 0 90px rgba(90,140,255,.3)">
    <img src="${frameSrc(c.clip, d * (c.speed ?? 1), c.from ?? 0)}" style="position:absolute;left:${-cam.x * k}px;top:${-cam.y * k}px;width:${sw * k}px;height:${sh * k}px">${o}</div>`;
  for (const g of S.tags ?? []) if (lt >= g.at && lt < (g.until ?? 1e9)) h += chip19(g.text, g.x ?? b.x, g.y ?? b.y - 4, pop(lt, g.at, 0.4, 0.38), { rot: g.rot ?? -3, size: g.size ?? 28, bg: g.bg ?? YEL19 });
  return h;
}

Object.assign(SCENES, {
  z23(s, lt) {
    const { W, H } = SZ(), t = s.start + lt;
    const backdrop = s.studs ? bg15("studs", t, s.palette) + depthBlocks(t) : "";
    let h = s.studs ? "" : bg23(t), capOff = false;
    // 1. the previews (morph size / height / opacity from the scene before)
    const pv = morph23(s, lt, "pv", { w: 330, y: 206, gap: 26, o: 1 }), fl = Math.sin(t * 1.3) * 6;
    h += pv23(s.pvA, lt, S23.cx - pv.gap / 2 - pv.w, pv.y + fl, pv.w, 9, pv.o, 20, -(s.tilt ?? 0)) + pv23(s.pvB, lt, S23.cx + pv.gap / 2, pv.y - fl, pv.w, -9, pv.o, 20, s.tilt ?? 0);
    if (s.feature) {
      const f = s.feature, { c, d } = pick23(f.cuts, lt), w = f.w ?? 760, ht = f.h ?? 540;
      const enter = back(clamp((lt + 0.12) / 0.45));
      const zoom = lerp(1, c.zoom ?? 1.08, easeInOut(clamp(d / 4)));
      h += `<div style="position:absolute;left:${(W - w) / 2}px;top:${f.y}px;width:${w}px;height:${ht}px;transform:translateY(${(1 - enter) * 65}px) scale(${lerp(0.93, 1, enter)});z-index:25;overflow:hidden;border-radius:29px;background:#050714;box-shadow:0 0 0 4px #fff,0 28px 70px #0009">
        <img src="${frameSrc(c.clip, d * (c.speed ?? 1), c.from ?? 0)}" style="width:100%;height:100%;object-fit:cover;object-position:50% ${c.focus ?? 22}%;transform:scale(${zoom})"></div>`;
    }
    if (s.poster) {
      const p = s.poster, w = p.w ?? 764, height = w / (p.aspect ?? (16 / 9));
      const entered = back(clamp((lt + 0.12) / 0.55));
      const tilt = lerp(-4, -1.2, entered) + 0.38 * Math.sin(t * 1.15);
      h += `<div style="position:absolute;left:${(W - w) / 2}px;top:${p.y}px;width:${w}px;height:${height}px;transform:translateY(${(1 - entered) * 48}px) rotate(${tilt}deg) scale(${lerp(0.91, 1, entered)});z-index:25;border-radius:24px;overflow:hidden;box-shadow:0 0 0 4px #edcaff,0 0 62px #a23dff9c,0 35px 75px #080316db">
        <img src="${file(p.img)}" style="width:100%;height:100%;display:block;object-fit:contain;background:#100a22"></div>`;
    }
    // 2. the hero video (the result / CTA): one big card, centred
    if (s.hero) { const hv = morph23(s, lt, "heroBox", { w: 420, y: 380, o: 1 }), hh = hv.w * 16 / 9;
      if (hv.o > 0.01) h += `<div style="position:absolute;left:${S23.cx - hv.w / 2}px;top:${hv.y}px;width:${hv.w}px;height:${hh}px;opacity:${hv.o};z-index:25;transform:scale(${lerp(0.85, 1, back(clamp((lt - (s.hero.at ?? 0)) / 0.5)))});border-radius:34px;overflow:hidden;box-shadow:0 0 0 5px ${LIME},0 40px 100px rgba(0,0,0,.6),0 0 110px rgba(190,242,100,.28)">${lt >= (s.hero.at ?? 0) ? `<img src="${frameSrc(s.hero.clip, (lt - (s.hero.at ?? 0)) * (s.hero.speed ?? 1), s.hero.from ?? 0)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 0;transform:scale(1.34)">` : ""}</div>`; }
    // 3. the phone with the real page, and the step rail beside it
    if (s.phone) { const ph = morph23(s, lt, "phoneBox", { w: 380, y: 214, o: 1, x: 600 }); h += phone23(s.phone, lt, ph.x - ph.w / 2, ph.y, ph.w, ph.o * clamp(lt / 0.3));
      for (const g of s.phone.tags ?? []) if (lt >= g.at && lt < (g.until ?? 1e9)) h += chip19(g.text, g.x ?? ph.x, g.y ?? ph.y + 40, pop(lt, g.at, 0.4, 0.38), { rot: g.rot ?? -3, size: g.size ?? 30, bg: g.bg ?? YEL19 }); }
    if (s.screen) h += screen23(s, lt);
    if (s.rail) { const R = s.rail, x = R.x ?? 196, y0 = R.y ?? 300, gap = R.gap ?? 168;
      R.steps.forEach((st, i) => { const on = lt >= st.at, next = R.steps[i + 1], done = next && lt >= next.at, y = y0 + i * gap, q = pop(lt, st.at, 0.6, 0.4);
        if (next) { const f = clamp((lt - st.at) / Math.max(0.2, next.at - st.at)); h += `<div style="position:absolute;left:${x + 27}px;top:${y + 98}px;width:6px;height:${gap - 104}px;border-radius:3px;background:rgba(255,255,255,.15)"><div style="width:100%;height:${100 * (on ? f : 0)}%;border-radius:3px;background:linear-gradient(180deg,${LIME},#5fd4ff)"></div></div>`; }
        h += `<div style="position:absolute;left:${x}px;top:${y}px;width:60px;height:60px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 28px Inter;color:${on ? "#0b1530" : "rgba(255,255,255,.6)"};background:${on ? LIME : "rgba(255,255,255,.08)"};border:3px solid ${on ? LIME : "rgba(255,255,255,.35)"};box-shadow:${on && !done ? "0 0 0 8px rgba(190,242,100,.18),0 0 40px rgba(190,242,100,.6)" : "none"};transform:scale(${on ? q.s : 1});z-index:32">${done ? tick(30, "#0b1530") : i + 1}</div>`;
        h += `<div style="position:absolute;left:${x - 30}px;top:${y + 66}px;width:120px;text-align:center;font:900 23px Inter;letter-spacing:.06em;color:${on ? "#fff" : "rgba(255,255,255,.45)"};z-index:32">${esc(st.label)}</div>`; }); }
    // 4. the middle: titles, the idea flow, the checklist, chips, the prompt card, the site line, the logo
    for (const m of s.mid ?? []) {
      if (lt < (m.at ?? 0) || lt >= (m.until ?? 1e9)) continue;
      const a = m.at ?? 0;
      if (m.kind === "title") h += kTitle(m.lines, lt, a, { y: m.y ?? 850, size: m.size ?? 78, em: m.em ?? [] });
      if (m.kind === "chip") h += chip19(m.text, m.x ?? S23.cx, m.y ?? 900, pop(lt, a, 0.4, 0.38), { rot: m.rot ?? -2, size: m.size ?? 40, bg: m.bg ?? YEL19, fg: m.fg ?? "#111" });
      if (m.kind === "flow") {   // IDEA -> GENERATE -> VIDEO: nodes light on their words, the line between them fills
        const y = m.y ?? 880, n = m.steps.length, span = 600, x0 = S23.cx - span / 2;
        h += glass23(S23.cx - 370, y - 30, 740, 230, `opacity:${clamp((lt - a) / 0.25)}`);
        m.steps.forEach((st, i) => { const x = x0 + (span * i) / (n - 1), on = lt >= st.at, q = pop(lt, st.at, 0.5, 0.45);
          if (i < n - 1) { const nx = m.steps[i + 1], f = on ? clamp((lt - st.at) / Math.max(0.25, nx.at - st.at)) : 0; h += `<div style="position:absolute;left:${x + 62}px;top:${y + 58}px;width:${span / (n - 1) - 124}px;height:8px;border-radius:4px;background:rgba(255,255,255,.14)"><div style="width:${f * 100}%;height:100%;border-radius:4px;background:linear-gradient(90deg,${LIME},#5fd4ff);box-shadow:0 0 18px rgba(95,212,255,.8)"></div></div>`; }
          h += `<div style="position:absolute;left:${x - 62}px;top:${y}px;width:124px;height:124px;border-radius:34px;display:flex;align-items:center;justify-content:center;font-size:58px;background:${on ? "linear-gradient(160deg,#c7f57a,#7fdc4b)" : "rgba(255,255,255,.07)"};border:3px solid ${on ? "#e8ffc2" : "rgba(255,255,255,.25)"};box-shadow:${on ? "0 0 50px rgba(190,242,100,.55),0 18px 40px rgba(0,0,0,.4)" : "none"};transform:scale(${on ? q.s : 0.92});color:${on ? "#0b1530" : "rgba(255,255,255,.55)"}">${ICON23[st.icon] ?? esc(st.icon)}</div>
            <div style="position:absolute;left:${x - 110}px;top:${y + 140}px;width:220px;text-align:center;font:900 30px Inter;letter-spacing:.04em;color:${on ? "#fff" : "rgba(255,255,255,.45)"}">${esc(st.label)}</div>`; });
      }
      if (m.kind === "check") {   // the rolling checklist: at most `max` rows, the newest enters at the bottom, a bar fills
        const y = m.y ?? 700, rh = m.rh ?? 104, max = m.max ?? 3, shown = m.items.filter((it) => lt >= it.at), n = shown.length, w = 700, x = S23.cx - w / 2;
        const slide = n > max ? easeInOut(clamp((lt - shown[n - 1].at) / 0.35)) : 1;
        h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${rh * max}px;overflow:hidden;z-index:30">`;
        shown.forEach((it, i) => { const slot = i - Math.max(0, n - max) + (n > max ? 1 - slide : 0), q = clamp((lt - it.at) / 0.3), yy = slot * rh, fade = clamp(slot + 0.6);
          h += `<div style="position:absolute;left:0;top:${yy + (1 - easeOut(q)) * 60}px;width:${w}px;height:${rh - 16}px;opacity:${q * fade}">${glass23(0, 0, w, rh - 16, it.x ? "border-color:rgba(239,68,68,.6)" : "", 24)}${it.x ? `<div style="position:absolute;left:26px;top:${(rh - 16 - 56) / 2}px;transform:scale(${lt >= it.at + 0.12 ? back(clamp((lt - it.at - 0.12) / 0.3)) : 0}) rotate(${(1 - clamp((lt - it.at - 0.12) / 0.3)) * -90}deg)">${xSvg(56)}</div>` : check23(26, (rh - 16 - 52) / 2, 52, lt >= it.at + 0.12, lt, it.at + 0.12)}<div style="position:absolute;left:104px;top:0;height:${rh - 16}px;display:flex;align-items:center;font:900 ${it.size ?? 44}px Inter;letter-spacing:-.01em;color:${it.x ? "rgba(255,255,255,.88)" : "#fff"}">${esc(it.label)}${it.x ? `<div style="position:absolute;left:-6px;top:50%;height:6px;border-radius:3px;background:#ef4444;width:${100 * easeOut(clamp((lt - it.at - 0.2) / 0.3))}%;box-shadow:0 0 14px rgba(239,68,68,.7)"></div>` : ""}</div></div>`; });
        h += `</div>`;
        if (m.bar !== false) { const f = m.items.filter((it) => lt >= it.at + 0.12).length / m.items.length, fs = easeOut(clamp((lt - (shown.at(-1)?.at ?? 0) - 0.12) / 0.4)), prev = Math.max(0, f - 1 / m.items.length), v = lerp(prev, f, fs), by = y + rh * max + 6;
          h += `<div style="position:absolute;left:${x}px;top:${by}px;width:${w}px;height:16px;border-radius:8px;background:rgba(255,255,255,.12);overflow:hidden;z-index:30"><div style="width:${v * 100}%;height:100%;border-radius:8px;background:linear-gradient(90deg,${LIME},#5fd4ff);box-shadow:0 0 20px rgba(95,212,255,.7)"></div></div><div style="position:absolute;left:${x}px;top:${by + 26}px;width:${w}px;display:flex;justify-content:space-between;font:800 24px Inter;color:rgba(255,255,255,.75);z-index:30"><span>${esc(m.barLabel ?? "ONE WORKFLOW")}</span><span style="color:${v > 0.99 ? LIME : "#fff"}">${Math.round(v * 100)}%</span></div>`; }
      }
      if (m.kind === "prompt") {   // the typed idea on a glass card (the real line from the page)
        const q = pop(lt, a, 0.7, 0.45), y = m.y ?? 210;
        h += `<div style="position:absolute;left:${S23.cx - 370}px;top:${y}px;width:740px;opacity:${q.o};transform:scale(${q.s});z-index:40">${glass23(0, 0, 740, m.h ?? 150, "background:rgba(10,20,60,.82)", 26)}<div style="position:absolute;left:26px;top:18px;font:900 20px Inter;letter-spacing:.12em;color:${LIME}">${esc(m.label ?? "YOUR IDEA")}</div><div style="position:absolute;left:26px;right:26px;top:50px;font:800 31px Inter;line-height:1.25;color:#fff">${esc(m.text.slice(0, Math.round(m.text.length * clamp((lt - a) / (m.typeDur ?? 0.01)))))}</div></div>`;
      }
      if (m.kind === "mark") { const q = back(clamp((lt - a) / 0.3)); h += `<div style="position:absolute;left:${m.x - (m.size ?? 80) / 2}px;top:${m.y - (m.size ?? 80) / 2}px;z-index:44;transform:scale(${q}) rotate(${(1 - clamp((lt - a) / 0.3)) * -60}deg);filter:drop-shadow(0 10px 24px rgba(0,0,0,.5))">${m.ok ? checkSvg("#22c55e", m.size ?? 80) : xSvg(m.size ?? 80)}</div>`; }   // ONE PROMPT short: a stamp on a card
      if (m.kind === "dimcard") h += `<div style="position:absolute;left:${S23.cx - 370}px;top:${m.y}px;width:740px;height:${m.h ?? 150}px;z-index:42;border-radius:26px;background:rgba(2,6,24,${0.55 * clamp((lt - a) / 0.3)})"></div>`;   // greys out the card under it
      if (m.kind === "site") { const q = pop(lt, a, 0.5, 0.45); h += `<div style="position:absolute;left:0;right:0;top:${m.y ?? 1120}px;text-align:center;z-index:45;opacity:${q.o};transform:scale(${q.s})"><span style="display:inline-block;padding:14px 38px;border-radius:999px;background:#fff;color:#0b1530;font:900 50px Inter;letter-spacing:.02em;box-shadow:0 18px 50px rgba(0,0,0,.45),0 0 60px rgba(255,255,255,.25)">${esc(m.text)}</span></div>`; }
      if (m.kind === "logo") { const q = pop(lt, a, 0.3, 0.6), sh = clamp((lt - a - 0.25) / 0.6), sz = m.size ?? 120; h += `<div style="position:absolute;left:${S23.cx - sz / 2}px;top:${m.y ?? 960}px;width:${sz}px;height:${sz}px;border-radius:${sz * 0.26}px;background:#fff;overflow:hidden;z-index:46;opacity:${q.o};transform:scale(${q.s}) rotate(${(1 - clamp((lt - a) / 0.5)) * -12}deg);box-shadow:0 0 ${60 * q.o}px rgba(190,170,255,.6),0 20px 50px rgba(0,0,0,.45)"><img src="${file(TL.logo)}" style="position:absolute;left:12%;top:12%;width:76%;height:76%;object-fit:contain"><div style="position:absolute;top:-20%;bottom:-20%;width:35%;left:${lerp(-60, 140, sh)}%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.85),transparent);transform:skewX(-18deg)"></div></div>`; }
      if (m.kind === "arrow") { const f = easeOut(clamp((lt - a) / 0.35)); h += `<div style="position:absolute;left:${S23.cx - 4}px;top:${m.y}px;width:8px;height:${(m.len ?? 60) * f}px;border-radius:4px;background:linear-gradient(180deg,${LIME},#5fd4ff);z-index:41"></div>${f > 0.9 ? `<div style="position:absolute;left:${S23.cx - 18}px;top:${m.y + (m.len ?? 60) - 6}px;width:0;height:0;border-left:18px solid transparent;border-right:18px solid transparent;border-top:22px solid #5fd4ff;z-index:41"></div>` : ""}`; }
      if (m.noCaps) capOff = true;
    }
    // MAESTRO short: a finished video full screen (its own captions stay), only small labels on it, no Milo
    if (s.full) { const F = s.full, a = F.at ?? 0;
      if (lt >= a) { const e = easeOut(clamp((lt - a) / 0.3));
        h += `<div style="position:absolute;inset:0;z-index:60;overflow:hidden;background:#000;opacity:${e}"><img src="${frameSrc(F.clip, (lt - a) * (F.speed ?? 1), F.from ?? 0)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(${lerp(1.08, 1, e)})"></div>`;
        for (const g of F.labels ?? []) if (lt >= g.at && lt < (g.until ?? 1e9)) h += label24(g.text, g.x ?? S23.cx, g.y, pop(lt, g.at, 0.4, 0.4), { size: g.size ?? 26, bg: g.bg ?? "rgba(255,255,255,.95)", fg: g.fg ?? "#0b1530", z: 70 });
        if (e >= 1) return { bg: "dark", backdrop, html: h, noCaps: !F.keepCaps };
      } }
    // 5. Milo at his glass desk (reacts: mood changes with a hop)
    if (s.presenter) {
      h += presenter(s, lt, t);
      return { bg: "dark", backdrop, html: h, noCaps: capOff || !!s.noCaps };
    }
    const rs =(s.reacts ?? []).filter((r) => lt >= r.at), r = rs.at(-1), mood = r?.mood ?? s.mood ?? "talk", hop = r ? Math.exp(-(lt - r.at) * 7) * Math.sin((lt - r.at) * 18) * 18 : 0;
    const mk = s.mk ?? 0.64, my = 1650 - Math.abs(hop);
    h += `<div style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;z-index:50;transform-origin:${S23.cx}px 1650px;transform:scale(${1 + Math.abs(hop) * 0.002})">${host(S23.cx, my, mk, t, mood)}</div>`;
    const dr = s.deskReveal != null && lt >= s.deskReveal ? lt - s.deskReveal : -1, dq = dr >= 0 ? back(clamp(dr / 0.5)) : 0, sh = dr >= 0 ? clamp((dr - 0.2) / 0.7) : 0;
    h += `<div style="position:absolute;left:${S23.cx - 270}px;top:1536px;width:540px;height:150px;z-index:55;border-radius:30px 30px 16px 16px;overflow:hidden;background:linear-gradient(180deg,#5a78d6 0%,#2a4aa8 30%,#16296e 100%);border:2px solid rgba(255,255,255,.4);box-shadow:0 -8px 50px rgba(90,140,255,${0.35 + 0.4 * dq}),inset 0 3px 0 rgba(255,255,255,.45)"><div style="position:absolute;left:0;right:0;top:0;height:46%;background:linear-gradient(180deg,rgba(255,255,255,.22),transparent)"></div><div style="position:absolute;left:0;right:0;top:22px;display:flex;align-items:center;justify-content:center;gap:16px;transform:scale(${1 + 0.18 * dq})"><img src="${file(TL.logo)}" style="width:54px;height:54px;object-fit:contain;filter:drop-shadow(0 0 ${10 + 20 * dq}px rgba(255,255,255,.7))"><span style="font:900 42px Inter;letter-spacing:.16em;color:#fff">ZYVO</span></div>${dr >= 0 ? `<div style="position:absolute;top:-20%;bottom:-20%;width:22%;left:${lerp(-30, 120, sh)}%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.75),transparent);transform:skewX(-18deg)"></div>` : ""}</div>`;
    return { bg: "dark", html: h, noCaps: capOff || !!s.noCaps };
  },
});

/* VIDEO 24: "I Tried Replicating a Viral Roblox Channel Using AI" (owner's brief 2026-11-23), 16:9 long form. One
   compositor scene type: a background (dark / lab / night), Milo (standing at his desk, or in a round host bubble during
   screen recordings; his size and place morph from the scene before), and a list of timed items (s.items, each
   { kind, at, until, ... }). Everything is a pure function of time like the rest of this file. */
const Z24 = { cx: 960 };
function bg24(t, kind = "dark") {
  if (kind === "dark") return bg23(t);
  const { W, H } = SZ(), dx = Math.sin(t * 0.31) * 30, dy = Math.cos(t * 0.23) * 20;
  if (kind === "horror") {   // Nightmare Wheel marketing (2026-12-07): near-black, hunter red left, protector blue right, fog, embers
    const pulse = 0.85 + 0.15 * Math.sin(t * 1.3);
    let h = `<div class="layer" style="background:linear-gradient(180deg,#07060a 0%,#0b0709 55%,#050507 100%)"></div>`;
    h += `<div class="layer" style="background:radial-gradient(ellipse 70% 60% at ${-5 + dx * 0.2}% 40%,rgba(220,20,45,${0.34 * pulse}),transparent 70%)"></div>`;
    h += `<div class="layer" style="background:radial-gradient(ellipse 70% 60% at ${105 - dx * 0.2}% 62%,rgba(30,120,255,${0.3 * (1.7 - pulse)}),transparent 70%)"></div>`;
    for (let i = 0; i < 4; i++) { const fx = ((t * (14 + i * 6) + i * 520) % (W * 1.6)) - W * 0.3, fy = H * (0.25 + i * 0.18);
      h += `<div style="position:absolute;left:${fx - 450}px;top:${fy - 160}px;width:900px;height:320px;border-radius:50%;background:radial-gradient(ellipse,rgba(190,190,210,.07),transparent 70%);filter:blur(20px)"></div>`; }
    for (let i = 0; i < 22; i++) { const red = i % 2 === 0, x = (i * 197.3) % W, y = H - ((t * (16 + (i % 5) * 6) + i * 151) % (H * 1.05)), r = 2 + (i % 3) * 2;
      h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${r}px;height:${r}px;border-radius:50%;background:${red ? "rgba(255,70,80," : "rgba(90,170,255,"}${0.35 + (i % 3) * 0.15});box-shadow:0 0 ${r * 3}px ${red ? "#ff2d45" : "#2f8bff"}"></div>`; }
    h += `<div class="layer" style="background:radial-gradient(ellipse 80% 75% at 50% 45%,transparent 45%,rgba(0,0,0,.78) 100%)"></div>`;
    return h;
  }
  const base = kind === "lab" ? "radial-gradient(ellipse 85% 70% at 50% 35%, #0f6c86 0%, #0a4560 38%, #072a40 70%, #03121d 100%)"
    : "radial-gradient(ellipse 85% 70% at 50% 30%, #2a1c5a 0%, #170f3a 40%, #0b0822 72%, #04030d 100%)";
  let h = `<div class="layer" style="background:${base}"></div>`;
  const orbs = kind === "lab" ? [[0.12, 0.25, 520, "rgba(60,220,255,.22)"], [0.88, 0.7, 560, "rgba(40,140,255,.2)"], [0.75, 0.12, 380, "rgba(120,255,220,.12)"]]
    : [[0.15, 0.3, 520, "rgba(255,70,110,.16)"], [0.85, 0.65, 560, "rgba(120,80,255,.2)"], [0.6, 0.1, 380, "rgba(255,120,80,.1)"]];
  for (const [x, y, r, c] of orbs) h += `<div style="position:absolute;left:${x * W - r / 2 + dx}px;top:${y * H - r / 2 + dy}px;width:${r}px;height:${r}px;border-radius:50%;background:radial-gradient(circle,${c},transparent 70%)"></div>`;
  h += `<div class="layer" style="background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:64px 64px;background-position:${(t * 6) % 64}px ${(t * 4) % 64}px;-webkit-mask-image:radial-gradient(ellipse 70% 70% at 50% 45%,#000 30%,transparent 85%)"></div>`;
  for (let i = 0; i < 18; i++) { const x = (i * 211.7) % W, y = H - ((t * (12 + (i % 4) * 5) + i * 173) % (H * 1.05)), r = 3 + (i % 3) * 2; h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${r}px;height:${r}px;border-radius:50%;background:rgba(200,240,255,${0.15 + (i % 3) * 0.08})"></div>`; }
  h += `<div class="layer" style="background:radial-gradient(ellipse 80% 75% at 50% 45%,transparent 55%,rgba(0,0,0,.6) 100%)"></div>`;
  return h;
}
const on24 = (m, lt) => lt >= (m.at ?? 0) && lt < (m.until ?? 1e9);
const card24 = (x, y, w, h, inner, { ring = "rgba(255,255,255,.9)", r = 26, z = 20, o = 1, tr = "", glow = "rgba(90,140,255,.3)", extra = "" } = {}) =>
  `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${z};opacity:${o};transform:${tr};border-radius:${r}px;overflow:hidden;background:#05070f;box-shadow:0 0 0 4px ${ring},0 30px 80px rgba(0,0,0,.6),0 0 80px ${glow};${extra}">${inner}</div>`;
const credit24 = (text) => `<div style="position:absolute;left:14px;bottom:14px;padding:6px 12px;border-radius:9px;background:rgba(0,0,0,.72);color:#fff;font:800 17px Inter;letter-spacing:.02em;z-index:5">${esc(text)}</div>`;
const label24 = (text, x, y, q, { size = 26, bg = "rgba(255,255,255,.95)", fg = "#0b1530", z = 60 } = {}) =>
  `<div style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,0) scale(${q.s});opacity:${q.o};padding:${size * 0.32}px ${size * 0.7}px;border-radius:999px;background:${bg};color:${fg};font:900 ${size}px Inter;letter-spacing:.05em;white-space:nowrap;box-shadow:0 12px 30px rgba(0,0,0,.45);z-index:${z}">${esc(text)}</div>`;
function media24(m, lt) {   // a clip (from + speed; speed 0 = a still) or an image
  if (m.img) return file(m.img);
  const a = m.at ?? 0;
  if (m.cuts) { const { c, d } = pick23(m.cuts, lt); return frameSrc(c.clip ?? m.clip, d * (c.speed ?? 1), c.from ?? 0); }
  return frameSrc(m.clip, (lt - a) * (m.speed ?? 1), m.from ?? 0);
}
// faces drawn by us (no one's art): a blocky yellow head with a sticker face
function face24(kind, n) {
  const eyes = { smile: "M7 9.5h.01M17 9.5h.01", shock: "", tears: "M7 9.5h.01M17 9.5h.01", panic: "", sad: "M7 9.5h.01M17 9.5h.01", neutral: "M7 9.5h.01M17 9.5h.01" }[kind] ?? "";
  const mouth = { smile: `<path d="M7 14.5q5 4.5 10 0" fill="none" stroke="#151515" stroke-width="1.6" stroke-linecap="round"/>`,
    shock: `<ellipse cx="12" cy="16" rx="2.4" ry="3" fill="#151515"/>`,
    tears: `<path d="M7.5 17q4.5-3.5 9 0" fill="none" stroke="#151515" stroke-width="1.6" stroke-linecap="round"/><path d="M6.6 11.5q-.9 1.6 0 2.4q.9-.8 0-2.4zM17.4 11.5q-.9 1.6 0 2.4q.9-.8 0-2.4z" fill="#38bdf8"/>`,
    panic: `<rect x="7.5" y="14" width="9" height="4.2" rx="1.2" fill="#fff" stroke="#151515" stroke-width="1.4"/><path d="M10.5 14v4.2M13.5 14v4.2" stroke="#151515" stroke-width="1"/><path d="M19.6 5.5q-1.2 2 0 3q1.2-1 0-3z" fill="#38bdf8"/>`,
    sad: `<path d="M8 16.5q4-2.8 8 0" fill="none" stroke="#151515" stroke-width="1.6" stroke-linecap="round"/>`,
    neutral: `<path d="M8.5 15.5h7" stroke="#151515" stroke-width="1.6" stroke-linecap="round"/>` }[kind] ?? "";
  const big = kind === "shock" || kind === "panic" ? `<circle cx="7.5" cy="9.5" r="2.1" fill="#fff" stroke="#151515" stroke-width="1.2"/><circle cx="16.5" cy="9.5" r="2.1" fill="#fff" stroke="#151515" stroke-width="1.2"/><circle cx="7.5" cy="9.7" r=".9" fill="#151515"/><circle cx="16.5" cy="9.7" r=".9" fill="#151515"/>` : "";
  return `<svg width="${n}" height="${n}" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="4" fill="#f7c948" stroke="#151515" stroke-width="1"/><rect x="1" y="1" width="22" height="6" rx="3" fill="rgba(255,255,255,.18)"/>${eyes ? `<path d="${eyes}" stroke="#151515" stroke-width="2.6" stroke-linecap="round"/>` : big}${mouth}</svg>`;
}
const ICON24 = {
  head: `<svg width="70" height="70" viewBox="0 0 24 24"><rect x="6" y="10" width="12" height="12" rx="2" fill="#f7c948" stroke="#0b1530" stroke-width="1.2"/><text x="12" y="7.4" text-anchor="middle" font-family="Inter" font-weight="900" font-size="7" fill="#bef264">7</text></svg>`,
  chalk: `<svg width="70" height="70" viewBox="0 0 24 24" fill="none"><path d="M6 12l6-5 6 5v7H6z" fill="#93c5fd" stroke="#0b1530" stroke-width="1.2"/><rect x="2.5" y="4.5" width="19" height="17" rx="2" stroke="#fff" stroke-width="1.3" stroke-dasharray="2 1.6"/></svg>`,
  sign: `<svg width="70" height="70" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="9" rx="1.5" fill="#fff" stroke="#0b1530" stroke-width="1.2"/><path d="M6 7.5h12M6 10h8" stroke="#0b1530" stroke-width="1.3"/><path d="M12 13v8" stroke="#fff" stroke-width="1.8"/></svg>`,
  studio: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="3" fill="#fff"/><rect x="8.2" y="8.2" width="7.6" height="7.6" rx="1" fill="#0b1530" transform="rotate(15 12 12)"/></svg>`,
  cam: `<svg width="70" height="70" viewBox="0 0 24 24" fill="none"><rect x="2.5" y="7" width="13" height="10" rx="2" fill="#93c5fd" stroke="#0b1530" stroke-width="1.2"/><path d="M15.5 10.5l5-3v9l-5-3z" fill="#bef264" stroke="#0b1530" stroke-width="1.2"/></svg>`,
  book: `<svg width="70" height="70" viewBox="0 0 24 24" fill="none"><path d="M4 5.5c2.7-1 5.3-1 8 .8 2.7-1.8 5.3-1.8 8-.8v13c-2.7-1-5.3-1-8 .8-2.7-1.8-5.3-1.8-8-.8z" fill="#fff" stroke="#0b1530" stroke-width="1.2"/><path d="M12 6.3v13" stroke="#0b1530" stroke-width="1.2"/></svg>`,
  block: `<svg width="70" height="70" viewBox="0 0 24 24" fill="none"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="#cbd5e1" stroke="#0b1530" stroke-width="1.2"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9" stroke="#0b1530" stroke-width="1.2"/></svg>`,
};
function milo24(s, lt, t) {
  const M = morph23(s, lt, "milo", { x: 1660, y: 1090, k: 0.62, b: 0, o: 1 });
  if (M.o <= 0.01) return "";
  const rs = (s.reacts ?? []).filter((r) => lt >= r.at), r = rs.at(-1), mood = r?.mood ?? s.mood ?? "talk", hop = r ? Math.exp(-(lt - r.at) * 7) * Math.sin((lt - r.at) * 18) * 16 : 0;
  if (M.b > 4) {   // the round host bubble (bottom right) during screen recordings
    const d = M.b, cx = M.x, cy = M.y - d / 2;
    return `<div style="position:absolute;left:${cx - d / 2}px;top:${cy - d / 2 - Math.abs(hop)}px;width:${d}px;height:${d}px;border-radius:50%;overflow:hidden;z-index:90;opacity:${M.o};background:radial-gradient(circle at 50% 35%,#3a6cf0,#1a2f8a 70%,#0c1650);box-shadow:0 0 0 5px #fff,0 20px 50px rgba(0,0,0,.55),0 0 50px rgba(90,140,255,.45)"><div style="position:absolute;left:0;top:0;width:${d}px;height:${d}px">${host(d / 2, d * 1.12, M.k, t, mood)}</div></div>`;
  }
  const desk = M.desk ?? 1;
  return `<div style="position:absolute;left:0;top:0;width:1920px;height:1080px;z-index:80;opacity:${M.o};transform:translateY(${-Math.abs(hop)}px)">${host(M.x, M.y, M.k, t, mood)}</div>` +
    (desk ? `<div style="position:absolute;left:${M.x - 210 * M.k / 0.62}px;top:${M.y - 92 * M.k / 0.62}px;width:${420 * M.k / 0.62}px;height:${110 * M.k / 0.62}px;z-index:85;opacity:${M.o};border-radius:${22 * M.k / 0.62}px ${22 * M.k / 0.62}px 10px 10px;background:linear-gradient(180deg,#5a78d6 0%,#2a4aa8 35%,#16296e 100%);border:2px solid rgba(255,255,255,.4);box-shadow:0 -8px 40px rgba(90,140,255,.4),inset 0 3px 0 rgba(255,255,255,.45);display:flex;align-items:flex-start;justify-content:center;padding-top:${16 * M.k / 0.62}px;gap:12px"><img src="${file(TL.logo)}" style="width:${38 * M.k / 0.62}px;height:${38 * M.k / 0.62}px;object-fit:contain"><span style="font:900 ${30 * M.k / 0.62}px Inter;letter-spacing:.16em;color:#fff;line-height:${38 * M.k / 0.62}px">ZYVO</span></div>` : "");
}
function camKey24(keys, lt) {   // [{at, cx, cy, vw}] in source px, eased
  let a = keys[0], b = keys[0];
  for (const k of keys) { if (lt >= k.at) { a = k; b = k; } else { b = k; break; } }
  if (a === b) return a;
  const e = easeInOut(clamp((lt - a.at) / Math.max(0.01, Math.min(0.8, b.at - a.at))));
  return { cx: lerp(a.cx, b.cx, e), cy: lerp(a.cy, b.cy, e), vw: lerp(a.vw, b.vw, e) };
}
function rec24(m, lt) {   // a real screen recording in a window frame; the camera eases inside it; click rings on cue
  const a = m.at ?? 0, q = pop(lt, a, 0.92, 0.45), x = m.x ?? 150, y = m.y ?? 90, w = m.w ?? 1380, h = m.h ?? 800, bar = m.bar ?? 44, iw = w, ih = h - bar;
  const sw = m.srcW ?? 1920, sh = m.srcH ?? 1080, { c, d } = pick23(m.cuts ?? [{ at: 0, from: m.from ?? 0, speed: m.speed ?? 1 }], lt - a);
  const st = (c.from ?? 0) + d * (c.speed ?? 1), cam = camKey24(m.cam ?? [{ at: 0, cx: sw / 2, cy: sh / 2, vw: sw }], lt - a);
  const sc = iw / cam.vw, left = clamp(iw / 2 - cam.cx * sc, iw - sw * sc, 0), top = clamp(ih / 2 - cam.cy * sc, ih - sh * sc, 0);
  let rings = "";
  for (const r of m.rings ?? []) { const k = (st - r.t) / 0.7; if (k < -0.05 || k > 1) continue; const p = clamp(k); rings += `<div style="position:absolute;left:${left + r.x * sc - 34}px;top:${top + r.y * sc - 34}px;width:68px;height:68px;border-radius:50%;border:6px solid ${YEL19};opacity:${1 - p * 0.8};transform:scale(${0.6 + p * 0.9});box-shadow:0 0 24px rgba(255,210,31,.7)"></div>`; }
  const ff = (c.speed ?? 1) > 1.6 ? `<div style="position:absolute;right:16px;top:${bar + 14}px;padding:6px 14px;border-radius:9px;background:${YEL19};color:#111;font:900 20px Inter;z-index:6">▶▶ SPED UP ×${Math.round(c.speed)}</div>` : "";
  const barH = bar ? `<div style="position:absolute;left:0;right:0;top:0;height:${bar}px;background:#1d1f24;display:flex;align-items:center;gap:10px;padding:0 18px"><span style="width:13px;height:13px;border-radius:50%;background:#ff5f57"></span><span style="width:13px;height:13px;border-radius:50%;background:#febc2e"></span><span style="width:13px;height:13px;border-radius:50%;background:#28c840"></span><span style="margin-left:14px;font:800 19px Inter;color:#cfd3dc">${esc(m.title ?? "")}</span></div>` : "";
  return card24(x, y, w, h, `${barH}<div style="position:absolute;left:0;top:${bar}px;width:${iw}px;height:${ih}px;overflow:hidden;background:#000"><img src="${frameSrc(c.clip ?? m.clip, st, 0)}" style="position:absolute;left:${left}px;top:${top}px;width:${sw * sc}px;height:${sh * sc}px">${rings}${m.credit ? credit24(m.credit) : ""}</div>${ff}`, { z: m.z ?? 30, o: q.o * (m.o ?? 1), tr: `scale(${q.s})`, r: 22 });
}
function item24(m, lt, s) {
  const a = m.at ?? 0, q = pop(lt, a, m.popFrom ?? 0.55, m.d ?? 0.45), K = m.kind;
  if (K === "vcard" || K === "hcard") {
    const w = m.w ?? (K === "vcard" ? 360 : 720), h = K === "vcard" ? w * 16 / 9 : w / (m.ar ?? 16 / 9), x = (m.x ?? Z24.cx) - w / 2, fl = m.still ? 0 : Math.sin((lt + (m.ph ?? 0)) * 1.1) * 6, y = (m.y ?? 540 - h / 2) + fl;
    const src = media24(m, lt), fit = m.fit ?? "cover";
    const blurFill = fit === "contain" ? `<img src="${src}" style="position:absolute;inset:-30px;width:calc(100% + 60px);height:calc(100% + 60px);object-fit:cover;filter:blur(24px) brightness(.45)">` : "";
    let inner = `${blurFill}<img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};transform-origin:50% ${m.origin ?? 50}%;transform:scale(${m.crop ?? 1})"><div class="layer" style="background:linear-gradient(125deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,0) 30%)"></div>${m.credit ? credit24(m.credit) : ""}`;
    if (m.dim != null && lt >= m.dim) inner += `<div class="layer" style="background:rgba(4,6,20,${0.6 * clamp((lt - m.dim) / 0.3)})"></div>`;
    if (m.xAt != null && lt >= m.xAt) { const p = pop(lt, m.xAt, 1.6, 0.4); inner += `<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(${p.s});opacity:${p.o}">${xSvg(Math.min(w, h) * 0.32)}</div>`; }
    if (m.okAt != null && lt >= m.okAt) { const p = pop(lt, m.okAt, 1.6, 0.4); inner += `<div style="position:absolute;right:16px;top:16px;transform:scale(${p.s});opacity:${p.o}">${checkSvg("#22c55e", Math.min(w, h) * 0.2)}</div>`; }
    let h2 = card24(x, y, w, h, inner, { ring: m.ring ?? "rgba(255,255,255,.9)", z: m.z ?? 20, o: q.o * (m.o ?? 1), tr: `perspective(1600px) rotateY(${m.ry ?? 0}deg) rotate(${m.rot ?? 0}deg) scale(${q.s * (m.sc ?? 1)})`, r: m.r ?? w * 0.06, glow: m.glow ?? "rgba(90,140,255,.3)" });
    if (m.label && lt >= (m.labelAt ?? a)) h2 += label24(m.label, x + w / 2, y + h + 18, pop(lt, m.labelAt ?? a, 0.5, 0.4), { size: m.labelSize ?? 24, bg: m.labelBg ?? "rgba(255,255,255,.95)" });
    if (m.top && lt >= (m.topAt ?? a)) h2 += label24(m.top, x + w / 2, y - 58, pop(lt, m.topAt ?? a, 0.5, 0.4), { size: m.topSize ?? 24, bg: m.topBg ?? YEL19, fg: "#111" });
    return h2;
  }
  if (K === "rec") return rec24(m, lt);
  if (K === "title") return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - 1000}px;top:0;width:2000px;height:0;z-index:70">${kTitle(m.lines, lt, a, { y: m.y ?? 420, size: m.size ?? 96, em: m.em ?? [] })}</div>`;
  if (K === "chip") return chip19(m.text, m.x ?? Z24.cx, m.y ?? 540, q, { rot: m.rot ?? -2, size: m.size ?? 40, bg: m.bg ?? YEL19, fg: m.fg ?? "#111", z: m.z ?? 75 });
  if (K === "text") return `<div style="position:absolute;left:${m.x - 900}px;width:1800px;top:${m.y}px;text-align:${m.align ?? "center"};font:${m.weight ?? 800} ${m.size ?? 28}px Inter;color:${m.color ?? "rgba(255,255,255,.8)"};letter-spacing:.03em;opacity:${q.o};z-index:${m.z ?? 60}">${esc(m.text)}</div>`;
  if (K === "counter") {
    const n = m.value * easeOut(clamp((lt - a - 0.1) / (m.dur ?? 1.2))), txt = (m.pre ?? "") + (m.fmt === "M" ? (n / 1e6).toFixed(1) + "M" : m.fmt === "dec" ? n.toFixed(1) : fmtN(n)) + (m.suf ?? ""), w = m.w ?? 520, x = (m.x ?? Z24.cx) - w / 2, y = m.y ?? 400;
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;z-index:${m.z ?? 50};opacity:${q.o};transform:scale(${q.s})">${glass23(0, 0, w, m.h ?? 190, "background:rgba(8,16,50,.78)", 28)}<div style="position:absolute;left:0;right:0;top:${m.label ? 22 : 40}px;text-align:center;font:900 ${m.size ?? 96}px Inter;letter-spacing:-.03em;color:${m.color ?? "#fff"};text-shadow:0 0 40px rgba(95,212,255,.45)">${esc(txt)}</div>${m.label ? `<div style="position:absolute;left:0;right:0;top:${(m.size ?? 96) + 34}px;text-align:center;font:800 22px Inter;letter-spacing:.08em;color:rgba(255,255,255,.7)">${esc(m.label)}</div>` : ""}</div>`;
  }
  if (K === "ytcard") {
    const w = m.w ?? 620, x = (m.x ?? Z24.cx) - w / 2, y = m.y ?? 220, th = w * 9 / 16, n = m.views * easeOut(clamp((lt - (m.countAt ?? a + 0.3)) / 1.4));
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;z-index:40;opacity:${q.o};transform:scale(${q.s}) rotate(${m.rot ?? -1.5}deg)"><div style="border-radius:22px;overflow:hidden;background:#0f0f12;box-shadow:0 0 0 4px rgba(255,255,255,.9),0 30px 80px rgba(0,0,0,.6)"><div style="position:relative;height:${th}px"><img src="${file(m.img)}" style="width:100%;height:100%;object-fit:cover"><div style="position:absolute;right:12px;bottom:12px;padding:4px 10px;border-radius:6px;background:rgba(0,0,0,.8);color:#fff;font:800 18px Inter">${esc(m.len ?? "")}</div></div><div style="padding:18px 22px 22px"><div style="font:800 25px Inter;color:#fff;line-height:1.25">${esc(m.title)}</div><div style="font:600 20px Inter;color:#aaa;margin-top:8px">${esc(m.channel)}</div><div style="margin-top:14px;display:flex;align-items:baseline;gap:12px"><span style="font:900 52px Inter;color:${LIME};letter-spacing:-.02em">${fmtN(n)}</span><span style="font:800 22px Inter;color:#ddd">views</span></div><div style="font:600 17px Inter;color:#888;margin-top:6px">${esc(m.note ?? "")}</div></div></div></div>`;
  }
  if (K === "rail") {   // the story skeleton: nodes light on their words, the line fills; an arrow loops CALLBACK back to RULE
    const n = m.nodes.length, x0 = m.x0 ?? 260, x1 = m.x1 ?? 1660, y = m.y ?? 430, gap = (x1 - x0) / (n - 1);
    let h = "";
    m.nodes.forEach((nd, i) => {
      const x = x0 + i * gap, lit = lt >= nd.at, nx = m.nodes[i + 1], qq = pop(lt, nd.at, 0.6, 0.4);
      if (nx) { const f = lit ? clamp((lt - nd.at) / Math.max(0.25, nx.at - nd.at)) : 0; h += `<div style="position:absolute;left:${x + 44}px;top:${y + 40}px;width:${gap - 88}px;height:8px;border-radius:4px;background:rgba(255,255,255,.14);z-index:30"><div style="width:${(lt >= nx.at ? 1 : f) * 100}%;height:100%;border-radius:4px;background:linear-gradient(90deg,${LIME},#5fd4ff);box-shadow:0 0 16px rgba(95,212,255,.7)"></div></div>`; }
      h += `<div style="position:absolute;left:${x - 44}px;top:${y}px;width:88px;height:88px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 34px Inter;z-index:32;color:${lit ? "#0b1530" : "rgba(255,255,255,.55)"};background:${lit ? LIME : "rgba(255,255,255,.07)"};border:3px solid ${lit ? "#e8ffc2" : "rgba(255,255,255,.3)"};box-shadow:${lit ? "0 0 40px rgba(190,242,100,.55)" : "none"};transform:scale(${lit ? qq.s : 0.9})">${i + 1}</div><div style="position:absolute;left:${x - 110}px;top:${y + 104}px;width:220px;text-align:center;font:900 24px Inter;letter-spacing:.05em;color:${lit ? "#fff" : "rgba(255,255,255,.45)"};z-index:32">${esc(nd.label)}</div>`;
      (nd.chips ?? []).forEach((c, k) => { if (lt < c.at) return; const p = pop(lt, c.at, 0.4, 0.45); h += `<div style="position:absolute;left:${x - 90 + k * 64}px;top:${y + 160}px;transform:scale(${p.s});opacity:${p.o};z-index:33">${face24(c.face ?? "smile", 56)}</div>`; });
    });
    if (m.arrowAt != null && lt >= m.arrowAt) { const f = easeOut(clamp((lt - m.arrowAt) / 0.7)), L = 1900; h += `<svg class="draw" style="left:0;top:0;z-index:31" width="1920" height="1080"><path d="M ${x1} ${y - 10} C ${x1 - 200} ${y - 230}, ${x0 + 200} ${y - 230}, ${x0} ${y - 10}" fill="none" stroke="${YEL19}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - f)}" style="filter:drop-shadow(0 0 12px rgba(255,210,31,.7))"/></svg>`; if (f > 0.95) h += label24(m.arrowLabel ?? "THE LAST LINE FLIPS THE FIRST", (x0 + x1) / 2, y - 250, pop(lt, m.arrowAt + 0.6, 0.5, 0.4), { size: 24, bg: YEL19, fg: "#111" }); }
    return h;
  }
  if (K === "faces") {   // one head, its sticker face changing on each word, with the word under it
    const cur = [...m.seq].reverse().find((f) => lt >= f.at) ?? m.seq[0], kick = 1 + 0.12 * Math.exp(-(lt - cur.at) * 10), n = m.size ?? 260;
    return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - n / 2}px;top:${m.y ?? 300}px;width:${n}px;height:${n}px;z-index:40;opacity:${q.o};transform:scale(${q.s * kick}) rotate(${Math.sin(lt * 2) * 3}deg);filter:drop-shadow(0 24px 40px rgba(0,0,0,.5))">${face24(cur.face, n)}</div>${cur.label ? label24(cur.label, m.x ?? Z24.cx, (m.y ?? 300) + n + 28, pop(lt, cur.at, 0.5, 0.3), { size: 30, bg: YEL19, fg: "#111" }) : ""}`;
  }
  if (K === "ticks") {   // a timeline with a cut tick every 1-2 s, drawn as the playhead runs
    const x = m.x ?? 360, y = m.y ?? 520, w = m.w ?? 1200, span = m.span ?? 12, f = clamp((lt - a) / (m.dur ?? 3)), cuts = [];
    for (let s0 = 0, i = 0; s0 < span; i++) { s0 += 1 + ((i * 7919) % 10) / 10; if (s0 < span) cuts.push(s0); }
    let h = `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:90px;z-index:40;opacity:${q.o}">${glass23(0, 0, w, 90, "background:rgba(8,16,50,.7)", 18)}`;
    for (let i = 0; i < cuts.length; i++) { const cx = (cuts[i] / span) * w; if (cx / w > f) break; h += `<div style="position:absolute;left:${cx - 2}px;top:12px;width:4px;height:66px;border-radius:2px;background:${LIME};box-shadow:0 0 12px rgba(190,242,100,.8)"></div>`; }
    for (let s0 = 0; s0 <= span; s0 += 2) h += `<div style="position:absolute;left:${(s0 / span) * w - 20}px;top:100px;width:40px;text-align:center;font:700 18px Inter;color:rgba(255,255,255,.5)">${s0}s</div>`;
    h += `<div style="position:absolute;left:${f * w - 3}px;top:-14px;width:6px;height:118px;border-radius:3px;background:#ff4d6d;box-shadow:0 0 14px rgba(255,77,109,.8)"></div></div>`;
    return h;
  }
  if (K === "tiles") {   // icon tiles in a row, each ticking in on its word
    const n = m.tiles.length, tw = m.tw ?? 300, gap = m.gap ?? 40, x0 = (m.x ?? Z24.cx) - (n * tw + (n - 1) * gap) / 2, y = m.y ?? 420;
    return m.tiles.map((t2, i) => { if (lt < t2.at) return ""; const p = pop(lt, t2.at, 0.5, 0.45), x = x0 + i * (tw + gap);
      return `<div style="position:absolute;left:${x}px;top:${y}px;width:${tw}px;height:${tw * 0.86}px;z-index:40;opacity:${p.o};transform:scale(${p.s})">${glass23(0, 0, tw, tw * 0.86, "background:rgba(8,16,50,.72)", 26)}<div style="position:absolute;left:0;right:0;top:${tw * 0.12}px;display:flex;justify-content:center;transform:scale(1.5)">${t2.face ? face24(t2.face, 70) : ICON24[t2.icon] ?? ""}</div><div style="position:absolute;left:10px;right:10px;top:${tw * 0.58}px;text-align:center;font:900 26px Inter;color:#fff;line-height:1.15">${esc(t2.label)}</div>${check23(tw - 62, 14, 46, true, lt, t2.at + 0.15)}</div>`; }).join("");
  }
  if (K === "grad") {   // bright day -> deep blue night -> warm sunrise, revealed left to right, labels on their words
    const x = m.x ?? 260, y = m.y ?? 700, w = m.w ?? 1400, f = easeOut(clamp((lt - a) / (m.dur ?? 2.6)));
    let h = `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:70px;border-radius:35px;overflow:hidden;z-index:40;box-shadow:0 0 0 3px rgba(255,255,255,.7),0 20px 50px rgba(0,0,0,.5)"><div style="width:${w}px;height:100%;background:linear-gradient(90deg,#8fd3ff 0%,#4f9dff 22%,#1d2f7a 45%,#0b1240 58%,#5b3d86 74%,#ff9d5c 88%,#ffd27a 100%);clip-path:inset(0 ${(1 - f) * 100}% 0 0)"></div></div>`;
    for (const l of m.labels ?? []) if (lt >= l.at) h += label24(l.text, x + l.p * w, y + 86, pop(lt, l.at, 0.5, 0.4), { size: 24 });
    return h;
  }
  if (K === "meter") {   // a speed gauge: the needle swings to the value
    const x = m.x ?? 960, y = m.y ?? 600, r = m.r ?? 230, max = m.max ?? 320, v = (m.value ?? 260) * easeOut(clamp((lt - a - 0.2) / 1.1)), ang = -90 + (v / max) * 180;
    let h = `<div style="position:absolute;left:${x - r - 30}px;top:${y - r - 30}px;width:${2 * r + 60}px;height:${r + 150}px;z-index:40;opacity:${q.o};transform:scale(${q.s})"><svg width="${2 * r + 60}" height="${r + 60}" style="position:absolute;left:0;top:0"><path d="M30 ${r + 30} A ${r} ${r} 0 0 1 ${2 * r + 30} ${r + 30}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="34" stroke-linecap="round"/><path d="M30 ${r + 30} A ${r} ${r} 0 0 1 ${2 * r + 30} ${r + 30}" fill="none" stroke="url(#g24)" stroke-width="34" stroke-linecap="round" stroke-dasharray="${Math.PI * r}" stroke-dashoffset="${Math.PI * r * (1 - v / max)}"/><defs><linearGradient id="g24"><stop offset="0" stop-color="${LIME}"/><stop offset="1" stop-color="#ff4d6d"/></linearGradient></defs></svg>`;
    h += `<div style="position:absolute;left:${r + 30 - 5}px;top:${30}px;width:10px;height:${r}px;border-radius:5px;background:#fff;transform-origin:50% 100%;transform:rotate(${ang}deg);box-shadow:0 0 20px rgba(255,255,255,.7)"></div><div style="position:absolute;left:${r + 30 - 22}px;top:${r + 30 - 22}px;width:44px;height:44px;border-radius:50%;background:#fff"></div>`;
    h += `<div style="position:absolute;left:0;right:0;top:${r + 64}px;text-align:center;font:900 64px Inter;color:#fff">${Math.round(v)} <span style="font-size:30px;color:rgba(255,255,255,.7)">WORDS / MIN</span></div></div>`;
    return h;
  }
  if (K === "wave") {   // the narration's waveform: theirs never stops; a gap of dead air gets the red X
    const x = m.x ?? 360, y = m.y ?? 560, w = m.w ?? 1200, f = clamp((lt - a) / (m.dur ?? 1.6)), n = 90;
    let h = `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:200px;z-index:40;opacity:${q.o}">`;
    for (let i = 0; i < n * f; i++) { const gap = m.gap && i > n * 0.55 && i < n * 0.72, amp = gap ? 3 : 18 + Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.37)) * 140; h += `<div style="position:absolute;left:${(i / n) * w}px;top:${100 - amp / 2}px;width:${w / n - 5}px;height:${amp}px;border-radius:4px;background:${gap ? "#ff4d6d" : "linear-gradient(180deg,#5fd4ff," + LIME + ")"}"></div>`; }
    if (m.gap && m.xAt != null && lt >= m.xAt) { const p = pop(lt, m.xAt, 1.6, 0.4); h += `<div style="position:absolute;left:${w * 0.635 - 55}px;top:45px;transform:scale(${p.s});opacity:${p.o}">${xSvg(110)}</div>`; }
    if (m.label) h += `<div style="position:absolute;left:0;top:-46px;font:900 26px Inter;letter-spacing:.06em;color:${m.gap ? "#ff8fa3" : LIME}">${esc(m.label)}</div>`;
    return h + `</div>`;
  }
  if (K === "stamp") { const n = m.size ?? 110; return `<div style="position:absolute;left:${m.x - n / 2}px;top:${m.y - n / 2}px;z-index:${m.z ?? 95};opacity:${q.o};transform:scale(${lerp(1.8, 1, back((lt - a) / 0.35))}) rotate(${m.rot ?? -8}deg)">${m.ok ? checkSvg("#22c55e", n) : xSvg(n)}</div>`; }
  if (K === "grid") {   // tiles fill in one after another (images, or numbered tiles)
    const n = m.n ?? m.imgs.length, cols = m.cols ?? 10, tw = m.tw ?? 120, th = m.th ?? tw, gap = m.gap ?? 14, rows = Math.ceil(n / cols), x0 = (m.x ?? Z24.cx) - (cols * tw + (cols - 1) * gap) / 2, y0 = m.y ?? 300;
    let h = "";
    for (let i = 0; i < n; i++) { const at = a + i * (m.every ?? 0.05); if (lt < at) break; const p = pop(lt, at, 0.4, 0.35), x = x0 + (i % cols) * (tw + gap), y = y0 + Math.floor(i / cols) * (th + gap);
      h += `<div style="position:absolute;left:${x}px;top:${y}px;width:${tw}px;height:${th}px;border-radius:${tw * 0.12}px;overflow:hidden;z-index:35;opacity:${p.o};transform:scale(${p.s});box-shadow:0 0 0 2px rgba(255,255,255,.7),0 10px 24px rgba(0,0,0,.45);background:${m.imgs ? "#000" : `hsl(${(i * 37) % 360} 70% 55%)`}">${m.imgs ? `<img src="${file(m.imgs[i])}" style="width:100%;height:100%;object-fit:cover">` : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font:900 ${tw * 0.36}px Inter;color:rgba(255,255,255,.9);background:linear-gradient(160deg,rgba(255,255,255,.25),rgba(0,0,0,.25))">${i + 1}</div>`}</div>`; }
    return h;
  }
  if (K === "bubbles") {   // the owner's real replies, stacking up like a chat; a counter beside them
    const shown = m.texts.map((tx, i) => ({ tx, at: a + i * (m.every ?? 0.12) })).filter((b) => lt >= b.at), max = m.max ?? 9, x = m.x ?? 1240, yb = m.y ?? 860, bh = m.bh ?? 62;
    let h = "";
    shown.slice(-max).reverse().forEach((b, k) => { const p = pop(lt, b.at, 0.6, 0.3), y = yb - k * (bh + 12); h += `<div style="position:absolute;right:${1920 - x}px;top:${y}px;height:${bh}px;padding:0 26px;border-radius:${bh / 2}px ${bh / 2}px 8px ${bh / 2}px;background:#2f6bff;color:#fff;font:700 28px Inter;display:flex;align-items:center;white-space:nowrap;z-index:40;opacity:${p.o * (1 - k / (max + 1) * 0.5)};transform:scale(${p.s});transform-origin:100% 100%;box-shadow:0 10px 26px rgba(0,0,0,.4)">${esc(b.tx)}</div>`; });
    if (m.counterX != null) h += `<div style="position:absolute;left:${m.counterX - 160}px;top:${m.counterY ?? 420}px;width:320px;text-align:center;z-index:45"><div style="font:900 150px Inter;color:#fff;letter-spacing:-.04em;text-shadow:0 0 50px rgba(95,212,255,.5)">${shown.length}</div><div style="font:900 28px Inter;letter-spacing:.1em;color:${LIME}">${esc(m.counterLabel ?? "REPLIES")}</div></div>`;
    return h;
  }
  if (K === "chat") {   // a message card, the text typed in
    const w = m.w ?? 980, x = (m.x ?? Z24.cx) - w / 2, y = m.y ?? 300, n = Math.round(m.text.length * clamp((lt - a - 0.25) / (m.dur ?? 2)));
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;z-index:50;opacity:${q.o};transform:scale(${q.s})"><div style="border-radius:26px;background:#262624;box-shadow:0 0 0 2px rgba(255,255,255,.12),0 34px 90px rgba(0,0,0,.6);padding:28px 34px 34px"><div style="display:flex;align-items:center;gap:12px;font:800 22px Inter;color:#a8a49b;margin-bottom:16px">${claudeMark(26)} ${esc(m.head ?? "Claude")}</div><div style="margin-left:auto;max-width:${w - 120}px;border-radius:20px;background:#141413;padding:22px 28px;font:500 36px 'Source Serif 4',Georgia,serif;line-height:1.42;color:#ece9e1">${esc(m.text.slice(0, n))}<span style="display:inline-block;width:3px;height:1em;background:#ece9e1;vertical-align:-0.15em;opacity:${n < m.text.length ? 1 : 0}"></span></div>${m.sub ? `<div style="margin-top:14px;font:700 18px Inter;color:#8a8478">${esc(m.sub)}</div>` : ""}</div></div>`;
  }
  if (K === "slider") {   // before / after: the divider sweeps across
    const w = m.w ?? 480, h0 = m.h ?? w * 16 / 9, x = (m.x ?? Z24.cx) - w / 2, y = m.y ?? 90, p = 1 - easeInOut(clamp((lt - (m.sweepAt ?? a + 0.5)) / (m.dur ?? 1.2)));
    const A = m.a.img ? file(m.a.img) : frameSrc(m.a.clip, (m.a.speed ?? 0) * lt, m.a.from), B = m.b.img ? file(m.b.img) : frameSrc(m.b.clip, (m.b.speed ?? 0) * lt, m.b.from);
    return card24(x, y, w, h0, `<img src="${B}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"><div style="position:absolute;inset:0;clip-path:inset(0 ${(1 - p) * 100}% 0 0)"><img src="${A}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></div><div style="position:absolute;left:${p * w - 3}px;top:0;width:6px;height:100%;background:#fff;box-shadow:0 0 20px rgba(255,255,255,.9)"></div><div style="position:absolute;left:14px;top:14px;padding:6px 12px;border-radius:8px;background:#ef4444;color:#fff;font:900 20px Inter;opacity:${clamp(p * 3)}">${esc(m.a.label ?? "BEFORE")}</div><div style="position:absolute;right:14px;top:14px;padding:6px 12px;border-radius:8px;background:#16a34a;color:#fff;font:900 20px Inter;opacity:${clamp((1 - p) * 3)}">${esc(m.b.label ?? "AFTER")}</div>`, { z: 30, o: q.o, tr: `scale(${q.s})`, r: 28 });
  }
  if (K === "clock") {   // a stopwatch: `from` until its spin, digits roll, then `to`
    const sp = m.spinAt ?? a + 0.4, spinning = lt >= sp && lt < sp + (m.dur ?? 1.2), done = lt >= sp + (m.dur ?? 1.2);
    let txt = m.from; if (spinning) txt = m.to.replace(/\d/g, (_, i) => String(Math.floor((lt * 37 + i * 3) % 10))); if (done) txt = m.to;
    const kick = done ? 1 + 0.1 * Math.exp(-(lt - sp - (m.dur ?? 1.2)) * 8) : 1;
    return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - 360}px;top:${m.y ?? 300}px;width:720px;z-index:50;opacity:${q.o};transform:scale(${q.s * kick})">${glass23(0, 0, 720, 230, "background:rgba(8,16,50,.8)", 34)}<div style="position:absolute;left:0;right:0;top:26px;text-align:center;font:900 130px 'JetBrains Mono',Consolas,monospace;letter-spacing:-.02em;color:${done ? (m.toColor ?? "#ff6b81") : "#fff"};text-shadow:0 0 40px rgba(95,212,255,.4)">${esc(txt)}</div>${m.label ? `<div style="position:absolute;left:0;right:0;top:182px;text-align:center;font:800 24px Inter;letter-spacing:.1em;color:rgba(255,255,255,.75)">${esc(done && m.toLabel ? m.toLabel : m.label)}</div>` : ""}</div>`;
  }
  if (K === "score" || K === "list") {   // rows that tick (or cross) in one after another
    const w = m.w ?? 760, x = (m.x ?? Z24.cx) - w / 2, y0 = m.y ?? 260, rh = m.rh ?? 104, max = m.max ?? 9, shown = m.rows.filter((r) => lt >= r.at), n = shown.length;
    const slide = n > max ? easeInOut(clamp((lt - shown[n - 1].at) / 0.35)) : 1;
    let h = `<div style="position:absolute;left:${x}px;top:${y0}px;width:${w}px;height:${rh * Math.min(max, m.rows.length)}px;overflow:hidden;z-index:40">`;
    shown.forEach((r, i) => { const slot = i - Math.max(0, n - max) + (n > max ? 1 - slide : 0), p = clamp((lt - r.at) / 0.3), fade = clamp(slot + 0.6);
      h += `<div style="position:absolute;left:0;top:${slot * rh + (1 - easeOut(p)) * 50}px;width:${w}px;height:${rh - 16}px;opacity:${p * fade}">${glass23(0, 0, w, rh - 16, "background:rgba(8,16,50,.72)", 22)}${r.ok === false ? `<div style="position:absolute;left:22px;top:${(rh - 16 - 56) / 2}px;transform:scale(${lerp(1.5, 1, back(p))})">${xSvg(56)}</div>` : check23(24, (rh - 16 - 52) / 2, 52, lt >= r.at + 0.12, lt, r.at + 0.12)}<div style="position:absolute;left:100px;right:20px;top:0;height:${rh - 16}px;display:flex;align-items:center;font:900 ${m.fs ?? 38}px Inter;color:#fff;letter-spacing:-.01em">${esc(r.label)}</div>${r.note ? `<div style="position:absolute;right:24px;top:0;height:${rh - 16}px;display:flex;align-items:center;font:800 24px Inter;color:${r.ok === false ? "#ff8fa3" : LIME}">${esc(r.note)}</div>` : ""}</div>`; });
    return h + `</div>`;
  }
  if (K === "sub") {   // the subscribe button: pressed on its word, turns grey, the bell rings
    const pressed = m.pressAt != null && lt >= m.pressAt, ring = pressed ? Math.sin((lt - m.pressAt) * 26) * 14 * Math.exp(-(lt - m.pressAt) * 2.5) : 0, x = m.x ?? 760, y = m.y ?? 640;
    const press = pressed ? 1 - 0.12 * Math.exp(-(lt - m.pressAt) * 14) : 1;
    return `<div style="position:absolute;left:${x}px;top:${y}px;z-index:60;opacity:${q.o};transform:scale(${q.s * press});display:flex;align-items:center;gap:22px"><div style="padding:22px 44px;border-radius:999px;background:${pressed ? "#3a3a3d" : "#ff1f3d"};color:#fff;font:900 46px Inter;letter-spacing:.02em;box-shadow:0 18px 50px rgba(0,0,0,.5)">${pressed ? "SUBSCRIBED" : "SUBSCRIBE"}</div><div style="width:96px;height:96px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;transform:rotate(${ring}deg);box-shadow:0 18px 50px rgba(0,0,0,.5)">${BELL(56, "#111")}</div></div>${pressed && lt - m.pressAt < 0.6 ? cursor(x + 260, y + 50, true) : !pressed && lt > a + 0.3 ? cursor(x + 300 - 40 * clamp((lt - a - 0.3) / 0.8), y + 120 - 70 * clamp((lt - a - 0.3) / 0.8)) : ""}`;
  }
  if (K === "slot") return `<div style="position:absolute;left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px;border-radius:24px;border:4px dashed rgba(255,255,255,.55);background:rgba(255,255,255,.05);z-index:30;opacity:${q.o};display:flex;align-items:center;justify-content:center;font:900 34px Inter;letter-spacing:.06em;color:rgba(255,255,255,.75)">${esc(m.text ?? "")}</div>`;
  if (K === "box") { if (!on24(m, lt)) return ""; const p = pop(lt, a, 1.25, 0.35); return `<div style="position:absolute;left:${m.x}px;top:${m.y}px;width:${m.w}px;height:${m.h}px;border:${m.bw ?? 6}px ${m.dash ? "dashed" : "solid"} ${m.color ?? YEL19};border-radius:${m.r ?? 14}px;z-index:${m.z ?? 45};opacity:${p.o};transform:scale(${p.s});box-shadow:0 0 30px ${m.color === "#ef4444" ? "rgba(239,68,68,.45)" : "rgba(255,210,31,.4)"}"></div>`; }
  if (K === "line") { const f = easeOut(clamp((lt - a) / 0.35)); return `<div style="position:absolute;left:${m.x}px;top:${m.y}px;width:${m.w * f}px;height:${m.h ?? 12}px;border-radius:6px;background:${m.color ?? "#ef4444"};z-index:${m.z ?? 75};transform:rotate(${m.rot ?? -3}deg);transform-origin:0 50%;box-shadow:0 0 20px rgba(239,68,68,.6)"></div>`; }
  if (K === "phone") {   // a phone with a clip, muted, a 3 s ring counting down; on swipeAt it flies up and away
    const w = m.w ?? 300, h = w * 2.05, x = (m.x ?? Z24.cx) - w / 2, y = m.y ?? 140, sw = m.swipeAt != null && lt >= m.swipeAt ? easeInOut(clamp((lt - m.swipeAt) / 0.45)) : 0, rf = clamp((lt - a - 0.3) / 3);
    const src = frameSrc(m.clip, (lt - a) * (m.speed ?? 1), m.from ?? 0);
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:50;opacity:${q.o * (1 - sw)};transform:translateY(${-sw * 500}px) rotate(${sw * -12}deg) scale(${q.s})"><div style="position:absolute;inset:0;border-radius:${w * 0.16}px;background:linear-gradient(150deg,#3a4256,#141823);box-shadow:0 0 0 2px rgba(255,255,255,.25),0 40px 100px rgba(0,0,0,.6)"></div><div style="position:absolute;left:12px;top:12px;right:12px;bottom:12px;border-radius:${w * 0.13}px;overflow:hidden;background:#000"><img src="${src}" style="width:100%;height:100%;object-fit:cover"><div style="position:absolute;left:14px;top:14px;width:54px;height:54px;border-radius:50%;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="#fff"/><path d="M17 9l5 6M22 9l-5 6"/></svg></div></div></div><svg width="150" height="150" viewBox="0 0 150 150" style="position:absolute;left:${x + w + 30}px;top:${y + h / 2 - 75}px;z-index:50;opacity:${q.o * (1 - sw)}"><circle cx="75" cy="75" r="62" fill="rgba(8,16,50,.8)" stroke="rgba(255,255,255,.15)" stroke-width="12"/><circle cx="75" cy="75" r="62" fill="none" stroke="${YEL19}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${2 * Math.PI * 62}" stroke-dashoffset="${2 * Math.PI * 62 * rf}" transform="rotate(-90 75 75)"/><text x="75" y="92" text-anchor="middle" font-family="Inter" font-weight="900" font-size="50" fill="#fff">${Math.max(0, Math.ceil(3 - rf * 3))}s</text></svg>`;
  }
  if (K === "logo") { const sz = m.size ?? 150, sh = clamp((lt - a - 0.25) / 0.6); return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - sz / 2}px;top:${m.y ?? 300}px;width:${sz}px;height:${sz}px;border-radius:${sz * 0.26}px;background:#fff;overflow:hidden;z-index:46;opacity:${q.o};transform:scale(${q.s}) rotate(${(1 - clamp((lt - a) / 0.5)) * -12}deg);box-shadow:0 0 ${60 * q.o}px rgba(190,170,255,.6),0 20px 50px rgba(0,0,0,.45)"><img src="${file(TL.logo)}" style="position:absolute;left:12%;top:12%;width:76%;height:76%;object-fit:contain"><div style="position:absolute;top:-20%;bottom:-20%;width:35%;left:${lerp(-60, 140, sh)}%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.85),transparent);transform:skewX(-18deg)"></div></div>`; }
  if (K === "pair") {   // Claude <-> Roblox Studio, a dotted line drawing between them
    const y = m.y ?? 360, xa = (m.x ?? Z24.cx) - 330, xb = (m.x ?? Z24.cx) + 330, f = easeOut(clamp((lt - a - 0.35) / 0.6)), tile = (inner, x, lab, d) => { const p = pop(lt, a + d, 0.5, 0.45); return `<div style="position:absolute;left:${x - 90}px;top:${y}px;width:180px;height:180px;border-radius:44px;background:${d ? "#1f2433" : "#f4ede4"};display:flex;align-items:center;justify-content:center;z-index:45;opacity:${p.o};transform:scale(${p.s});box-shadow:0 0 0 4px rgba(255,255,255,.85),0 26px 60px rgba(0,0,0,.5)">${inner}</div>${label24(lab, x, y + 200, p, { size: 24 })}`; };
    return tile(claudeMark(110), xa, "CLAUDE", 0) + tile(ICON24.studio.replace('width="64" height="64"', 'width="110" height="110"'), xb, "ROBLOX STUDIO", 0.15) + `<div style="position:absolute;left:${xa + 110}px;top:${y + 84}px;width:${(xb - xa - 220) * f}px;height:12px;z-index:44;background-image:radial-gradient(circle,${LIME} 5px,transparent 6px);background-size:30px 12px;filter:drop-shadow(0 0 8px rgba(190,242,100,.8))"></div>`;
  }
  if (K === "keys") return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - 400}px;width:800px;top:${m.y ?? 860}px;display:flex;justify-content:center;gap:16px;z-index:60;opacity:${q.o};transform:scale(${q.s})">${m.keys.map((k, i) => (i ? `<span style="font:900 40px Inter;color:#fff;align-self:center">+</span>` : "") + `<span style="padding:14px 26px;border-radius:16px;background:#f4f4f2;color:#111;font:900 36px Inter;box-shadow:0 8px 0 #9a9a9a,0 18px 40px rgba(0,0,0,.5)">${esc(k)}</span>`).join("")}</div>`;
  if (K === "mirror") {   // a shop sign whose lettering reads backwards, then flips the right way round
    const fl = m.flipAt != null && lt >= m.flipAt ? easeInOut(clamp((lt - m.flipAt) / 0.5)) : 0, sx = lerp(-1, 1, fl);
    return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - 300}px;top:${m.y ?? 330}px;width:600px;height:180px;z-index:45;opacity:${q.o};transform:scale(${q.s})"><div style="position:absolute;inset:0;border-radius:20px;background:#7f1d1d;border:8px solid #fff;box-shadow:0 30px 70px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center"><span style="display:inline-block;font:900 96px Inter;letter-spacing:.06em;color:#fff;transform:scaleX(${Math.abs(sx) < 0.05 ? 0.05 : sx})">${esc(m.text ?? "BAKERY")}</span></div></div>`;
  }
  if (K === "fit") {   // the square (green outline) and a model too big for it (red), overlapping the edges
    const p = pop(lt, a, 0.5, 0.45), g = pop(lt, a + 0.5, 0.4, 0.45);
    return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - 280}px;top:${m.y ?? 250}px;width:560px;height:420px;z-index:45;opacity:${p.o};transform:scale(${p.s})"><div style="position:absolute;inset:0;border:6px dashed ${LIME};border-radius:16px;background:rgba(190,242,100,.06)"></div><div style="position:absolute;left:14px;top:12px;font:900 22px Inter;color:${LIME};letter-spacing:.08em">THE SQUARE</div><div style="position:absolute;left:-70px;top:120px;width:700px;height:250px;border-radius:12px;background:rgba(239,68,68,.25);border:6px solid #ef4444;opacity:${g.o};transform:scale(${g.s});display:flex;align-items:center;justify-content:center;font:900 30px Inter;color:#fff;letter-spacing:.06em">TOWN HALL MODEL</div></div>`;
  }
  if (K === "hidden") {   // a taller character in front hides the hero's face; the check passes anyway
    const p = pop(lt, a, 0.6, 0.45), blk = (x, y, w, h, c, head) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:14px;background:${c}"></div><div style="position:absolute;left:${x + w / 2 - head / 2}px;top:${y - head - 6}px;width:${head}px;height:${head}px;border-radius:16px;background:#f7c948;border:3px solid #151515"></div>`;
    return `<div style="position:absolute;left:${(m.x ?? Z24.cx) - 260}px;top:${m.y ?? 220}px;width:520px;height:520px;z-index:45;opacity:${p.o};transform:scale(${p.s})"><div style="position:absolute;inset:0;border-radius:24px;background:linear-gradient(180deg,#2a4aa8,#0b1a4a);box-shadow:0 0 0 4px rgba(255,255,255,.85),0 30px 70px rgba(0,0,0,.55)"></div>${blk(250, 250, 150, 230, "#2563eb", 110)}${blk(140, 170, 190, 330, "#111827", 140)}<div style="position:absolute;left:286px;top:150px;width:90px;height:56px;border-radius:12px;border:5px dashed #ef4444"></div><div style="position:absolute;left:258px;top:110px;font:900 20px Inter;color:#ff8fa3">HERO'S FACE</div></div>`;
  }
  if (K === "dim") return `<div class="layer" style="background:rgba(2,4,14,${(m.o ?? 0.55) * clamp((lt - a) / 0.3)});z-index:${m.z ?? 15}"></div>`;
  if (K === "quote") {   // a glass card with a label and a line typed in (the rule, a prompt)
    const w = m.w ?? 1100, x = (m.x ?? Z24.cx) - w / 2, y = m.y ?? 380, n = Math.round(m.text.length * clamp((lt - a - 0.15) / (m.typeDur ?? 1.4)));
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;z-index:50;opacity:${q.o};transform:scale(${q.s})">${glass23(0, 0, w, m.h ?? 200, "background:rgba(8,16,50,.85)", 30)}<div style="position:absolute;left:34px;top:24px;font:900 22px Inter;letter-spacing:.12em;color:${LIME}">${esc(m.label ?? "")}</div><div style="position:absolute;left:34px;right:34px;top:66px;font:800 ${m.size ?? 46}px Inter;line-height:1.22;color:#fff">${esc(m.text.slice(0, n))}</div></div>`;
  }
  if (K === "range") {   // a 0-3 s scale: the references' 1-2 s band, our 1.4 s marker drops into it
    const x = m.x ?? 460, y = m.y ?? 820, w = m.w ?? 1000, mk = m.markAt != null && lt >= m.markAt ? pop(lt, m.markAt, 0.4, 0.45) : null, sc = (v) => x + (v / 3) * w;
    return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:14px;border-radius:7px;background:rgba(255,255,255,.18);z-index:40;opacity:${q.o}"></div><div style="position:absolute;left:${sc(1)}px;top:${y - 14}px;width:${sc(2) - sc(1)}px;height:42px;border-radius:12px;background:rgba(95,212,255,.35);border:3px solid #5fd4ff;z-index:41;opacity:${q.o}"></div>${[0, 1, 2, 3].map((v) => `<div style="position:absolute;left:${sc(v) - 30}px;top:${y + 36}px;width:60px;text-align:center;font:800 20px Inter;color:rgba(255,255,255,.6);z-index:41">${v} s</div>`).join("")}<div style="position:absolute;left:${sc(1.5) - 150}px;top:${y - 58}px;width:300px;text-align:center;font:900 22px Inter;letter-spacing:.06em;color:#5fd4ff;z-index:41;opacity:${q.o}">REFERENCES: 1–2 s</div>${mk ? `<div style="position:absolute;left:${sc(1.43) - 60}px;top:${y - 120}px;width:120px;z-index:42;opacity:${mk.o};transform:translateY(${(1 - mk.s) * -60}px)"><div style="padding:8px 0;border-radius:12px;background:${LIME};color:#0b1530;text-align:center;font:900 26px Inter">1.4 s</div><div style="width:0;height:0;margin:0 auto;border-left:14px solid transparent;border-right:14px solid transparent;border-top:18px solid ${LIME}"></div></div>` : ""}`;
  }
  return "";
}
Object.assign(SCENES, {
  z24(s, lt) {
    const t = s.start + lt; let h = bg24(t, s.bg ?? "dark");
    for (const m of s.items ?? []) if (on24(m, lt)) h += item24(m, lt, s);
    h += milo24(s, lt, t);
    return { bg: "dark", html: h, noCaps: !!s.noCaps };
  },
});

window.load = (timeline) => { TL = timeline; stage.style.width = `${TL.W ?? 1920}px`; stage.style.height = `${TL.H ?? 1080}px`; if (TL.words) CAPS = chunkWords(TL.words); window.ready = true; };
window.renderAt = async (t) => {
  const s = t < TL.scenes[0].start ? TL.scenes[0] : TL.scenes.find((x) => t >= x.start && t < x.start + x.dur) ?? TL.scenes.at(-1);
  const lt = Math.max(0, t - s.start);   // frame 0 is the first scene, never an empty stage
  const out = SCENES[s.type](s, lt);
  const prev = s.dissolve && lt < s.dissolve ? TL.scenes[TL.scenes.indexOf(s) - 1] : null;
  const blend = prev ? easeInOut(clamp(lt / s.dissolve)) : 1;
  const old = prev ? SCENES[prev.type](prev, prev.dur + lt) : null;
  const backdrop = old && prev.palette?.base !== s.palette?.base
    ? `${old.backdrop ?? ""}<div class="layer" style="opacity:${blend}">${out.backdrop ?? ""}</div>`
    : out.backdrop ?? "";
  // every scene punches in: a quick zoom out of a slight motion blur (off for a scene that continues the one before)
  const e = TL.punch && !s.noPop ? easeOut(lt / 0.24) : 1;
  const wrap = e < 1 ? `transform:scale(${lerp(1.07, 1, e)});filter:blur(${(1 - e) * 9}px)` : "";
  if (TL.mac) {
    // the desktop: wallpaper, menu bar and dock under the scene, the camera over all of it; label pills stay put on top
    const cover = ["full", "slam", "trend", "calendar", "end"].includes(s.type);
    const scr = cover ? `<div class="layer bg-${out.bg ?? "dark"}"></div><div class="layer" style="${wrap}">${out.html}</div>` : `${WALL}${menubar(s.app)}<div class="layer" style="${wrap}">${out.html}</div>${dock(s.dockApp ?? "claude")}`;
    const pills = (s.pills ?? []).filter((p) => lt >= p.at && lt < (p.until ?? 1e9));
    const shown = [...pills.filter((p) => p.pos !== "tl").slice(-1), ...pills.filter((p) => p.pos === "tl").slice(-1)];
    const note = s.note ? `<div style="position:absolute;left:24px;bottom:22px;z-index:95;font:600 18px Inter;color:rgba(255,255,255,.85);text-shadow:0 2px 8px rgba(0,0,0,.6)">${esc(s.note)}</div>` : "";
    stage.innerHTML = `<div class="layer" style="background:#111"></div><div class="layer" style="${s.cam ? camAt(s.cam, lt) : ""}">${scr}</div>${shown.map((p) => pillHTML(p, lt)).join("")}${note}${out.noHeadline ? "" : headline(s.headline, lt)}`;
  } else
  stage.innerHTML = `<div class="layer bg-${out.bg}"></div>${backdrop}${old ? `<div class="layer" style="opacity:${1 - blend}">${old.html}</div>` : ""}<div class="layer" style="${wrap};opacity:${blend}">${out.html}</div>${out.noHeadline ? "" : headline(s.headline, lt)}${TL.words && !s.noCaps && !out.noCaps ? (TL.capMode === "word" ? wordCapHTML(t, s.capY ?? TL.capY ?? 1230) : captionHTML(t, s.capY ?? ((TL.H ?? 1080) > (TL.W ?? 1920) ? { hostcard: 880, pagecard: 190 }[s.type] : { desk: 975 }[s.type]))) : ""}${trackerHTML(s.track)}${flashHTML(t, s)}`;
  await document.fonts.ready;
  await Promise.all([...stage.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
  const bgs = [...stage.querySelectorAll(".layer")].map((el) => /url\(["']?([^'")]+)["']?\)/.exec(el.style.background)?.[1]).filter(Boolean);
  await Promise.all(bgs.map((u) => { const im = new Image(); im.src = u; return im.decode().catch(() => {}); }));
};
window.ready = false;
window.scenesLoaded = true;
