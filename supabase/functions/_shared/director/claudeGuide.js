// "MAKE IT WITH YOUR CLAUDE" (docs/studio-v2-plan.md C): what get_style / get_draft tell the user's Claude. Our own
// words; the user's plan rides along as DATA. Zyvo pays almost nothing: Claude builds and records the animation, Zyvo
// only charges for the voice and the finish (make_voice / finish_my_video, the same 2x credit rule, price first).
export const SITE = "https://www.tryzyvo.com";
export const UPGRADE_URL = `${SITE}/pricing`;
export const absolute = (p) => (!p ? null : /^https?:\/\//.test(p) ? p : `${SITE}${p}`);
/** the kit_project_id a Claude-built plan is saved under (report_studio_project) */
export const projectSlugFor = (draftId) => `plan-${String(draftId).replace(/[^a-f0-9]/gi, "").slice(0, 12).toLowerCase()}`;

const SIZE = { "9:16": "1080x1920", "16:9": "1920x1080" };

/** the steps for a browser / Claude Code build (every style except the Roblox one) */
function webSteps(format) {
  return [
    `BUILD: one self-contained HTML file (canvas 2D or Three.js from a CDN, no other files) in the Claude app, sized ${SIZE[format] ?? SIZE["9:16"]} (${format}), scaled to fit the window. Or, in Claude Code, render the same animation to an MP4 at 30 fps (for example a headless browser capturing frames, then ffmpeg).`,
    "Play each scene in order for exactly its seconds (the scene timings add up to the video's length). Animate every scene: the camera note says how the camera moves. Show every thing the narration names on screen.",
    "Add two buttons: Play (plays from the start) and Record (plays once and records the canvas with MediaRecorder from canvas.captureStream(30), then offers the .webm to download; if the download is blocked, tell the user to screen-record the Play run instead).",
    "Captions: big bold text, 1-3 words at a time, centred in the lower third, timed to the narration. Show them in the preview, but add a Captions on/off switch and RECORD WITH CAPTIONS OFF: Zyvo's finish adds its own word-timed captions, so a recording with captions would show two sets.",
    "No sound is needed in the recording: Zyvo adds the narrator's voice, sound effects and music.",
  ];
}
function finishSteps(slug, draftId) {
  return [
    `SAVE: report_studio_project with kit_project_id "${slug}", the plan's title, script.lines = each scene's narration in order (the hook first if scene 1 doesn't say it), and draft_id "${draftId}".`,
    "OPTIONAL, FOR EXACT TIMING: make_voice for that project, then get_studio_voice gives the word timings; fit each scene to its words before recording.",
    "FINISH: finish_my_video with that project_id. It gives an upload link for the recording (mp4/mov/webm), then the price. It makes the voice if there isn't one yet, fits the recording to it, and adds captions, sound effects and music: a post-ready 9:16 MP4.",
    "Paid tools: call once without confirm_token, show the price and balance, and confirm only after the user says yes.",
  ];
}

/** get_style's guide (no plan yet) */
export function styleGuide(style) {
  const lines = [
    `STYLE: ${style.name}. ${style.direction}`,
    `HOOK FORMULA: ${style.hook}`,
    `SCENE RULES:\n- ${(style.sceneRules ?? []).join("\n- ")}`,
  ];
  if (style.claude?.kit) {
    lines.push(`HOW: this style is built in the user's own Roblox Studio with the Zyvo Studio Kit (the /${style.claude.kit} command in Claude Code, with Roblox Studio's MCP server on). Follow the kit. When the user has a Zyvo plan (draft), give the kit the plan's script and pass draft_id to report_studio_project.`);
  } else {
    lines.push(...webSteps(style.formats.includes("9:16") ? "9:16" : style.formats[0]));
    lines.push("Ask the user for their plan's draft id (get_draft), or plan it with them first on tryzyvo.com/create.");
  }
  return lines.join("\n\n");
}

/** get_draft's guide (the plan is in hand) */
export function draftGuide(style, draft) {
  const slug = projectSlugFor(draft.id);
  const steps = style.claude?.kit
    ? [`HOW: use the Zyvo Studio Kit (/${style.claude.kit} in Claude Code with Roblox Studio). Use THIS plan's narration as the approved script and its scenes as the shot list (keep the order and timings). When the kit saves the project, pass draft_id "${draft.id}" to report_studio_project. Then record the Play run and finish_my_video as the kit says.`]
    : [...webSteps(draft.format === "16:9" ? "16:9" : "9:16"), ...finishSteps(slug, draft.id)];
  if (draft.format === "16:9" && !style.claude?.kit) steps.push("NOTE: Zyvo's finish makes a tall 9:16 video today. Tell the user in one line; build it 9:16 unless they only want the raw wide recording.");
  return [`STYLE: ${style.name}. ${style.direction}`, `SCENE RULES:\n- ${(style.sceneRules ?? []).join("\n- ")}`, ...steps].join("\n\n");
}
