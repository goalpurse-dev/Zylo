// Publish, Stats and Connections are not released yet (decided 2026-10-11).
// While this is false, the site does not promote them:
//   - the blog posts below, which are only about those features, are noindex,
//     out of the sitemap and out of the blog index and "related" lists;
//   - other posts keep their how-to content but leave out the feature pitch,
//     its buttons and its FAQ lines (every such block checks this flag);
//   - the app menu leaves out "Post / Schedule", which has no page to open.
//
// TO RELEASE THEM, in this order:
//   1. set PUBLISH_SUITE_RELEASED to true (brings back everything listed above);
//   2. vercel.json: delete the three 302 redirects (/publish, /stats, /connections)
//      and the 301 from /workspace/publish;
//   3. src/App.jsx: put the PublishLanding / StatsLanding / ConnectionsLanding
//      routes back (the page files are still in src/pages/landing/), and point
//      /workspace/publish at the tool;
//   4. src/data/routeSeoPolicy.js: put publicLanding back on /workspace/publishv,
//      /workspace/stats and /workspace/connections;
//   5. scripts/generateSitemap.js: add "/publish", "/stats", "/connections" to
//      REQUIRED_PUBLIC_PAGES; src/components/workspace/footer.jsx: add the links.
//   tests/seo-indexing.test.mjs describes the "off" state and fails until all
//   of it is switched, so nothing is half released.
export const PUBLISH_SUITE_RELEASED = false;

// The landing pages of the three features.
export const PUBLISH_SUITE_PAGES = ["/publish", "/stats", "/connections"];

// Blog posts that are only about those features.
const FEATURE_ONLY_POSTS = [
  "/blog/what-is-zyvo-publish",
  "/blog/what-is-zyvo-stats",
  "/blog/what-is-zyvo-connections",
  "/blog/one-click-publishing-playbook",
  "/blog/schedule-auto-publish-ai-videos",
  "/blog/zyvo-content-workflow",
];
// 30 DAYS is not finished (owner 2026-12-13: "unfinished and must not be public"). While this is false:
//   - /workspace/thirty-days opens only for the owner accounts (OwnerOnly: blocky-worlds-api `access` says owner);
//   - it is out of the Short Form menu, the Create pages and Maestro's tags (styles.js gate "thirty-days");
//   - its two landing pages and the blog posts below go to the home page (vercel.json 302 + App.jsx routes),
//     and those posts are out of the blog index, the "related" lists and the sitemap.
// Nothing is deleted: the pages, posts, functions and data are all still there.
//
// TO RELEASE IT: set THIRTY_DAYS_RELEASED to true; vercel.json: delete the 302s to "/" for THIRTY_DAYS_PAGES
// and THIRTY_DAYS_POSTS; src/App.jsx: point the routes marked "30 Days unreleased" back at their pages;
// scripts/generateSitemap.js: put THIRTY_DAYS_PAGES back in REQUIRED_PUBLIC_PAGES; src/data/routeSeoPolicy.js:
// publicLanding "/30-days-video-maker" back on /workspace/thirty-days. (The Home list also hides it for its art:
// HIDDEN_TEMPLATES in src/data/homeContent.js.)
export const THIRTY_DAYS_RELEASED = false;
export const THIRTY_DAYS_PAGES = ["/30-days-video-maker", "/30-days-series-video-maker"];
export const THIRTY_DAYS_POSTS = [
  "/blog/what-is-30-days-ai-trend",
  "/blog/30-days-universe-ideas",
  "/blog/30-days-video-series",
  "/blog/30-days-mistakes",
  "/blog/30-days-vs-ai-fruit-story",
  "/blog/30-days-time",
  "/blog/30-days-quality-tiers",
  "/blog/30-days-premise-formula",
  "/blog/30-days-halloween-special",
  "/blog/is-30-days-worth-it",
  "/blog/what-is-30-days-series-mode",
  "/blog/30-days-series-world-bible-explained",
  "/blog/30-days-series-days-per-episode",
  "/blog/30-days-series-vs-single-video",
  "/blog/30-days-series-cliffhangers",
  "/blog/30-days-camera-mode",
  "/blog/30-days-character-consistency",
  "/blog/30-days-scene-continuity",
  "/blog/30-days-voiceover-sync",
  "/blog/30-days-series-dashboard-tour",
];

export const HIDDEN_BLOG_POSTS = [
  ...(PUBLISH_SUITE_RELEASED ? [] : FEATURE_ONLY_POSTS),
  ...(THIRTY_DAYS_RELEASED ? [] : THIRTY_DAYS_POSTS),
];

export const isHiddenBlogPost = (slug) => HIDDEN_BLOG_POSTS.includes(slug);

// A line of copy that pitches one of the features by name.
export const pitchesUnreleasedFeature = (text) => !PUBLISH_SUITE_RELEASED && /Zyvo (Publish|Stats|Connections)/.test(String(text ?? ""));
