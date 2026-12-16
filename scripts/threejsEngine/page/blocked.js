// CHARACTERS BLOCKED FROM STORIES until they match Blender (owner 2026-11-26). The engine refuses to load them and the
// story pipeline refuses to cast them; a test job may pass allowBlocked: true (the side-by-side checks only).
export const BLOCKED_CAST = {
  critter: "the face does not match Blender yet (side-by-side colour difference 17.8; the people are 5.8-7.4)",
};
export function assertCastable(id) {
  if (BLOCKED_CAST[id]) throw new Error(`"${id}" is blocked from stories: ${BLOCKED_CAST[id]}`);
}
