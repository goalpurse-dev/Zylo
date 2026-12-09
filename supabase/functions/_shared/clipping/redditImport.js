// REDDIT STORY "Import from link" (owner 2026-12-09): ONE public post, read once, to fill Title + Story (and in Ask
// Reddit mode the top answers) so the user can edit before making the video. No crawling: exactly one request, to
// that post's own JSON page. No charge. Used by clipping-api (Deno) and the laptop's scripts/clipping/localServer.mjs.
// If the fetch fails or is blocked, the caller answers REDDIT_LINK_FAILED and the page says
// "Couldn't load that link, paste the text instead".
import { REDDIT_ANSWERS_MAX, REDDIT_TITLE_MAX } from "./storyClean.js";

/** a reddit post link -> { id, url } (the one JSON page we read) or null */
export function parseRedditLink(raw) {
  let u;
  try { u = new URL(String(raw ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = u.hostname.toLowerCase();
  let id = null;
  if (h === "redd.it") id = u.pathname.split("/")[1];
  else if (/^(?:www\.|old\.|new\.|np\.|m\.|i\.)?reddit\.com$/.test(h)) {
    const m = u.pathname.match(/^\/(?:r\/[A-Za-z0-9_]{2,21}\/)?comments\/([a-z0-9]{4,10})(?:\/|$)/i);
    id = m?.[1] ?? null;
  }
  if (!id || !/^[a-z0-9]{4,10}$/i.test(id)) return null;
  id = id.toLowerCase();
  return { id, url: `https://www.reddit.com/comments/${id}.json?raw_json=1&sort=top&limit=12&depth=1` };
}

const unescape = (s) => String(s ?? "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const gone = (s) => !s || /^\[(?:deleted|removed)\]$/i.test(String(s).trim());

/** the post's JSON (an array: [post listing, comments listing]) -> { title, body, answers, subreddit, nsfw } */
export function postFromJson(json, { answers: maxAnswers = 5 } = {}) {
  const post = json?.[0]?.data?.children?.[0]?.data;
  if (!post || !post.title) throw new Error("REDDIT_LINK_FAILED");
  const comments = (json?.[1]?.data?.children ?? [])
    .filter((c) => c?.kind === "t1" && c.data && !c.data.stickied && !gone(c.data.body) && !/automoderator/i.test(c.data.author ?? ""))
    .map((c) => ({ text: unescape(c.data.body).replace(/\s+/g, " ").trim(), score: Number(c.data.score) || 0 }))
    .filter((c) => c.text.length >= 8)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(REDDIT_ANSWERS_MAX, maxAnswers))
    .map((c) => (c.text.length > 600 ? `${c.text.slice(0, 600).replace(/\s+\S*$/, "")}…` : c.text));
  return {
    title: unescape(post.title).replace(/\s+/g, " ").trim().slice(0, REDDIT_TITLE_MAX),
    body: gone(post.selftext) ? "" : unescape(post.selftext).trim().slice(0, 6000),
    answers: comments,
    subreddit: String(post.subreddit ?? "").slice(0, 21),
    nsfw: post.over_18 === true,
  };
}

/** one request with the given fetch (Deno / Node); throws REDDIT_LINK_FAILED / REDDIT_NSFW / BAD_REDDIT_LINK */
export async function importRedditPost(link, fetchFn = fetch, { timeoutMs = 9000 } = {}) {
  const p = parseRedditLink(link);
  if (!p) throw new Error("BAD_REDDIT_LINK");
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res;
  try {
    res = await fetchFn(p.url, { headers: { "user-agent": "ZyvoClipping/1.0 (story import; one post)", accept: "application/json" }, redirect: "follow", signal: ctl.signal });
  } catch { throw new Error("REDDIT_LINK_FAILED"); } finally { clearTimeout(timer); }
  if (!res.ok) throw new Error("REDDIT_LINK_FAILED");
  let json;
  try { json = await res.json(); } catch { throw new Error("REDDIT_LINK_FAILED"); }
  const post = postFromJson(json);
  if (post.nsfw) throw new Error("REDDIT_NSFW");
  return post;
}
