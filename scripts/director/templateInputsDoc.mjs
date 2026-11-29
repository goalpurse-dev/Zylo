// docs/template-inputs.md from the one definition (supabase/functions/_shared/director/templateInputs.js):
//   node scripts/director/templateInputsDoc.mjs
import fs from "node:fs";
import { TEMPLATE_INPUTS } from "../../supabase/functions/_shared/director/templateInputs.js";
import { STYLES } from "../../supabase/functions/_shared/director/styles.js";

const len = (l) => (l < 60 ? `${l} s` : `${l / 60} min`);
const rows = [];
for (const s of STYLES) {
  for (const q of TEMPLATE_INPUTS[s.id].questions) {
    const opts = q.options ? q.options.map((o, i) => `${q.labels?.[i] ?? o}${o === q.default ? " (default)" : ""}`).join(" / ")
      : q.min || q.max ? `text, ${q.min ? `${q.min}-` : "up to "}${q.max ?? ""} characters`.replace(/-$/, "+") : "text";
    const when = q.when ? ` (when ${Object.entries(q.when).map(([k, v]) => `${k} = ${v}`).join(", ")})` : "";
    rows.push(`| ${s.name} | ${q.label}${when} | ${q.required ? "yes" : "no"} | ${opts} | ${q.ask === "chat" ? "**Maestro asks**" : "its page asks"} |`);
  }
}
const made = STYLES.map((s) => `| ${s.name} | ${TEMPLATE_INPUTS[s.id].made === "chat" ? "in the chat" : "on its own page"} | ${s.lengths.map(len).join(", ")} | ${s.formats.join(", ")} | ${TEMPLATE_INPUTS[s.id].price} |`);
const md = `# Template inputs (one definition per template)

Generated from \`supabase/functions/_shared/director/templateInputs.js\` by \`node scripts/director/templateInputsDoc.mjs\`. The questions come from each template's own page (read 2026-11-29).
- Maestro asks every question marked **Maestro asks**, with its default so "go" works, and won't offer Generate while a required one is unanswered.
- Questions marked "its page asks" are answered on that page. The page's plan card lists the chat's choices so they can be picked the same.
- \`tests/templateInputs.test.mjs\` fails when a page's options stop matching.

## Where each template is made

| Template | Made | Lengths | Shape | Price comes from |
|---|---|---|---|---|
${made.join("\n")}

## Questions

| Template | Question | Required | Options / limits | Who asks |
|---|---|---|---|---|
${rows.join("\n")}

## Next (after launch)

- The template pages read their options from this definition too. Today they keep their own lists, and the test catches drift.
- Cutaway's sound-effects switch on its page is never sent to the server (cutawayApi.js:118). That's a page bug, separate from this.
`;
fs.writeFileSync(new URL("../../docs/template-inputs.md", import.meta.url), md);
console.log(`${rows.length} question rows, ${made.length} templates`);
