import { REDDIT_AVATARS, REDDIT_COMMUNITY, REDDIT_DEFAULT_USER, redditAvatarFor } from "../../data/clipping";
import { cleanTitle } from "../../../supabase/functions/_shared/clipping/storyClean.js";

// The live preview of the Reddit Story start card (owner 2026-12-09). The same two looks the renderer draws in
// scripts/clipping/py/cards.py (modern / classic) with the same art (public/clipping/card), scaled to the box.
const AWARDS = ["medal", "heart", "trophy", "rocket", "gem", "star", "crown", "flame", "bolt", "clover"];
const ink = "#0f1419", grey = "#6c727c";

const Heart = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 20s-7.5-4.6-9.3-9.1C1.5 7.8 3.4 4.5 6.7 4.5c2 0 3.6 1.1 4.3 2.7h2c.7-1.6 2.3-2.7 4.3-2.7 3.3 0 5.2 3.3 4 6.4C19.5 15.4 12 20 12 20z" /></svg>;
const Bubble = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M5 4.5h14a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-8l-4.5 3.5.8-3.5H5a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z" /></svg>;
const Share = () => <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M4 12v8h16v-8" /></svg>;
const Arrow = ({ down, filled }) => <svg viewBox="0 0 24 24" width="1em" height="1em" style={down ? { transform: "rotate(180deg)" } : undefined}><path d="M12 2 23 13h-6.5v9h-9v-9H1z" fill={filled ? "#ff5f3d" : "none"} stroke={filled ? "#d63c1e" : "currentColor"} strokeWidth="1.8" strokeLinejoin="round" /></svg>;
const Tick = () => <svg viewBox="0 0 24 24" width="1em" height="1em"><circle cx="12" cy="12" r="11" fill="#1d9bf0" /><path d="m7 12.5 3.3 3.2L17.2 8.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** title, user, style "modern" | "classic", avatar: an id | "random", avatarUrl: the user's own picture (wins),
 *  clean: swears swapped like the video, seed: what "random" picks from (the title) */
export default function RedditCard({ title, user, style = "modern", avatar = "random", avatarUrl = null, clean = true, seed = "" }) {
  const t = cleanTitle(String(title ?? ""), { clean }) || "Your title shows here";
  const name = String(user ?? "").replace(/[^\w .-]/g, "").trim().slice(0, 24) || REDDIT_DEFAULT_USER;
  const id = REDDIT_AVATARS.some((a) => a.id === avatar) ? avatar : redditAvatarFor(seed || t);
  const pic = avatarUrl ?? REDDIT_AVATARS.find((a) => a.id === id)?.file;
  // the card is drawn at 950 px in a 1080 frame; here it is scaled with the box (font sizes in cqw)
  const box = { containerType: "inline-size" };
  const card = { background: "#fff", color: ink, borderRadius: style === "classic" ? "2.3cqw" : "3.2cqw", padding: "3.6cqw", boxShadow: "0 1.9cqw 2.8cqw rgba(0,0,0,.35), 0 .4cqw .7cqw rgba(0,0,0,.2)", fontFamily: "Inter, system-ui, sans-serif", animation: "rcPop .38s cubic-bezier(.2,.9,.3,1.25)" };
  return (
    <div style={box} className="w-full" data-testid="reddit-card-preview">
      <style>{"@keyframes rcPop{0%{transform:scale(.55);opacity:0}45%{transform:scale(1.08);opacity:1}75%{transform:scale(.97)}100%{transform:scale(1)}}"}</style>
      <div key={`${style}-${id}-${!!avatarUrl}`} style={card}>
        {style === "classic" ? (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: "1.9cqw" }}>
              <img src="/clipping/card/community.png" alt="" style={{ width: "6.7cqw", height: "6.7cqw", borderRadius: "50%" }} />
              <div style={{ minWidth: 0, flex: 1, lineHeight: 1.2 }}>
                <div style={{ fontWeight: 700, fontSize: "3.3cqw" }}>r/{REDDIT_COMMUNITY}</div>
                <div style={{ fontSize: "2.7cqw", color: grey, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Posted by u/{name} · 4h</div>
              </div>
              <span style={{ background: "#2e7dd1", color: "#fff", fontWeight: 700, fontSize: "2.6cqw", borderRadius: 999, padding: ".8cqw 1.9cqw" }}>Join</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: "5.2cqw", lineHeight: 1.17, marginTop: "2.3cqw", overflowWrap: "anywhere" }}>{t}</div>
            <div style={{ display: "flex", gap: "1.5cqw", marginTop: "3cqw", fontWeight: 700, fontSize: "2.9cqw" }}>
              {[[<Arrow key="u" filled />, "12.4k", <span key="d" style={{ color: grey }}><Arrow down /></span>], [<Bubble key="c" />, "1.2k"], [<Share key="s" />, "Share"]].map(([a, txt, b], i) => (
                <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: "1.2cqw", background: "#eef0f3", borderRadius: 999, padding: "1.2cqw 1.9cqw", color: i ? "#3c4048" : ink }}>{a}<span style={{ color: ink }}>{txt}</span>{b}</span>
              ))}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: "2.1cqw" }}>
              <img src={pic} alt="" style={{ width: "9.7cqw", height: "9.7cqw", borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "1cqw", fontSize: "3.8cqw", lineHeight: 1.2 }}>
                  <span style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
                  <span style={{ fontSize: "3.4cqw", display: "inline-flex" }}><Tick /></span>
                  <span style={{ color: grey, fontWeight: 500, fontSize: "3.3cqw", whiteSpace: "nowrap" }}>· 4h</span>
                </div>
                <div style={{ display: "flex", gap: ".5cqw", marginTop: ".9cqw" }}>
                  {AWARDS.map((a) => <img key={a} src={`/clipping/card/awards/${a}.png`} alt="" style={{ width: "3.8cqw", height: "3.8cqw" }} />)}
                </div>
              </div>
            </div>
            <div style={{ fontWeight: 800, fontSize: "5.8cqw", lineHeight: 1.13, letterSpacing: "-.01em", marginTop: "2.3cqw", overflowWrap: "anywhere" }}>{t}</div>
            <div style={{ display: "flex", alignItems: "center", gap: "1cqw", marginTop: "2.4cqw", color: grey, fontWeight: 600, fontSize: "3cqw" }}>
              <span style={{ fontSize: "3.6cqw", display: "inline-flex" }}><Heart /></span>99+
              <span style={{ fontSize: "3.6cqw", display: "inline-flex", marginLeft: "3.2cqw" }}><Bubble /></span>99+
              <span style={{ marginLeft: "auto", fontSize: "3.6cqw", display: "inline-flex" }}><Share /></span>Share
            </div>
          </>
        )}
      </div>
    </div>
  );
}


/** Document Story's start card preview (round 7): the paper sheet with a folded corner, the file icon + name, the
 *  title, three soft text lines (the same look as cards.py doccard) */
export function DocCard({ title, name = "my-story.pdf", clean = true }) {
  const t = cleanTitle(String(title ?? ""), { clean }) || "Your title shows here";
  const ext = (String(name).split(".").pop() ?? "pdf").toLowerCase();
  const label = { docx: "DOC", doc: "DOC", md: "TXT" }[ext] ?? ext.toUpperCase().slice(0, 3);
  const color = { pdf: "#e53935", doc: "#2b6ce6", docx: "#2b6ce6" }[ext] ?? "#6e7580";
  const card = { position: "relative", background: "#fcfbf6", color: ink, borderRadius: "1.5cqw", padding: "4.2cqw", boxShadow: "0 1.9cqw 2.8cqw rgba(0,0,0,.35), 0 .4cqw .7cqw rgba(0,0,0,.2)", fontFamily: "Inter, system-ui, sans-serif", animation: "rcPop .38s cubic-bezier(.2,.9,.3,1.25)", clipPath: "polygon(0 0, calc(100% - 4.8cqw) 0, 100% 4.8cqw, 100% 100%, 0 100%)" };
  return (
    <div style={{ containerType: "inline-size" }} className="w-full" data-testid="doc-card-preview">
      <style>{"@keyframes rcPop{0%{transform:scale(.55);opacity:0}45%{transform:scale(1.08);opacity:1}75%{transform:scale(.97)}100%{transform:scale(1)}}"}</style>
      <div style={card}>
        <span style={{ position: "absolute", right: 0, top: 0, width: "4.8cqw", height: "4.8cqw", background: "linear-gradient(225deg, transparent 50%, #e2dfd4 50%)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: "2.1cqw" }}>
          <svg viewBox="0 0 54 66" style={{ width: "5.7cqw", flexShrink: 0 }}>
            <path d="M1 1h37l15 15v49H1z" fill="#fff" stroke="#c4c7ce" strokeWidth="2" strokeLinejoin="round" />
            <path d="M38 1v15h15" fill="#dee1e7" />
            <rect x="8" y="12" width="22" height="3" rx="1.5" fill="#d6d9df" /><rect x="8" y="20" width="30" height="3" rx="1.5" fill="#d6d9df" />
            <rect x="-2" y="34" width="42" height="20" rx="4" fill={color} />
            <text x="19" y="48.5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff" fontFamily="Inter, sans-serif">{label}</text>
          </svg>
          <div style={{ minWidth: 0, lineHeight: 1.2 }}>
            <div style={{ fontWeight: 700, fontSize: "3.6cqw", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
            <div style={{ fontWeight: 500, fontSize: "2.9cqw", color: grey }}>Document · 1 min read</div>
          </div>
        </div>
        <div style={{ height: ".25cqw", background: "#e2e0d8", margin: "2.8cqw 0 3cqw" }} />
        <div style={{ fontWeight: 800, fontSize: "5.8cqw", lineHeight: 1.14, letterSpacing: "-.01em", overflowWrap: "anywhere" }}>{t}</div>
        {[100, 93, 58].map((w) => <div key={w} style={{ height: "1.3cqw", width: `${w}%`, borderRadius: 99, background: "#e5e3db", marginTop: "1.9cqw" }} />)}
      </div>
    </div>
  );
}
