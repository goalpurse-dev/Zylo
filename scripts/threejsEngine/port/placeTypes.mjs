// A NAMED PLACE IS ITS OWN PLACE (owner 2026-11-28: "A bakery, an office and a barn are all filmed in a plaza or a
// cul-de-sac"). A place the story names (bakery, office, barn, farm, pen, library, factory...) is the catalogue place
// of that kind when there is one (a shop is shop_inside, a cafe is the cafe), else it is BUILT here from kit and parts-
// library props (a room shell or an outdoor ground + 4-6 props on named slots). Never the town or another place in
// its place. Each type: the words, the catalogue ids that ARE it, and the build spec (order/placeKit.mjs format).
//   placeTypeOf("the pig pen") -> { id: "farm_pen", ... }
const R = (what, light, wall, floor, props, o = {}) => ({ what, kind: "room", size: "small", wall, floor, light, windows: 2, door: true, props, ...o });
const O = (what, ground, props, o = {}) => ({ what, kind: "outdoor", size: "medium", ground, light: "warm", props, ...o });
const p = (kind, slot) => ({ kind, slot });
export const PLACE_TYPES = [
  { id: "bakery", re: /\b(bakery|bakeries|baker'?s|bake shop|pastry shop)\b/, accept: [], spec: R("a bakery with an oven, a counter and cakes", "dim", "#E8C9A0", "#8A5A3A", [p("shelf", "back_left"), p("shelf", "back_right"), p("counter", "back"), p("oven", "left"), p("string_lights", "back"), p("cake", "beside_hero")]) },
  { id: "office", re: /\b(office|offices|cubicle|workplace|desk job)\b/, accept: ["mayor_office"], spec: R("an office with desks and computers", "dim", "#B8C4D0", "#6E7780", [p("shelf", "back_left"), p("shelf", "back_right"), p("computer", "back"), p("desk", "centre"), p("cabinet", "left"), p("lamp", "right")]) },
  { id: "barn", re: /\b(barn|barns|hayloft|stable|stables)\b/, accept: [], spec: R("inside a red barn with hay", "dim", "#8A2E24", "#B08A4A", [p("shelf", "back_left"), p("shelf", "back_right"), p("crates", "back"), p("hay bale", "left"), p("barrel", "right"), p("string_lights", "back")], { windows: 1 }) },
  { id: "farm_pen", re: /\b(farm|farmyard|farms|(pig|sheep|goat|animal|cow) ?pens?|coop|chicken coop|pasture|paddock|meadow|barnyard)\b/, accept: ["pig_pen"], spec: O("a farmyard with a barn, a fence and hay", "#7DBA55", [p("barn", "far_back"), p("fence", "back"), p("hay bale", "left"), p("bucket", "right"), p("tractor", "far_right"), p("well", "far_left")]) },
  { id: "library", re: /\b(library|libraries)\b/, accept: [], spec: R("a library with tall bookcases", "dim", "#C9B08A", "#6B4A2E", [p("shelf", "back_left"), p("shelf", "back"), p("shelf", "back_right"), p("bookcase", "left"), p("table", "centre"), p("lamp", "right")]) },
  { id: "factory", re: /\b(factory|factories|workshop|warehouse|garage)\b/, accept: [], spec: R("a factory floor with crates and barrels", "cold", "#8A9099", "#6E7780", [p("crates", "back_left"), p("barrel", "back_right"), p("shelf", "back"), p("ladder", "left"), p("boxes", "right"), p("lamp", "front_right")], { size: "big" }) },
  { id: "zoo", re: /\b(zoo|zoos|enclosure)\b/, accept: [], spec: O("a zoo with cages and fences", "#7DBA55", [p("cage", "back_left"), p("cage", "back_right"), p("fence", "back"), p("tree", "far_left"), p("bench", "right")]) },
  { id: "museum", re: /\b(museum|gallery)\b/, accept: [], spec: R("a museum hall with displays", "dim", "#C9C0B0", "#8A7A68", [p("shelf", "back_left"), p("shelf", "back_right"), p("cage", "back"), p("cage", "left"), p("bench", "right"), p("lamp", "front_right")]) },
  { id: "bank", re: /\b(bank|post office)\b/, accept: [], spec: R("a counter hall with a desk and cabinets", "dim", "#B8B0A0", "#6E6458", [p("shelf", "back_left"), p("shelf", "back_right"), p("counter", "back"), p("cabinet", "left"), p("desk", "right"), p("lamp", "front_right")]) },
  { id: "gym", re: /\b(gym|gymnasium|sports hall)\b/, accept: ["basketball"], spec: R("a gym hall", "dim", "#B0B8C0", "#A07040", [p("shelf", "back_left"), p("shelf", "back_right"), p("boxes", "back"), p("ladder", "left"), p("bench", "right"), p("string_lights", "back")]) },
  // the catalogue has these: they are accepted as they are (listed so a shop is never filmed in a plaza)
  { id: "shop", re: /\b(shop|shops|store|stores|supermarket|grocery)\b/, accept: ["shop_inside", "shop_shutters"], spec: null },
  { id: "cafe", re: /\b(cafe|café|restaurant|diner|canteen)\b/, accept: ["cafe", "cafeteria"], spec: null },
  { id: "school", re: /\b(school|classroom)\b/, accept: ["school_front", "classroom", "hallway", "cafeteria"], spec: null },
  { id: "hospital", re: /\b(hospital|clinic|doctor'?s)\b/, accept: ["hospital_room"], spec: null },
  { id: "police", re: /\bpolice station\b/, accept: ["police_front"], spec: null },
  { id: "kitchen", re: /\bkitchen\b/, accept: ["kitchen"], spec: null },
  { id: "bedroom", re: /\bbedroom\b/, accept: ["bedroom", "night_bedroom"], spec: null },
  { id: "town_hall", re: /\btown hall\b/, accept: ["townhall_front", "mayor_office"], spec: null },
];
/** the place type a name means ("the pig pen" -> farm_pen), the most specific (first) match */
export function placeTypeOf(name) {
  const t = ` ${String(name ?? "").toLowerCase()} `;
  return PLACE_TYPES.find((T) => T.re.test(t)) ?? null;
}
// the kit shapes for props a built place needs that neither the props kit nor the parts library has
const B = (at, s, c, o = {}) => ({ t: "box", at, s, c, solid: false, ...o });
export const PLACE_TYPE_RECIPES = {
  barn: { what: "a red barn", h: 9, attach: ["ground"], states: ["plain"], prims: [B([0, 0, 3], [9, 7, 6], "#B02A2A"), B([0, 0, 6.9], [9.6, 7.4, 0.4], "#5A3A2A", { rx: 0 }), { t: "cone", at: [0, 0, 7.0], r: 6.2, h: 2.6, c: "#6B3A2A", solid: false }, B([0, -3.56, 2.2], [3.2, 0.1, 4.4], "#7A2020"), B([0, -3.62, 2.2], [3.4, 0.06, 0.3], "#FFFFFF"), B([0, -3.62, 2.2], [0.3, 0.06, 4.6], "#FFFFFF"), B([0, -3.56, 5.0], [1.4, 0.1, 1.2], "#FFFFFF")] },
  counter: { what: "a shop counter", h: 2.2, attach: ["ground"], states: ["plain"], prims: [B([0, 0, 1.0], [6, 1.4, 2.0], "#8A5A3A"), B([0, 0, 2.08], [6.2, 1.6, 0.16], "#E8DCC0"), B([0, -0.71, 1.0], [5.6, 0.04, 1.6], "#A0703A")] },
};
