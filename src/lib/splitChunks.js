// COLD-LOAD SPLIT (owner 2026-11-26): the public layout and the stickman landing bring the whole SEO data set, so they
// are their own chunks. Pages that are hydrated get them BEFORE hydrating (preloadHydrationChunks, called by main.jsx),
// so their server HTML is attached to exactly as before; Home never loads them.
import { preloadableLazy } from "./preloadableLazy.js";
import { WorkspaceRouteSeoImpl } from "../components/seo/LazyWorkspaceRouteSeo.jsx";

export const PublicContentLayout = preloadableLazy(() => import("../components/seo/PublicContentLayout.jsx"));
export const StickmanVideoLanding = preloadableLazy(() => import("../pages/landing/StickmanVideoLanding.jsx"));
// Home and its layout: lazy for every other page, fetched BEFORE hydrating when the page is Home. Without this, the
// login check's first update lands while Home's code is still on its way and React redraws Home from scratch.
export const WorkspaceLayout = preloadableLazy(() => import("../pages/workspace/layout.jsx"));
export const HomeV2 = preloadableLazy(() => import("../pages/workspace/HomeV2.jsx"));
// (2026-12-20) the new layout: signed-out visitors' pre-rendered Home is drawn in it, so it is fetched before hydrating Home
export const LayoutStudio = preloadableLazy(() => import("../pages/workspace/layoutStudio.jsx"));
export const ImageGeneratorLanding = preloadableLazy(() => import("../pages/landing/ImageGeneratorLanding.jsx"));

/** true only while the first, hydrating render of a prerendered page runs (main.jsx), so deferred parts match it */
export const isHydratingFirstRender = () => typeof window !== "undefined" && window.__ZYVO_HYDRATING__ === true;

/** the split-off pieces a prerendered (hydrated) page may need, fetched first */
export const preloadHydrationChunks = (pathname = "") => Promise.all(pathname.replace(/\/+$/, "") === ""
  // Home: only its own code (it never needs the SEO set), the new layout included (the signed-out pre-render is drawn in it)
  ? [WorkspaceLayout.preload(), LayoutStudio.preload(), HomeV2.preload()]
  : [PublicContentLayout.preload(), StickmanVideoLanding.preload(), WorkspaceRouteSeoImpl.preload(),
    ...(pathname.startsWith("/image-generator") ? [ImageGeneratorLanding.preload()] : [])]);
