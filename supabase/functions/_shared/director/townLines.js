// A Director plan's narration as In This Town lines, word for word (one line per plan line; a line over 400
// characters split at its sentence ends, never reworded). Shared (2026-12-18) by the site's Generate button
// (src/lib/townHandover.js) and the Claude connection's make_video_in_zyvo for a Director plan id (zyvoMcp/tools.js),
// so both send In This Town exactly the same lines.
import { narrationOf } from "./storyboard.js";

export const TOWN_LINE_MAX = 400;

export function townLines(draft) {
  const out = [];
  for (const raw of narrationOf(draft).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length <= TOWN_LINE_MAX) { out.push(line); continue; }
    let cur = "";
    for (const s of line.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [line]) {
      if (cur && (cur + s).trim().length > TOWN_LINE_MAX) { out.push(cur.trim()); cur = ""; }
      cur += s;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}
