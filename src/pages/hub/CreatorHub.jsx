// THE CREATOR HUB (owner 2026-12-24, step 13): the first pages of an account made after the switch was turned on:
// hub -> template -> settings -> preview and pay, then the finished video. /welcome/create[/template|/settings|/preview|/video].
// Only the server opens it (hub_status / hub-api); for everyone else these addresses lead to today's flow.
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Lock, Play } from "lucide-react";
import { EXAMPLES, exampleFor, hubCall, hubDemo, hubPath, hubTrack, mmss, readDraft, settingsFixed, settingsFor, useHub, writeDraft } from "../../lib/creatorHub";
import { clearPendingCheckout, readPendingCheckout } from "../../lib/payments";
import { purchaseArrived } from "../../lib/purchaseArrived";
import { openPrize, wheelChanged } from "../../lib/wheel";
import { CLAUDE_FIRST_VIDEO_PATH } from "../../data/studioKit";
import { BLOCKY_WORLDS_PATH } from "../../data/blockyWorlds";
import { HUB_TEMPLATES, hubTemplate, missing, PREVIEW_SECONDS, priceKeyOf } from "../../../supabase/functions/_shared/hub/settings.js";
import { storySeconds } from "../../../supabase/functions/_shared/clipping/redditWrite.js";
import { composeStory } from "../../../supabase/functions/_shared/clipping/storyClean.js";
import TemplateSettings from "../../components/hub/TemplateSettings";
import PayPanel, { CreditsPanel } from "../../components/hub/PayPanel";
import { Bar, Button, Frame, LinkButton, Loop, MUTED, Notice, Offline, Player, RING, Waiting } from "../../components/hub/parts";

const H1 = "text-[30px] font-semibold leading-tight tracking-[-0.02em] lg:text-[36px]";

export default function CreatorHub() {
  const { step = "" } = useParams(), [params] = useSearchParams(), hub = useHub();
  const { data, error, reload } = hub;
  useEffect(() => { document.title = "Create your first video | Zyvo"; }, []);
  useEffect(() => { window.scrollTo(0, 0); document.querySelector("main")?.scrollTo?.(0, 0); }, [step]);
  if (!data) {
    // no hub for this account (or not live yet): today's flow
    if (error && ["HUB_CLOSED", "SIGN_IN"].includes(error.code)) return <Navigate to={CLAUDE_FIRST_VIDEO_PATH} replace />;
    return <Frame step={step || null}>{error ? <Offline onRetry={reload} /> : <Waiting />}</Frame>;
  }
  const template = hubTemplate(params.get("t"))?.id ?? readDraft().template;
  const video = data.videos.find((v) => v.template === template) ?? null;
  // the switch was turned off: today's flow, but a video that is there keeps its page
  if (!data.open && !(["preview", "video"].includes(step) && video)) return <Navigate to={data.videos.length ? "/workspace/creations" : CLAUDE_FIRST_VIDEO_PATH} replace />;
  if (step === "") return <Home hub={hub} />;
  if (step === "template") return <Template key={template} first={template} credits={data.credits} />;
  if (!template) return <Navigate to={hubPath("template")} replace />;
  if (step === "settings") return <Settings key={template} id={template} video={video} hub={hub} />;
  if (step === "preview") return <Preview key={template} id={template} video={video} hub={hub} />;
  if (step === "video") return <Video key={template} id={template} video={video} hub={hub} />;
  return <Navigate to={hubPath()} replace />;
}

// ---------------------------------------------------------------- 1. the hub
function Home({ hub }) {
  const seen = useRef(false), { videos } = hub.data;
  useEffect(() => { if (!seen.current) { seen.current = true; hubTrack("hub_opened"); } }, []);
  const open = videos.find((v) => v.preview === "ready" && v.finish === "none") ?? videos.find((v) => v.finish !== "none" || ["queued", "working"].includes(v.preview));
  return (
    <Frame>
      <div className="mx-auto w-full max-w-[1040px] px-5 pb-10 pt-6 lg:px-8 lg:pb-16 lg:pt-10">
        <section className="rounded-[14px] border border-[#29292e] bg-[#141416] p-6 lg:p-9">
        <h1 className={H1}>Create your first video</h1>
        <p className={`mt-2 max-w-[520px] text-[17px] ${MUTED}`}>Choose a template, describe your idea and preview the first 5 seconds for free.</p>
        <LinkButton to={hubPath("template")} className="mt-6 w-full min-h-[50px] sm:w-auto sm:px-9" data-testid="hub-start">Create your first video</LinkButton>
        {open && <p className="mt-4"><Link className={`inline-flex min-h-[44px] items-center rounded font-semibold underline underline-offset-4 ${RING}`} to={hubPath(open.finish === "none" ? "preview" : "video", open.template)} data-testid="hub-continue">Go on with your {hubTemplate(open.template).name} video</Link></p>}
        </section>
        <h2 className="mt-10 text-[17px] font-semibold">Made with Zyvo</h2>
        <ul className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">
          {HUB_TEMPLATES.map((t) => (
            <li key={t.id}>
              <Link to={hubPath("settings", t.id)} onClick={() => choose(t.id, "example")} className={`group block rounded-[14px] ${RING}`} data-testid={`hub-example-${t.id}`}>
                <span className="relative block">
                  <Loop {...EXAMPLES[t.id]} className="aspect-[9/16] rounded-[14px] border border-[#29292e] transition-colors group-hover:border-[#a3a3ad] motion-reduce:transition-none" />
                  <span aria-hidden="true" className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-black/65"><Play className="ml-0.5 h-3.5 w-3.5 fill-white text-white" /></span>
                </span>
                <span className="mt-2.5 block font-semibold">{t.name}</span>
                <span className={`block text-[14.5px] ${MUTED}`}>{t.line}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}
function choose(template, from) { writeDraft({ template }); hubTrack("hub_template_chosen", { template, from }); }

// ---------------------------------------------------------------- 2. the template
function Template({ first, credits }) {
  const navigate = useNavigate(), [id, setId] = useState(first ?? HUB_TEMPLATES[0].id);
  return (
    <Frame step="template" back={hubPath()} credits={credits}>
      <form id="hub-template-form" className="mx-auto w-full max-w-[640px] px-5 pb-8 pt-9" onSubmit={(e) => { e.preventDefault(); choose(id, "list"); navigate(hubPath("settings", id)); }}>
        <h1 className={H1}>Choose a template</h1>
        <p className={`mt-1.5 text-[16px] ${MUTED}`}>Each one has its own settings. You can change it later.</p>
        <div role="radiogroup" aria-label="Template" className="mt-6 grid gap-2.5">
          {HUB_TEMPLATES.map((t) => {
            const on = id === t.id;
            return (
              <label key={t.id} className={`relative flex cursor-pointer items-center gap-4 rounded-[14px] border p-3 pr-5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#bff264] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[#0c0c0d] motion-reduce:transition-none ${on ? "border-[#ededf0] bg-[#141416]" : "border-[#29292e] hover:bg-[#141416]"}`} data-testid={`hub-template-${t.id}`}>
                <input type="radio" name="template" value={t.id} checked={on} onChange={() => { setId(t.id); writeDraft({ template: t.id }); }} className="absolute inset-0 cursor-pointer opacity-0" />
                <img src={EXAMPLES[t.id].poster} alt="" width="60" height="106" className="h-[106px] w-[60px] shrink-0 rounded-lg object-cover" />
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{t.name}</span><span className={`block ${MUTED}`}>{t.line}</span><span className="mt-1 block text-[14.5px] font-semibold">{t.preview ? "Free 5-second preview" : "Requires a plan"}</span></span>
                <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${on ? "bg-[#bff264]" : "border border-[#a3a3ad]"}`}>{on && <span className="h-2 w-2 rounded-full bg-[#111408]" />}</span>
              </label>
            );
          })}
        </div>
      </form>
      <Bar><div className="mx-auto max-w-[600px]"><Button type="submit" form="hub-template-form" full data-testid="hub-continue">Continue</Button></div></Bar>
    </Frame>
  );
}

// ---------------------------------------------------------------- 3. the settings
function Settings({ id, video, hub }) {
  const t = hubTemplate(id), { data, reload } = hub, navigate = useNavigate();
  const fixed = settingsFixed(video);
  const [typed, setTyped] = useState(() => settingsFor(id, video));
  const [state, setState] = useState({ busy: false, error: null, limit: false });
  const s = fixed ? settingsFor(id, video) : typed;
  const set = (patch) => { const nextS = { ...typed, ...patch }; setTyped(nextS); writeDraft({ template: id, settings: { [id]: nextS } }); if (state.error) setState((x) => ({ ...x, error: null })); };
  useEffect(() => { writeDraft({ template: id }); }, [id]);
  const price = data.prices[priceKeyOf(id, s)], ex = exampleFor(id, s);
  const free = t.preview && data.previewLeft && !fixed;
  const send = async (preview) => {
    const problem = missing(id, s);
    if (problem) { setState({ busy: false, error: problem, limit: false }); return; }
    setState({ busy: true, error: null, limit: false });
    try {
      const r = await hubCall(preview ? "preview" : "save", { template: id, settings: s });
      if (r.result === "limit") { setState({ busy: false, error: null, limit: true }); reload(); return; }
      if (r.result === "used") await hubCall("save", { template: id, settings: s });
      await reload();
      navigate(hubPath("preview", id));
    } catch (e) { setState({ busy: false, error: e.message, limit: false }); }
  };
  const full = free && (state.limit || data.full);
  const rows = [["Template", t.name], id === "scary-stories" ? ["Episodes", `1 of ${s.episodes}`] : ["Length", s.length < 120 ? `${s.length} s` : `${s.length / 60} min`],
    ["Preview", !t.preview ? "Not available" : fixed ? "Made" : free ? (full ? "Used up today" : "Free") : "Already used"], ["Full video", price != null ? `${price} credits` : "Not available now"]];
  return (
    <Frame step="settings" back={hubPath("template")} credits={data.credits}>
      <div className="lg:grid lg:flex-1 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mx-auto w-full max-w-[640px] px-5 pb-10 pt-8">
          <div className="flex items-center gap-3.5">
            <img src={EXAMPLES[id].poster} alt="" width="40" height="71" className="h-[71px] w-10 rounded-md object-cover" />
            <h1 className="min-w-0 flex-1 text-[24px] font-semibold leading-tight tracking-[-0.01em]">{t.name}</h1>
            <LinkButton look="quiet" to={hubPath("template")} className="min-h-[44px] px-4">Change</LinkButton>
          </div>
          {fixed && <div className="mt-6"><Notice title="Your video is made with these settings" testId="hub-fixed">They stay as they are, so the full video starts exactly like the first 5 seconds.</Notice></div>}
          <TemplateSettings id={id} s={s} set={set} prices={data.prices} disabled={fixed || state.busy} />
        </div>
        <aside className="border-t border-[#29292e] px-5 pb-8 pt-7 lg:border-l lg:border-t-0 lg:px-6" aria-label="Summary">
          <div>
            <div className="hidden lg:block"><h2 className="mb-2.5 text-[17px] font-semibold">Example</h2><Loop key={ex.clip} {...ex} alt={`${t.name} example`} className="mb-6 aspect-[9/16] w-[196px] rounded-[14px] border border-[#29292e]" /></div>
            <h2 className="text-[17px] font-semibold">Summary</h2>
            <dl className="mt-3 grid gap-2.5">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className={MUTED}>{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl>
            {id === "scary-stories" && <p className={`mt-2 text-[13.5px] ${MUTED}`}>Each later episode costs {price} credits, when you make it.</p>}
            {full ? <Limit scroll={state.limit} /> : !fixed && <p className={`mt-4 text-[14px] ${MUTED}`}>{!t.preview ? "This template needs a plan." : free ? "You only need a plan to finish the full video." : data.gift ? "You chose a free Reddit Story instead of a preview." : `Your free preview was used on ${hubTemplate(data.previewOf)?.name ?? "another video"}.`}</p>}
          </div>
        </aside>
      </div>
      <Bar>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-end lg:gap-4">
          {state.error && <p role="alert" className="text-[14.5px] text-[#f2a7a7]" data-testid="hub-error">{state.error}</p>}
          {full ? <LimitButtons hub={hub} onContinue={() => send(false)} busy={state.busy} />
            : fixed ? <LinkButton full className="lg:w-[272px]" to={hubPath(video.finish === "none" ? "preview" : "video", id)} data-testid="hub-see">{video.finish === "none" ? "See your preview" : "See your video"}</LinkButton>
              : <Button full className="lg:w-[272px]" busy={state.busy} disabled={price == null} onClick={() => send(free)} data-testid="hub-submit">{free ? "Create free preview" : "Continue"}</Button>}
        </div>
      </Bar>
    </Frame>
  );
}

/** today's free previews are used up: one free Reddit Story (a normal prize), or on to the plans without a preview */
function Limit({ scroll }) {
  const ref = useRef(null);
  useEffect(() => { if (scroll) ref.current?.scrollIntoView({ block: "center" }); }, [scroll]);
  return <div ref={ref} className="mt-5" data-testid="hub-limit"><Notice title="Today's free previews are used up">Take one free Reddit Story instead: a full 60 second video, no plan needed. Or come back tomorrow for the preview; your settings stay here.</Notice></div>;
}
function LimitButtons({ hub, onContinue, busy }) {
  const navigate = useNavigate(), [state, setState] = useState({ busy: false, error: null });
  const take = async () => {
    setState({ busy: true, error: null });
    try {
      const { gift } = await hubCall("gift");
      if (hubDemo()) { await hub.reload(); setState({ busy: false, error: "Demo: here the Reddit Story page opens with the free story." }); return; }
      wheelChanged();
      openPrize({ id: gift.id, template: "clipping-reddit", label: "Free Reddit Story" }, navigate);
    } catch (e) { setState({ busy: false, error: e.message }); hub.reload(); }
  };
  return (
    <>
      {state.error && <p role="alert" className="text-[14.5px] text-[#f2a7a7]">{state.error}</p>}
      <Button look="quiet" full className="order-2 lg:order-none lg:w-auto" busy={busy} disabled={state.busy} onClick={onContinue}>Continue without a preview</Button>
      <Button full className="lg:w-[272px]" busy={state.busy} disabled={busy} onClick={take}>Take the free Reddit Story</Button>
    </>
  );
}

// ---------------------------------------------------------------- 4. preview and pay
/** about how long the full video is, in seconds */
function fullSeconds(id, s) {
  if (id === "scary-stories") return 75;
  if (id === "clipping-reddit") return Math.min(s.length, Math.max(PREVIEW_SECONDS + 1, storySeconds(composeStory(s))));
  return s.length;
}
function Preview({ id, video, hub }) {
  const { data, reload } = hub, t = hubTemplate(id), [broken, setBroken] = useState(false);
  if (!video) return <Navigate to={hubPath("settings", id)} replace />;
  if (video.finish !== "none") return <Navigate to={hubPath("video", id)} replace />;
  const s = settingsFor(id, video), price = data.prices[video.priceKey], ready = video.preview === "ready", ex = exampleFor(id, s);
  const frame = (children) => <Frame step="preview" back={hubPath("settings", id)} credits={data.credits}>{children}</Frame>;
  if (["queued", "working"].includes(video.preview)) return frame(<Making video={video} poster={ex.poster} />);
  if (video.preview === "failed") return frame(<FailedPreview id={id} video={video} hub={hub} />);
  const locked = fullSeconds(id, s) - PREVIEW_SECONDS;
  return frame(
    // on a computer the video takes the height that is left (always 9:16, never cut), so the page needs no scrolling; the
    // right side sets the smallest height, so a very short window scrolls instead of cutting something off
    <div className="mx-auto grid w-full max-w-[960px] gap-8 px-5 pb-6 pt-6 lg:max-h-[760px] lg:flex-1 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14 lg:py-5 lg:[@media(max-height:680px)]:py-3">
      <div className="lg:flex lg:min-h-0 lg:items-center lg:justify-center lg:[container-type:size]">
      <div className="mx-auto w-[216px] lg:mx-0 lg:w-[min(100cqw,calc((100cqh-44px)*9/16))]">
        {ready && !broken ? <Player src={video.previewUrl} label="your preview" autoPlay loop className="aspect-[9/16]" onError={() => { setBroken(true); reload(); }} />
          : ready ? <div className="grid aspect-[9/16] place-items-center rounded-[14px] border border-[#29292e] bg-[#141416] p-4 text-center"><div><p>The preview did not load.</p><Button look="quiet" className="mt-3" onClick={() => { setBroken(false); reload(); }}>Load again</Button></div></div>
            : <Player src={ex.video} poster={ex.poster} label={`the ${t.name} example`} className="aspect-[9/16]" />}
        {ready ? (
          <div data-testid="hub-bar">
            <div className="mt-3 flex gap-1" aria-hidden="true"><span className="h-1.5 rounded-full bg-[#bff264]" style={{ flexGrow: PREVIEW_SECONDS, minWidth: 14 }} /><span className="h-1.5 rounded-full bg-[#29292e]" style={{ flexGrow: locked }} /></div>
            <p className="mt-2 flex justify-between text-[14px]"><span>{mmss(PREVIEW_SECONDS)} ready</span><span className={`inline-flex items-center gap-1.5 ${MUTED}`}><Lock className="h-3.5 w-3.5" aria-hidden="true" />about {mmss(locked)} locked</span></p>
          </div>
        ) : <p className={`mt-2.5 text-center text-[14px] ${MUTED}`}>An example, not your video</p>}
      </div>
      </div>
      <div className="lg:self-center">{data.paid ? <CreditsPanel template={id} price={price} credits={data.credits} hasPreview={ready} reload={reload} /> : <PayPanel template={id} price={price} hasPreview={ready} reload={reload} />}</div>
    </div>,
  );
}
function Making({ video, poster }) {
  const [since] = useState(() => Date.now()), [now, setNow] = useState(since);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const long = now - since > 60_000;
  return (
    <div className="mx-auto max-w-[420px] px-5 pb-14 pt-8 text-center" data-testid="hub-making">
      <div className="relative mx-auto aspect-[9/16] w-[216px] overflow-hidden rounded-[14px] border border-[#29292e] bg-[#141416]">
        {poster && <img src={poster} alt="" className="h-full w-full scale-110 object-cover opacity-25 blur-xl" />}
        <span className="absolute inset-x-6 top-1/2 h-1 overflow-hidden rounded-full bg-[#29292e]"><span className="block h-full w-1/3 animate-pulse rounded-full bg-[#bff264] motion-reduce:animate-none" /></span>
      </div>
      <div role="status">
        <h1 className="mt-6 text-[24px] font-semibold">{video.preview === "queued" ? "Your preview starts in a moment" : "Making your first 5 seconds"}</h1>
        <p className={`mt-2 ${MUTED}`}>{long ? "This takes longer than usual: others are being made too. It keeps going when you leave, and you find it in your Library." : "This usually takes less than a minute. You can leave this page; the preview will be in your Library."}</p>
      </div>
    </div>
  );
}
function FailedPreview({ id, video, hub }) {
  const navigate = useNavigate(), [state, setState] = useState({ busy: false, error: null, on: false });
  if (state.on) { const s = settingsFor(id, video); return <div className="mx-auto max-w-[560px] px-5 pb-14 pt-8">{hub.data.paid ? <CreditsPanel template={id} price={hub.data.prices[video.priceKey]} credits={hub.data.credits} hasPreview={false} reload={hub.reload} /> : <PayPanel template={id} price={hub.data.prices[priceKeyOf(id, s)]} hasPreview={false} reload={hub.reload} />}</div>; }
  const again = async () => {
    setState({ busy: true, error: null });
    try {
      const r = await hubCall("preview", { template: id, settings: settingsFor(id, video) });
      await hub.reload();
      setState({ busy: false, error: r.result === "limit" ? "Today's free previews are used up. Your second try is kept for tomorrow." : null });
    } catch (e) { setState({ busy: false, error: e.message }); }
  };
  return (
    <div className="mx-auto max-w-[560px] px-5 pb-14 pt-10" data-testid="hub-preview-failed">
      <Notice tone="bad" title={video.refused ? "We could not write a story about that idea" : "Your preview did not work"} actions={<>
        {video.retry && !video.refused && <Button busy={state.busy} onClick={again}>Try once more</Button>}
        {video.retry && <Button look={video.refused ? "lime" : "quiet"} onClick={() => navigate(hubPath("settings", id))}>Change the settings</Button>}
        <Button look="quiet" onClick={() => setState({ ...state, on: true })}>Continue without a preview</Button>
      </>}>
        {video.refused ? "Change the idea, or leave it empty and we write one. " : "Something went wrong on our side. It cost you nothing. "}{video.retry ? "You have one more free try." : "Both free tries are used."}
      </Notice>
      {state.error && <p role="alert" className="mt-3 text-[#f2a7a7]">{state.error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- 5. after the payment
function Video({ id, video, hub }) {
  const { data, reload } = hub, t = hubTemplate(id), [params, setParams] = useSearchParams(), justPaid = params.get("paid") === "1";
  const asked = useRef(false);
  const arrived = !justPaid || hubDemo() ? data.paid : data.paid && purchaseArrived({ plan_code: data.plan, credit_balance: data.credits }, readPendingCheckout()) !== false;
  const waiting = justPaid && video?.finish === "none", price = data.prices[video?.priceKey];
  // the credits land a few seconds after the payment: look again until they are there, then start at once (the server's
  // timer does the same within a minute when this page is closed)
  useEffect(() => {
    if (!justPaid || !video) return undefined;
    if (video.finish !== "none") { clearPendingCheckout(); setParams((p) => { p.delete("paid"); return p; }, { replace: true }); return undefined; }
    if (arrived && !asked.current) { asked.current = true; clearPendingCheckout(); hubCall("finish", { template: id }).then(reload, reload); return undefined; }
    const i = setTimeout(reload, 2500);
    return () => clearTimeout(i);
  }, [justPaid, arrived, video, data, id, reload, setParams]);
  const [since] = useState(() => Date.now());
  if (!video) return <Navigate to={hubPath("settings", id)} replace />;
  if (video.finish === "none" && !waiting) return <Navigate to={hubPath("preview", id)} replace />;
  const box = (children) => <Frame step="video" back="/workspace/creations" credits={data.credits}><div className="mx-auto max-w-[560px] px-5 pb-14 pt-8">{children}</div></Frame>;
  const library = <LinkButton look="quiet" to="/workspace/creations">Open your Library</LinkButton>;

  if (video.finish === "done") return box(
    <div className="text-center" data-testid="hub-video-done">
      <h1 className="text-[28px] font-semibold leading-tight">Your video is ready</h1>
      {video.videoUrl && <Player src={video.videoUrl} label="your video" className="mx-auto mt-6 aspect-[9/16] w-[260px]" onError={reload} />}
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">{video.videoUrl && <a href={video.videoUrl} target="_blank" rel="noreferrer" download className={`inline-flex min-h-[46px] items-center rounded-[10px] bg-[#bff264] px-5 font-semibold text-[#111408] hover:bg-[#cdf785] ${RING}`}>Download</a>}{library}</div>
      {id === "scary-stories" && <p className={`mt-5 ${MUTED}`}>Episode 2 is waiting in <Link to={`/create/scary/${video.jobId}`} className="font-semibold text-[#ededf0] underline underline-offset-4">your series</Link>.</p>}
    </div>,
  );
  if (video.finish === "failed") return box(
    <Notice tone="bad" testId="hub-video-failed" title="Your video could not be finished" actions={<><LinkButton to={TEMPLATE_PAGE[id]}>Make it again</LinkButton>{library}</>}>
      Something went wrong on our side. {video.charged ? `The ${video.price} credits it took are back on your account.` : "No credits were taken for it."} You have {data.credits.toLocaleString("en-US")} credits.
    </Notice>,
  );
  const slow = waiting && Date.now() - since > 45_000;
  return box(
    <div className="text-center" data-testid={waiting ? "hub-video-paid" : "hub-video-making"}>
      <img src={exampleFor(id, video.settings).poster} alt="" className="mx-auto aspect-[9/16] w-[180px] rounded-[14px] object-cover opacity-30" />
      <div role="status">
        <h1 className="mt-6 text-[26px] font-semibold leading-tight">{waiting ? "Payment received" : video.waiting ? "Getting your video started" : "Finishing your video"}</h1>
        <p className={`mt-2 ${MUTED}`}>{waiting ? (slow ? "Your credits take longer than usual to arrive. You don't need to pay again: your video starts by itself when they are here." : "Your credits arrive in a few seconds, then your video starts.") : `Your ${t.name} video is being made${video.price ?? price ? ` for ${video.price ?? price} credits` : ""}. You can close this page: it will be in your Library, and nothing more is charged.`}</p>
      </div>
      {!waiting && <div className="mx-auto mt-5 h-1.5 max-w-[320px] overflow-hidden rounded-full bg-[#29292e]" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={video.progress ?? 0}><span className="block h-full rounded-full bg-[#bff264] transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${Math.max(3, video.progress ?? 0)}%` }} /></div>}
      <div className="mt-6">{library}</div>
    </div>,
  );
}
const TEMPLATE_PAGE = { "scary-stories": "/create/short-form?template=the-witness", "nightmare-wheel": "/create/nightmare-wheel", "in-this-town": BLOCKY_WORLDS_PATH, "clipping-reddit": "/create/clipping?new=1&t=clipping-reddit" };
