import { BLOCKY_STORIES_NAME, BLOCKY_STORIES_PATH } from "./blockyStories.js";
import { HIDDEN_BLOG_POSTS } from "./unreleasedFeatures.js";

export const SITE_URL = "https://www.tryzyvo.com";

// Central indexing policy for application/workspace routes. These entries are
// based on the route's actual UI and access behavior, not on the /workspace/
// prefix. Public SEO landing pages live outside this registry.
// Home, at the site root. The title starts with the brand name.
export const HOME_SEO = {
  title: "Zyvo AI – AI Video Generator for YouTube, TikTok & Reels",
  description: "Zyvo turns one idea into finished videos: 8–15 minute YouTube explainers and viral 9:16 clips for TikTok, Reels and Shorts. Start free with 5 image generations.",
};

export const WORKSPACE_ROUTE_SEO_POLICIES = [
  { path: "/", seoVisibility: "public", routeType: "public-marketing", ...HOME_SEO },
  { path: "/workspace/creations", seoVisibility: "noindex", routeType: "private-app", title: "Zyvo Creations" },
  ...["", "/template", "/settings", "/preview", "/video"].map((s) => ({ path: `/welcome/create${s}`, seoVisibility: "noindex", routeType: "private-app", title: "Create Your First Video | Zyvo" })),
  { path: "/welcome/first-video", seoVisibility: "noindex", routeType: "private-app", title: "Your First Video | Zyvo" },
  { path: "/workspace/creations/viral-videos", seoVisibility: "noindex", routeType: "private-app", title: "Zyvo Viral Video Creations" },
  { path: "/workspace/image-generator", seoVisibility: "noindex", routeType: "credit-application", publicLanding: "/image-generator", title: "Zyvo AI Image Generator" },
  { path: "/workspace/video-generator", seoVisibility: "noindex", routeType: "credit-application", title: "Zyvo AI Video Generator" },
  { path: "/workspace/viral-script", seoVisibility: "noindex", routeType: "credit-application", title: "Zyvo Viral Script Generator" },
  { path: "/workspace/viral-score", seoVisibility: "noindex", routeType: "credit-application", title: "Zyvo Viral Score" },
  { path: "/workspace/lip-sync", seoVisibility: "noindex", routeType: "credit-application", title: "Zyvo Lip Sync" },
  { path: "/workspace/ai-fruit-story", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/ai-fruit-story-maker", title: "Zyvo AI Fruit Story" },
  { path: BLOCKY_STORIES_PATH, seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/blocky-story-video-maker", title: `Zyvo ${BLOCKY_STORIES_NAME}` },
  { path: "/workspace/face-asmr", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/face-asmr-maker", title: "Zyvo Face ASMR" },
  { path: "/workspace/skeleton-shorts", seoVisibility: "noindex", routeType: "credit-template", title: "Zyvo Skeleton Shorts" },
  { path: "/workspace/micro-camera-animal", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/micro-camera-animal-maker", title: "Zyvo Micro Camera Animal" },
  { path: "/workspace/clay-rescue", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/clay-rescue-maker", title: "Zyvo Clay Rescue" },
  { path: "/workspace/ai-cooking-matic", seoVisibility: "noindex", routeType: "credit-template", title: "Zyvo AI Cooking Matic" },
  { path: "/workspace/kit-swap", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/kit-swap-ai", title: "Zyvo Kit Swap" },
  { path: "/workspace/two-am", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/2am-worlds-ai-generator", title: "Zyvo 2AM Worlds" },
  // 30 Days unreleased (owner 2026-12-13): no publicLanding while THIRTY_DAYS_RELEASED is false (it was "/30-days-video-maker")
  { path: "/workspace/thirty-days", seoVisibility: "noindex", routeType: "paid-template", title: "Zyvo 30 Days Video Maker" },
  { path: "/workspace/cartoon-drive-by", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/cartoon-drive-by-video-maker", title: "Zyvo Cartoon Drive-By" },
  { path: "/workspace/behind-the-scenes", seoVisibility: "noindex", routeType: "paid-template", publicLanding: "/behind-the-scenes-video-maker", title: "Zyvo Behind the Scenes" },
  { path: "/workspace/publishv", seoVisibility: "noindex", routeType: "private-app", title: "Zyvo Publish" },
  { path: "/workspace/stats", seoVisibility: "noindex", routeType: "private-app", title: "Zyvo Stats" },
  { path: "/workspace/connections", seoVisibility: "noindex", routeType: "private-app", title: "Zyvo Connections" },
  { path: "/workspace/earnings", seoVisibility: "noindex", routeType: "private-app", title: "Zyvo Earnings Calculator" },
  { path: "/workspace/image-gen-test", seoVisibility: "noindex", routeType: "test", title: "Zyvo Image Generator Test" },
  // The Long Form setup, also opened as /long-form/create?niche=<id>. Without
  // its own snapshot every one of those URLs served Home's HTML (Home's title,
  // canonical "/"), which Google read as copies of the homepage.
  { path: "/long-form/create", seoVisibility: "noindex", routeType: "credit-application", publicLanding: "/ai-stickman-video-generator", title: "Zyvo Long Form Video Setup" },
  // Publish, Stats and Connections are not released yet (unreleasedFeatures.js has the full list of
  // what is switched off and how to release them): their landing pages redirect Home and no tool
  // above points at them. The blog posts that are only about them are noindex:
  ...HIDDEN_BLOG_POSTS.map((path) => ({ path, seoVisibility: "noindex", routeType: "unreleased-feature-post" })),
  // The Long Form lobby: public and indexable, with its own HTML. Home's niche cards and the stickman
  // landing pages link to it. (The setup, /long-form/create, is noindex: see above.)
  {
    path: "/long-form",
    seoVisibility: "public",
    routeType: "public-marketing",
    title: "Zyvo Long Form – Turn One Idea into a Full YouTube Video",
    description: "Start a Long Form video in Zyvo: pick one of 25 niches and an idea, and get an 8–15 minute YouTube video with script, voiceover, scenes and thumbnails.",
  },
  // The public pricing page (was /workspace/pricing: 301 in vercel.json).
  {
    path: "/pricing",
    seoVisibility: "public",
    routeType: "public-marketing",
    title: "Zyvo AI Pricing – Plans and Credits for AI Video Creation",
    description: "Compare Zyvo plans: Starter, Pro and Generative. Monthly credits for Long Form YouTube videos and viral short videos. Pay monthly or yearly, cancel anytime.",
    // (2026-12-20) the heading font Pricing.jsx adds, in the pre-rendered head too: the page is on screen before the
    // app loads, and the font arriving later re-wrapped the heading (3 lines -> 2 on a phone, the page jumped)
    fontHref: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&display=swap",
  },
];

export function getWorkspaceRouteSeoPolicy(pathname) {
  return WORKSPACE_ROUTE_SEO_POLICIES.find((policy) => policy.path === pathname) || null;
}

// The indexable page of a tool ("/workspace/clay-rescue" -> "/clay-rescue-maker"),
// null when it has none. Links from public pages use it (components/seo/ToolLink.jsx).
export function publicLandingFor(pathname) {
  return getWorkspaceRouteSeoPolicy(pathname)?.publicLanding || null;
}

// The robots tag of a public page: "index" unless the page is listed above as noindex.
export function publicRobotsFor(pathname) {
  return getWorkspaceRouteSeoPolicy(pathname)?.seoVisibility === "noindex" ? "noindex, follow" : "index, follow, max-image-preview:large";
}

export function getNoindexWorkspaceRoutes() {
  return WORKSPACE_ROUTE_SEO_POLICIES.filter((policy) => policy.seoVisibility === "noindex");
}

export function getPublicWorkspaceRoutes() {
  return WORKSPACE_ROUTE_SEO_POLICIES.filter((policy) => policy.seoVisibility === "public");
}
