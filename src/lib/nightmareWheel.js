// Nightmare Wheel job line in Maestro answers (owner-only; see components/maestro/NightmareWheelCard.jsx)
export const NW_LINE = /^\s*NIGHTMARE_WHEEL_JOB\s+(\{.*\})\s*$/m;
/** the job params in an answer (or null) */
export function nightmareWheelParams(text) {
  const m = String(text ?? "").match(NW_LINE);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
export const withoutJobLine = (text) => String(text ?? "").replace(NW_LINE, "").replace(/```\s*```/g, "").trim();

