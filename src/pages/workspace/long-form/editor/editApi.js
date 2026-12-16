// editApi.js — Phase 6d-1. The Edit step's server calls (long-form-edit) + the
// Scenes step's per-scene actions the editor reuses (update-long-form-scene).
import { supabase } from "../../../../lib/supabaseClient";
import { thumbUrl } from "../../../../lib/thumbs";

async function invoke(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const payload = await (error.context && typeof error.context.json === "function" ? error.context.json().catch(() => null) : null);
    return { ok: false, status: error.context?.status ?? 500, code: payload?.code ?? null, message: payload?.error ?? "Something went wrong. Try again." };
  }
  return { ok: true, ...data };
}

export const loadEdit = (projectId) => invoke("long-form-edit", { projectId, action: "get" });
export const saveEdit = (projectId, doc, baseVersion) => invoke("long-form-edit", { projectId, action: "save", doc, baseVersion });
export const sceneStatus = (projectId, args) => invoke("long-form-edit", { projectId, action: "scene_status", ...args });
export const splitGenerate = (projectId, args) => invoke("long-form-edit", { projectId, action: "split_generate", ...args });
export const sceneAction = (projectId, action, args = {}) => invoke("update-long-form-scene", { projectId, action, ...args });

export async function uploadFile(projectId, kind, file, extra = {}) {
  const data = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file); });
  return invoke("long-form-edit", { projectId, action: "upload", kind, data, contentType: file.type, name: file.name, ...extra });
}

// (2026-12-16) no Supabase image transforms (billed per image): the stored file itself, version still in the cache key
// (2026-12-16) up to 640 px wide: the 480 px WebP thumbnail (lib/thumbs.js; a missing one loads the original); wider: the original
export const thumbOf = (url, w, v = null) => { const u = url && Number(w) <= 640 ? thumbUrl(url) : url; return u && v != null ? `${u}${u.includes("?") ? "&" : "?"}v=${v}` : u; };
