// The site's door to THE STYLES REGISTRY (supabase/functions/_shared/director/styles.js): one row = one style. The
// Create hub, the studio pages, the prompt bar and the Director read only this. Add a niche = add a row there.
export * from "../../supabase/functions/_shared/director/styles.js";
export { FORMATS, LIMITS as DIRECTOR_LIMITS, QUICK_ASKS, estimateCredits, newSceneId, speakSeconds, totalSeconds, narrationOf, scriptWithNotes } from "../../supabase/functions/_shared/director/storyboard.js";

export const CREATE_PATH = "/create";
export const studioPath = (id) => `${CREATE_PATH}/${id}`;
export const directorPath = (draftId) => `${CREATE_PATH}/director/${draftId}`;
/** AI Studio: images + videos from one prompt bar (opens the existing image / video makers) */
export const AI_STUDIO_PATH = "/ai-studio";
