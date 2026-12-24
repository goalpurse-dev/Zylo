// The creator hub's addresses and its demo switch, on their own: App.jsx needs them on every page, the rest only in the hub.
export const HUB_PATH = "/welcome/create";
/** step: "" (the hub) | "template" | "settings" | "preview" | "video" */
export const hubPath = (step = "", template = null) => `${HUB_PATH}${step ? `/${step}` : ""}${template ? `?t=${template}` : ""}`;

// ---------------------------------------------------------------- demo (npm run dev only): every screen without a server
// http://localhost:5173/welcome/create?hub_demo=1 starts it, ?hub_demo=off ends it (this tab). creatorHubDemo.js has the states.
const DEMO_KEY = "zyvo:hub-demo";
let demo = null; // also kept here: a new browser's storage is wiped once at the start (accountStorage.js)
export const hubDemo = () => {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search).get("hub_demo");
    demo ??= sessionStorage.getItem(DEMO_KEY);
    if (q === "off") { demo = null; sessionStorage.removeItem(DEMO_KEY); }
    else if (q && demo !== q) { demo = q; sessionStorage.removeItem("zyvo:hub-demo-world"); }
    if (demo) sessionStorage.setItem(DEMO_KEY, demo);
  } catch { /* storage blocked */ }
  return demo;
};
