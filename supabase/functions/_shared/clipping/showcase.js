// CLIPPING SHOWCASE (owner 2026-12-09, round 7): the ONE list of Clipping Studio's example videos, used everywhere an
// example shows (the template cards and their preview popup, the demo projects, the Create lobby card, the Home page
// section, Maestro's Clipping card). Adding a demo later = adding one entry here, then
//   node scripts/clipping/showcase.mjs <id>      (free: Kokoro voice + our own gameplay; a written story = one Haiku call)
// The files are made on the laptop in public/clipping/showcase/<id>/ (git-ignored, never in the repo) and served from
// the PUBLIC Supabase storage bucket "clipping-showcase" (<id>/<file>): node scripts/clipping/showcase.mjs --upload.
// A dev build (npm run dev) reads the laptop copies; the live site reads the bucket. demos.json stays in git.
//   full.mp4     1080x1920, the finished video exactly as a user gets it (downloads, posts, ads)
//   web.mp4      720x1280, lighter, with sound (the preview popup, the demo project's clip)
//   preview.mp4  a 12 s cut, 432x768, no sound (cards: plays on hover / when on screen)
//   poster.webp  540x960, the start card over the gameplay (shown first, before any video loads)
//   source.mp4   720x1280 without captions (the editor's source for the demo project)
// recipe: what the script renders. text = the story as typed (title on the first line); write = an idea Claude Haiku
// turns into the story once (kept in scripts/clipping/showcase-written.json, so a re-render never pays again).
// No In This Town / Cutaway / other Zyvo products in here: Clipping only.

export const SHOWCASE_DIR = "/clipping/showcase"; // the laptop copies (dev builds + the render script)
export const SHOWCASE_BUCKET = "clipping-showcase";
// the bucket's public address (the site's own Supabase project; the address is public anyway)
const env = (typeof import.meta !== "undefined" && import.meta.env) || {};
const SUPABASE_URL = String(env.VITE_SUPABASE_URL || "https://ilpiwoxubnevmxxikyvx.supabase.co").replace(/\/$/, "");
export const SHOWCASE_STORAGE = `${SUPABASE_URL}/storage/v1/object/public/${SHOWCASE_BUCKET}`;
/** where the site loads showcase media from: the laptop copies in a dev build, the bucket everywhere else */
export const SHOWCASE_MEDIA = env.DEV ? SHOWCASE_DIR : SHOWCASE_STORAGE;
/** the files uploaded to the bucket (full.mp4 stays on the laptop: ~80 MB, for posting by hand) */
export const SHOWCASE_UPLOAD = Object.freeze([["web.mp4", "video/mp4"], ["preview.mp4", "video/mp4"], ["poster.webp", "image/webp"], ["source.mp4", "video/mp4"]]);

export const SHOWCASE = Object.freeze([
  {
    id: "reddit-ask-parkour", template: "clipping-reddit", title: "Ask Reddit: instantly lost respect", tags: ["ask reddit", "modern card", "parkour"], sort: 1,
    recipe: {
      options: { redditMode: "ask", cardStyle: "modern", avatar: "a03", username: "quietlyjudging", gameplay: "first-person-parkour", voice: "am_adam" },
      text: `What's the smallest thing someone did that made you instantly lose respect for them?
My boss took credit for my project in front of the whole company. He talked about it for ten minutes like it was his own baby. Then the CEO asked him one simple question about how it actually worked, and he slowly turned around and stared at me. I just smiled, leaned back in my chair, and said, go ahead, tell them.
A guy on a first date snapped his fingers at the waiter all night long. He sent his steak back twice and called her sweetheart every single time she came over. When the bill finally came, he asked if we could split it. I left the waiter a fifty percent tip, put on my coat, and left him the rest.
My roommate ate my leftovers, then wrote my name on the empty container and put it back in the fridge, like I would think I did it myself. When I asked him about it, he told me I must be sleep eating. He moved out a month later. I did not help him pack.`,
    },
  },
  {
    id: "reddit-classic-eggs", template: "clipping-reddit", title: "Reddit Story: the labelled eggs", tags: ["story", "classic card", "parkour"], sort: 2,
    recipe: {
      options: { redditMode: "story", cardStyle: "classic", username: "eggs_are_mine", gameplay: "first-person-parkour", voice: "af_heart" },
      text: `AITA for eating one of my roommate's labelled eggs?
I came home from a long shift and wanted scrambled eggs. I opened the fridge and every single egg had a tiny label on it. Every one said MARCUS. Except one. That one said DEREK, with a little smiley face. I'm Derek.
So I ate my egg. Then I ate one of his, because I was starving and he owes me twenty dollars anyway.
The next morning there was a note on the fridge. It was an invoice. One egg, two dollars, plus a five dollar late fee for not asking first. TBH I laughed so hard I almost dropped my coffee.
So I paid him. In eggs. I bought a carton, labelled every single one DEREK, and put them right next to his. Now we have a fridge that looks like a tiny election, and neither of us will eat the other one's eggs.`,
    },
  },
  {
    id: "doc-eiffel", template: "clipping-document", title: "Document Story: the man who sold the Eiffel Tower", tags: ["document", "true story", "city runner"], sort: 3,
    recipe: {
      options: { docLayout: "document", docName: "eiffel_tower_sale.pdf", gameplay: "city-runner", voice: "bm_george" },
      text: `The man who sold the Eiffel Tower
In 1925, a Paris newspaper wrote that the Eiffel Tower was getting very expensive to repair. One con man read that article and saw an opportunity.
Victor Lustig printed fake government letterhead and invited six scrap metal dealers to a secret meeting at a fancy hotel. He told them the city was quietly selling the tower for scrap, and that it had to stay secret to avoid a public outcry.
One dealer, André Poisson, wanted the deal badly. Lustig even hinted that he expected a bribe, because a real official would. That is what convinced him.
Poisson paid. Lustig left for Vienna with a suitcase full of cash.
And here is the wild part. Poisson was so embarrassed that he never went to the police. So Lustig came back to Paris and tried to sell the tower all over again.`,
    },
  },
  {
    id: "reddit-modern-lava", template: "clipping-reddit", title: "Reddit Story: the lawn mower war", tags: ["story", "modern card", "lava cave"], sort: 4,
    recipe: {
      options: { redditMode: "story", cardStyle: "modern", avatar: "a07", username: "grass_is_greener", gameplay: "lava-cave-parkour", voice: "am_adam" },
      write: { mode: "story", idea: "My neighbor secretly mows a little more of my lawn every week to move the property line, so I start measuring it at night. Petty, funny, a satisfying twist at the end." },
    },
  },
  {
    id: "reddit-classic-city", template: "clipping-reddit", title: "Reddit Story: the voice note", tags: ["story", "classic card", "city runner"], sort: 5,
    recipe: {
      options: { redditMode: "story", cardStyle: "classic", username: "meow_mix_up", gameplay: "city-runner", voice: "af_heart" },
      write: { mode: "story", idea: "TIFU by sending my boss a long, very dramatic voice note I meant for my cat, right before my performance review. Wholesome, funny ending." },
    },
  },
  {
    id: "reddit-ask-balldrop", template: "clipping-reddit", title: "Ask Reddit: the coworker who got promoted", tags: ["ask reddit", "modern card", "ball drop"], sort: 6,
    recipe: {
      options: { redditMode: "ask", cardStyle: "modern", avatar: "a11", username: "breakroom_lore", gameplay: "ball-drop", voice: "am_adam" },
      write: { mode: "ask", idea: "What's the most unhinged thing a coworker did that somehow got them promoted? 3 short, punchy, clean answers with twists." },
    },
  },
  {
    id: "doc-emu-war", template: "clipping-document", title: "Document Story: the army that lost to emus", tags: ["document", "true story", "full screen", "lava cave"], sort: 7,
    recipe: {
      options: { docLayout: "fullscreen", docName: "emu_war_report.pdf", gameplay: "lava-cave-parkour", voice: "bm_george" },
      write: { mode: "doc", idea: "The Great Emu War of 1932 in Western Australia: soldiers with machine guns against twenty thousand emus, and the emus won. Keep the facts true, punchy, funny." },
    },
  },
]);

/** the files of one entry (site addresses; base = SHOWCASE_DIR for the laptop paths) */
export const showcaseFiles = (id, base = SHOWCASE_MEDIA) => {
  const d = `${base}/${id}`;
  return { full: `${d}/full.mp4`, web: `${d}/web.mp4`, preview: `${d}/preview.mp4`, poster: `${d}/poster.webp`, source: `${d}/source.mp4` };
};
/** the entries of one template (the order they show in) */
export const showcaseFor = (template) => SHOWCASE.filter((s) => s.template === template).sort((a, b) => a.sort - b.sort);
export const showcaseById = (id) => SHOWCASE.find((s) => s.id === id) ?? null;
/** as the cards / popup want them: { src (the 12 s cut), web (with sound), poster, title } */
export const showcaseVideos = (template) => showcaseFor(template).map((s) => {
  const f = showcaseFiles(s.id);
  return { src: f.preview, web: f.web, poster: f.poster, title: s.title, id: s.id };
});
/** the demo projects (the editor, free): written by the script, kept in git (useDemos points their media at SHOWCASE_MEDIA) */
export const SHOWCASE_DEMOS_URL = `${SHOWCASE_DIR}/demos.json`;
