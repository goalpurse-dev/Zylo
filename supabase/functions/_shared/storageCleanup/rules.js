// THE STORAGE CLEANUP ALLOW-LIST (owner 2026-12-16). Only files matching one of these rules can ever be deleted; a new
// folder, a system asset or anything not listed here is never touched. First matching rule wins (order matters).
//
// Every rule also needs an OWNER that is a real user who is not the site owner, or the file is kept:
//   user: n      the n-th regex group is the user id (checked: every such folder in these buckets is a real user, 2026-12-16)
//   job: n       the n-th group is a jobs.id; its user_id decides (no user = kept)
//   project: n   the n-th group is a long_form_projects.id; its user_id decides
//   longForm     the path's ids are looked up in the long_form_* tables (no user id in these paths); not found = kept
// days       age (days) after which the file goes
// freeDays   shorter age for users who never paid (Clipping clips: 30 paid / 7 free)
// onlyFree   only users who never paid (reference images)
// expire     what to mark in the database once the file is gone ({ table, column, idGroup } or { table, column, match })
// clip       a Clipping file: the rule runs on the Supabase bucket "clipping" (old files) AND on R2 keys "clipping/<path>"
//
// generated/blocky-worlds-test/ (engine kits + tests), user-assets, content-machine, public buckets, reference-images
// files outside a user folder, long-form/style-previews: deliberately NOT here.

export const OWNER_USER_IDS = ["a8ad2f35-6ad4-4071-bdae-4555afd13f51"];
export const OUTPUT_DAYS = 30, TEMP_DAYS = 3, CLIP_PAID_DAYS = 30, CLIP_FREE_DAYS = 7, EDITOR_SOURCE_DAYS = 3, REFERENCE_FREE_DAYS = 15; // refs: owner 2026-12-16 = 15 days for never-paid users

const U = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const re = (s) => new RegExp(s);

export const RULES = [
  // generated (Image Gen / Video Gen job outputs, Long Form assets, Fruit, Blocky Stories)
  { id: "runware-output", bucket: "generated", re: re(`^runware/(?:images|videos)/${U}\\.[a-z0-9]+(?:\\.thumb\\.webp)?$`), days: OUTPUT_DAYS, owner: { job: 1 }, expire: { table: "jobs", column: "files_expired_at", idGroup: 1 } },
  { id: "long-form-qa", bucket: "generated", re: re(`^long-form/qa/[^/]+$`), days: TEMP_DAYS, owner: { longForm: true } },
  { id: "long-form-assets", bucket: "generated", re: re(`^long-form/(?:scenes|narration|teasers|thumbnails|uploads)/`), days: OUTPUT_DAYS, owner: { longForm: true } },
  { id: "fruit", bucket: "generated", re: re(`^fruit/${U}/`), days: OUTPUT_DAYS, owner: { user: 1 } },
  { id: "blocky-stories", bucket: "generated", re: re(`^blocky/${U}/`), days: OUTPUT_DAYS, owner: { user: 1 } },
  // Cutaway
  { id: "cutaway-test", bucket: "cutaway-renders", re: re(`^test/${U}/`), days: TEMP_DAYS, owner: { user: 1 } },
  { id: "cutaway-output", bucket: "cutaway-renders", re: re(`^prod/${U}/[^/]+/`), days: OUTPUT_DAYS, owner: { user: 1 } },
  // In This Town
  { id: "town-packs", bucket: "blocky-worlds-renders", re: re(`^prod/${U}/[^/]+/(?:review-pack|resume)\\.tgz$`), days: TEMP_DAYS, owner: { user: 1 } },
  { id: "town-output", bucket: "blocky-worlds-renders", re: re(`^prod/${U}/[^/]+/[^/]+$`), days: OUTPUT_DAYS, owner: { user: 1 }, expire: { table: "blocky_worlds_runs", column: "files_expired_at", match: "files->>'final'" } },
  { id: "town-test", bucket: "blocky-worlds-renders", re: re(`^test/${U}/`), days: TEMP_DAYS, owner: { user: 1 } },
  // Long Form renders: <projectId>/<renderJobId>/...
  { id: "long-form-render-temp", bucket: "long-form-renders", re: re(`^${U}/[^/]+/(?:chunks|inputs)/`), days: TEMP_DAYS, owner: { project: 1 } },
  { id: "long-form-render-output", bucket: "long-form-renders", re: re(`^${U}/[^/]+/output/`), days: OUTPUT_DAYS, owner: { project: 1 }, expire: { table: "long_form_render_jobs", column: "files_expired_at", match: "output_path" } },
  // Nightmare Wheel, Scary Stories, Zyvo Studio: <user>/...
  { id: "nightmare-wheel", bucket: "nightmare-wheel", re: re(`^${U}/`), days: OUTPUT_DAYS, owner: { user: 1 } },
  { id: "scary-stories", bucket: "scary-stories", re: re(`^${U}/`), days: OUTPUT_DAYS, owner: { user: 1 } },
  { id: "zyvo-studio", bucket: "zyvo-studio", re: re(`^${U}/`), days: OUTPUT_DAYS, owner: { user: 1 } },
  // reference images: users who never paid only (paid users keep theirs)
  { id: "reference-images-free", bucket: "reference-images", re: re(`^${U}/[^/]+$`), days: REFERENCE_FREE_DAYS, onlyFree: true, owner: { user: 1 } },
  // Clipping (old Supabase bucket "clipping" + R2 "clipping/..."): <user>/<job>/...
  { id: "clip-editor-source", clip: true, re: re(`^${U}/${U}/(?:editor-source\\.mp4|[^/]+/source\\.mp4)$`), days: EDITOR_SOURCE_DAYS, owner: { user: 1 }, expire: { table: "clip_jobs", column: "source_expired_at", idGroup: 2 } },
  { id: "clip-upload", clip: true, re: re(`^${U}/uploads/${U}/[^/]+$`), days: TEMP_DAYS, owner: { user: 1 } },
  { id: "clip-output", clip: true, re: re(`^${U}/${U}/(?:video\\.mp4|thumb\\.(?:jpg|webp)|preview\\.jpg|clips\\.zip|[^/]+/(?:clip\\.mp4|thumb\\.(?:jpg|webp)))$`), days: CLIP_PAID_DAYS, freeDays: CLIP_FREE_DAYS, owner: { user: 1 }, expire: { table: "clip_jobs", column: "files_expired_at", idGroup: 2 } },
];

export const CLIP_BUCKET = "clipping", CLIP_R2_PREFIX = "clipping/";

/** the rule a path falls under in a Supabase bucket (or for an R2 key), or null = never touched */
export function ruleFor({ bucket = null, r2Key = null }) {
  if (r2Key != null) {
    if (!r2Key.startsWith(CLIP_R2_PREFIX)) return null;
    const rel = r2Key.slice(CLIP_R2_PREFIX.length);
    for (const r of RULES) if (r.clip) { const m = rel.match(r.re); if (m) return { rule: r, m, rel }; }
    return null;
  }
  return (path) => {
    for (const r of RULES) {
      if (r.clip ? bucket !== CLIP_BUCKET : r.bucket !== bucket) continue;
      const m = path.match(r.re);
      if (m) return { rule: r, m, rel: path };
    }
    return null;
  };
}

/** Supabase buckets the job looks at, with the youngest age any of their rules can delete (the query's lower bound) */
export function bucketsToScan() {
  const out = new Map();
  for (const r of RULES) {
    const b = r.clip ? CLIP_BUCKET : r.bucket;
    const min = Math.min(r.days, r.freeDays ?? r.days);
    out.set(b, Math.min(out.get(b) ?? Infinity, min));
  }
  return [...out].map(([bucket, minDays]) => ({ bucket, minDays, patterns: RULES.filter((r) => (r.clip ? CLIP_BUCKET : r.bucket) === bucket).map((r) => r.re.source) }));
}

/** delete or keep: { del: boolean, why } for one matched file. facts = { userId, everPaid } (userId null = unknown = keep) */
export function decide(rule, ageDays, facts) {
  const uid = facts.userId;
  if (!uid) return { del: false, why: "owner-unknown" };
  if (OWNER_USER_IDS.includes(uid)) return { del: false, why: "site-owner" };
  if (rule.onlyFree && facts.everPaid) return { del: false, why: "paid-user" };
  const limit = rule.freeDays != null && !facts.everPaid ? rule.freeDays : rule.days;
  return ageDays >= limit ? { del: true, why: "expired" } : { del: false, why: "young" };
}
