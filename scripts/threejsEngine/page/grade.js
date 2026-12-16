// COLOUR GRADE PRESETS (display space, after tone mapping): gain (rgb), contrast (about a pivot), saturation, lift.
// A shot's grade = a preset name, a measured grade object (tools/gradeFit.mjs: matched to reference frames by their
// average colour, contrast and saturation), or {preset, ...overrides}. The set's base look (sat / con) is the default.
export const GRADES = {
  neutral: {},
  warm_day: { gain: [1.05, 1.0, 0.92], contrast: 1.06, saturation: 1.12 },
  golden_haze: { gain: [1.08, 0.98, 0.86], contrast: 0.94, saturation: 1.0, lift: [0.03, 0.02, 0.0] },
  sunset: { gain: [1.1, 0.92, 0.8], contrast: 1.05, saturation: 1.15 },
  overcast_haze: { gain: [1.0, 0.98, 0.94], contrast: 0.88, saturation: 0.82, lift: [0.04, 0.04, 0.035] },
  night_blue: { gain: [0.86, 0.94, 1.12], contrast: 1.1, saturation: 0.95, lift: [0.0, 0.005, 0.02] },
  horror_cold: { gain: [0.85, 0.95, 1.05], contrast: 1.15, saturation: 0.7 },
};
export function gradeOf(spec, base = {}) {
  if (!spec) return { ...base };
  if (typeof spec === "string") return { ...base, ...(GRADES[spec] ?? {}) };
  const p = spec.preset ? GRADES[spec.preset] ?? {} : {};
  const { preset, ...own } = spec;
  void preset;
  return { ...base, ...p, ...own };
}
