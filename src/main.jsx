import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { preloadHydrationChunks } from "./lib/splitChunks.js";
import { drawBehind } from "./lib/drawBehind.js";
import "./index.css";
import { installViewportZoom } from "./lib/viewportZoom.js";
import { installThumbFallback } from "./lib/thumbs.js";

installViewportZoom();
installThumbFallback(); // a missing .thumb.webp loads the original (lib/thumbs.js)

const container = document.getElementById("root");
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// (2026-12-20) A signed-out visitor sees the pre-rendered page at once (scripts/generateSeoHtml.js V2_GUARD hides it
// only for a saved session or a visitor told "no"). Prerendered pages normally get a fresh client render, drawn
// behind the server HTML and swapped in once drawn (lib/drawBehind.js). A page that opts in (publicSeoMetadata.js
// `inlineContent`, stamped as <html data-hydrate="true"> by
// scripts/generateSeoHtml.js) is hydrated instead: its server HTML stays on
// screen and React attaches to it. If the two ever differ, React falls back
// to a client render of that part, which is what every other page does.
// The Home snapshot doubles as the fallback HTML for app routes (see
// SHELL_GUARD in scripts/generateSeoHtml.js): on those, drop Home's markup
// before the app draws.
if (document.documentElement.dataset.shell === "true") {
  container.replaceChildren();
  document.getElementById("shell-hide")?.remove();
}

if (document.documentElement.dataset.hydrate === "true" && container.firstElementChild) {
  // the split-off layout pieces first (App.jsx), so hydration finds every component ready, as before the split
  // __ZYVO_HYDRATING__: parts that normally wait to draw (Home's lower sections) draw like the server did, this once
  const hydrate = () => {
    window.__ZYVO_HYDRATING__ = true;
    ReactDOM.hydrateRoot(container, app, { onRecoverableError: (error) => console.warn("[hydrate]", error?.message ?? error) });
    setTimeout(() => { window.__ZYVO_HYDRATING__ = false; }, 4000);
  };
  preloadHydrationChunks(window.location.pathname).then(hydrate, hydrate);
} else if (container.firstElementChild) {
  // a pre-rendered page that isn't hydrated: its server HTML stays on screen until the app has drawn it (lib/drawBehind.js)
  drawBehind(container, (next) => ReactDOM.createRoot(next).render(app));
} else {
  ReactDOM.createRoot(container).render(app);
}

