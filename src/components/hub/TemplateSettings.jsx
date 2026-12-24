// The real settings of each hub template: the lists come from the same files the templates themselves use
// (_shared/hub/settings.js), so a new story, room or length shows up here by itself.
import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { CAST, pairInfo, spin } from "../../lib/nightmareWheelPairs";
import { clipCall } from "../../lib/clippingApi";
import { hubDemo } from "../../lib/creatorHub";
import { CAPTION_STYLES, GAMEPLAY, IDEAS, KOKORO_VOICES, LIMITS, MOODS, NW_LENGTHS, OFFERED_SCENARIOS, REDDIT_AVATARS, REDDIT_CARD_STYLES, REDDIT_LENGTHS, REDDIT_MODES, SCARY_COUNTRIES, TOWN_LENGTHS, WITNESS_EPISODES } from "../../../supabase/functions/_shared/hub/settings.js";
import { REDDIT_IDEA_MAX, storySeconds } from "../../../supabase/functions/_shared/clipping/redditWrite.js";
import { composeStory } from "../../../supabase/functions/_shared/clipping/storyClean.js";
import { Choices, Field, MUTED, Select, Text, TextButton } from "./parts";

const next = (list, now) => list[(list.indexOf(now) + 1) % list.length];
const opts = (list) => list.map((x) => ({ value: x.id, label: x.label ?? x.name }));
const seconds = (n) => (n < 120 ? `${n} s` : `${n / 60} min`);

export default function TemplateSettings({ id, s, set, prices, disabled }) {
  const Form = { "scary-stories": Scary, "nightmare-wheel": Nightmare, "in-this-town": Town, "clipping-reddit": Reddit }[id];
  return <fieldset disabled={disabled} className="min-w-0 border-0 p-0"><legend className="sr-only">Settings</legend><Form s={s} set={set} prices={prices} disabled={disabled} /></fieldset>;
}
const lengths = (list, prices, key) => list.map((n) => ({ value: n, label: seconds(n), sub: prices?.[`${key}${n}`] ? `${prices[`${key}${n}`]} credits` : null }));

function Scary({ s, set, disabled }) {
  const f = useId(), story = OFFERED_SCENARIOS.find((x) => x.id === s.scenario) ?? OFFERED_SCENARIOS[0];
  return (
    <>
      <Field label="Idea (optional)" htmlFor={`${f}i`} hint="Leave it empty and we write one that fits the story." action={!disabled && <TextButton onClick={() => set({ idea: next(IDEAS["scary-stories"], s.idea) })}>Suggest an idea</TextButton>}>
        <Text id={`${f}i`} value={s.idea} max={LIMITS.scaryIdea} onChange={(idea) => set({ idea })} placeholder="A babysitter finds a door that was not there yesterday" />
      </Field>
      <Field label="Story" hint={story.teaser}>
        <Choices label="Story" value={s.scenario} onChange={(scenario) => set({ scenario, twist: "surprise" })} options={opts(OFFERED_SCENARIOS)} disabled={disabled} />
      </Field>
      <Field label="Twist">
        <Choices label="Twist" value={s.twist} onChange={(twist) => set({ twist })} options={[{ value: "surprise", label: "Surprise me" }, ...opts(story.twists)]} disabled={disabled} />
      </Field>
      <Field label="Episodes in the series" hint="You make them one at a time. Each one ends on a cliffhanger, the last one on the twist.">
        <Choices label="Episodes in the series" cols={4} value={s.episodes} onChange={(episodes) => set({ episodes })} options={WITNESS_EPISODES.map((n) => ({ value: n, label: String(n) }))} disabled={disabled} />
      </Field>
      <Field label="Where it happens" htmlFor={`${f}c`}>
        <Select id={`${f}c`} value={s.country} onChange={(country) => set({ country })} options={SCARY_COUNTRIES.map((c) => ({ value: c.code, label: c.name ?? c.label }))} disabled={disabled} />
      </Field>
    </>
  );
}

function Nightmare({ s, set, prices, disabled }) {
  const f = useId(), any = s.nightmare === "spin";
  const saviors = CAST.saviors.filter((x) => any || pairInfo(s.nightmare, x.id).ok);
  const card = (x) => ({ value: x.id, label: x.name, img: x.card });
  // a savior that can't beat the new nightmare goes back to the wheel
  const hunt = (nightmare) => set({ nightmare, savior: nightmare === "spin" || s.savior === "spin" || pairInfo(nightmare, s.savior).ok ? s.savior : "spin" });
  const reason = !any && s.savior !== "spin" ? pairInfo(s.nightmare, s.savior).reason : null;
  return (
    <>
      <Field label="What hunts you" action={!disabled && <TextButton onClick={() => hunt(spin({ keepSavior: s.savior === "spin" ? null : s.savior }).nightmare)}>Pick at random</TextButton>}>
        <Choices label="What hunts you" left value={s.nightmare} onChange={hunt} options={[{ value: "spin", label: "Let the wheel pick" }, ...CAST.nightmares.map(card)]} disabled={disabled} />
      </Field>
      <Field label="What saves you" hint={reason || (any ? null : "Only the ones that can beat it.")} action={!disabled && <TextButton onClick={() => set({ savior: spin({ keepNightmare: any ? null : s.nightmare }).savior })}>Pick at random</TextButton>}>
        <Choices label="What saves you" left value={s.savior} onChange={(savior) => set({ savior })} options={[{ value: "spin", label: "Let the wheel pick" }, ...saviors.map(card)]} disabled={disabled} />
      </Field>
      <Field label="Length">
        <Choices label="Length" cols={3} value={s.length} onChange={(length) => set({ length })} options={lengths(NW_LENGTHS, prices, "nightmare-wheel:")} disabled={disabled} />
      </Field>
      <Field label="Room" htmlFor={`${f}r`}>
        <Select id={`${f}r`} value={s.room} onChange={(room) => set({ room })} options={[{ value: "auto", label: "The best room for the story" }, ...opts(CAST.rooms)]} disabled={disabled} />
      </Field>
      <Field label="Situation (optional)" htmlFor={`${f}s`} action={!disabled && <TextButton onClick={() => set({ situation: next(IDEAS["nightmare-wheel"], s.situation) })}>Suggest an idea</TextButton>}>
        <Text id={`${f}s`} value={s.situation} max={LIMITS.situation} rows={2} onChange={(situation) => set({ situation })} placeholder="I am home alone and the power goes out" />
      </Field>
    </>
  );
}

function Town({ s, set, prices, disabled }) {
  const f = useId();
  return (
    <>
      <Field label="The town's strange rule" htmlFor={`${f}t`} action={!disabled && <TextButton onClick={() => set({ topic: next(IDEAS["in-this-town"], s.topic) })}>Suggest an idea</TextButton>}>
        <Text id={`${f}t`} value={s.topic} max={LIMITS.topic} onChange={(topic) => set({ topic })} placeholder="In this town, nobody is allowed to close their curtains" />
      </Field>
      <Field label="Mood"><Choices label="Mood" value={s.mood} onChange={(mood) => set({ mood })} options={Object.entries(MOODS).map(([value, m]) => ({ value, label: m.label }))} disabled={disabled} /></Field>
      <Field label="Length"><Choices label="Length" cols={3} value={s.length} onChange={(length) => set({ length })} options={lengths(TOWN_LENGTHS, prices, "blocky-worlds:video-")} disabled={disabled} /></Field>
    </>
  );
}

const WRITE_WRONG = { WRITE_LIMIT: "That was the last one for today. You can still write it yourself.", WRITE_REFUSED: "We can't write a story about that. Try another idea." };
function Reddit({ s, set, prices, disabled }) {
  const f = useId(), ask = s.mode === "ask", answers = s.answers.length ? s.answers : [""];
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState(null);
  const write = async () => {
    const idea = (s.title.trim() || IDEAS["clipping-reddit"][0]).slice(0, REDDIT_IDEA_MAX);
    setBusy(true); setWrong(null);
    try {
      const r = hubDemo() ? { title: idea, body: "It started in spring. Every week something small was in the wrong place, and every week I told myself I had done it. Then I came home early on a Tuesday and the lights were on. There were two people in my kitchen, and one of them was wearing my sweater.", answers: ["My boss.", "My neighbor.", "My own brother."] } : await clipCall("reddit_write", { idea, mode: s.mode, length: s.length });
      set({ title: String(r.title ?? idea).slice(0, LIMITS.title), ...(ask ? { answers: r.answers ?? [] } : { body: r.body ?? "" }) });
    } catch (e) { setWrong(WRITE_WRONG[e?.code] ?? "That did not work. Try once more, or write it yourself."); }
    setBusy(false);
  };
  const reads = storySeconds(composeStory(s)), longer = REDDIT_LENGTHS.find((n) => n >= reads);
  return (
    <>
      <Field label="Kind of post"><Choices label="Kind of post" value={s.mode} onChange={(mode) => set({ mode })} options={opts(REDDIT_MODES)} disabled={disabled} /></Field>
      <Field label={ask ? "Question" : "Title"} htmlFor={`${f}t`} action={!disabled && <TextButton onClick={() => set({ title: next(IDEAS["clipping-reddit"], s.title) })}>Suggest an idea</TextButton>}>
        <Text id={`${f}t`} value={s.title} max={LIMITS.title} rows={2} onChange={(title) => set({ title })} placeholder={ask ? "What did someone do that made you lose respect for them?" : "I found out why my neighbor never opens the curtains"} />
      </Field>
      <Field label={ask ? "Answers" : "Story"} htmlFor={`${f}b`} action={!disabled && <TextButton onClick={write} disabled={busy}>{busy && <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}{busy ? "Writing" : "Write it for me"}</TextButton>}
        hint={reads > s.length ? `This reads for about ${reads} seconds, longer than ${seconds(s.length)}: the end would be left out.${longer ? ` Choose ${seconds(longer)}, or make it shorter.` : " Make it shorter."}` : reads > 8 ? `Reads for about ${reads} seconds.` : null}>
        {ask ? (
          <div className="grid gap-2">
            {answers.map((a, i) => <Text key={i} id={i ? undefined : `${f}b`} aria-label={`Answer ${i + 1}`} value={a} max={LIMITS.answer} rows={2} onChange={(v) => set({ answers: answers.map((x, k) => (k === i ? v : x)) })} placeholder={`Answer ${i + 1}`} />)}
            {answers.length < LIMITS.answers && !disabled && <TextButton className="justify-self-start py-2" onClick={() => set({ answers: [...answers, ""] })}>Add an answer</TextButton>}
          </div>
        ) : <Text id={`${f}b`} value={s.body} max={LIMITS.body} rows={7} onChange={(body) => set({ body })} placeholder="Write the story, or let us write it from your title." />}
        {wrong && <p role="alert" className="mt-2 text-[14px] text-[#f2a7a7]">{wrong}</p>}
      </Field>
      <Field label="Length"><Choices label="Length" cols={3} value={s.length} onChange={(length) => set({ length })} options={lengths(REDDIT_LENGTHS, prices, "clipping-story:")} disabled={disabled} /></Field>
      <Field label="Voice"><Choices label="Voice" value={s.voice} onChange={(voice) => set({ voice })} options={opts(KOKORO_VOICES)} disabled={disabled} /></Field>
      <Field label="Gameplay"><Choices label="Gameplay" left value={s.gameplay} onChange={(gameplay) => set({ gameplay })} options={GAMEPLAY.map((g) => ({ value: g.id, label: g.label, img: g.thumb }))} disabled={disabled} /></Field>
      <details className="group mt-7 rounded-[14px] border border-[#29292e] px-4">
        <summary className="flex min-h-[48px] cursor-pointer items-center rounded font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bff264]">More options <span className={`ml-2 font-normal ${MUTED}`}>captions, card, name</span></summary>
        <div className="pb-5 [&>section:first-child]:mt-2">
          <Field label="Captions"><Choices label="Captions" value={s.captionStyle} onChange={(captionStyle) => set({ captionStyle })} options={opts(CAPTION_STYLES)} disabled={disabled} /></Field>
          <Field label="Start card"><Choices label="Start card" value={s.cardStyle} onChange={(cardStyle) => set({ cardStyle })} options={opts(REDDIT_CARD_STYLES)} disabled={disabled} /></Field>
          <Field label="Name on the card" htmlFor={`${f}u`}><Text id={`${f}u`} value={s.username} max={24} rows={1} onChange={(username) => set({ username })} /></Field>
          <Field label="Picture on the card" htmlFor={`${f}a`}><Select id={`${f}a`} value={s.avatar} onChange={(avatar) => set({ avatar })} options={[{ value: "random", label: "Pick one for me" }, ...REDDIT_AVATARS.map((a) => ({ value: a.id, label: a.label }))]} disabled={disabled} /></Field>
          <label className="mt-6 flex min-h-[44px] cursor-pointer items-center gap-3"><input type="checkbox" checked={s.cleanLanguage} disabled={disabled} onChange={(e) => set({ cleanLanguage: e.target.checked })} className="h-5 w-5 accent-[#bff264]" />Soften swear words</label>
        </div>
      </details>
    </>
  );
}
