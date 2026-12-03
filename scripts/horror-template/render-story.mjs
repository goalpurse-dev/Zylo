// THE STORY ENGINE from the command line (the engine itself is engine.mjs, shared with the Fly worker).
//   node scripts/horror-template/render-story.mjs <story id> [out.mp4] [frames a:b,c:d]
//   <id>@<n> renders episode n of a series (stories/<id>.mjs with `episodes`)
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderStory } from './engine.mjs';
import { checkWhereabouts } from './writer/whereabouts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const [id, partArg] = (process.argv[2] ?? '').split('@');
if (!id) throw new Error('Give a story id (scripts/horror-template/stories/<id>.mjs), or <id>@<episode>.');
// a writer result (writer/try.mjs JSON) renders as it is
const whole = id.endsWith('.json') ? JSON.parse(await readFile(resolve(id), 'utf8')).story : (await import(`./stories/${id}.mjs`)).story;
const part = partArg ? Number(partArg) : null;
if (whole.episodes && !part) throw new Error(`${id} is a series: render ${id}@1 to ${id}@${whole.episodes.length}.`);
if (part && !whole.episodes[part - 1]) throw new Error(`${id} has no episode ${part}.`);
const story = part ? { ...whole, ...whole.episodes[part - 1], part, parts: whole.episodes.length } : whole;
// look 2 (owner 2026-12-03): hand-written stories pass the same where-everyone-is check as the writer's (adds the move sounds)
if (story.look === 2 && !id.endsWith('.json')) {
  const w = checkWhereabouts(story.beats, { twist: story.twist, episode: part ?? 1 });
  if (w.problems.length) throw new Error(`where-everyone-is check:\n- ${w.problems.join('\n- ')}`);
}
const output = resolve(process.argv[3] ?? join(root, 'artifacts/horror-template/stories', id.endsWith('.json') ? id.split(/[\/]/).pop().replace('.json', '.mp4') : part ? `${id}-part-${part}.mp4` : `${id}.mp4`));
const selected = process.argv[4]?.split(',').map((r) => r.split(':').map(Number)) ?? null;
const { duration, timeline } = await renderStory(story, output, { selected, guides: process.env.GUIDES === '1' });
console.log(`${id}: ${duration}s, ${timeline.shots.length} shots, ${timeline.speech.length} lines`);
await writeFile(output.replace(/\.mp4$/, '.timeline.json'), JSON.stringify(timeline, null, 1));
console.log(output);
