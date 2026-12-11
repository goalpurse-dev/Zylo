// spin1: the launch email (owner, 2026-12-10): the free wheel spin, Fri 11 Dec 13:00–18:00 Finnish.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAMPAIGNS, SPIN_URL, SPIN_GIF, SPIN1_FROM, SPIN1_PREVIEW } from "../supabase/functions/_shared/campaigns.js";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";

const footer = emailFooter({ unsubscribeUrl: "https://example.invalid/unsub?t=1", why: "why" });
const render = (o = {}) => CAMPAIGNS.spin1.render(footer, { link: SPIN_URL, ...o });

test("spin1: from tryzyvo.com (not notify.tryzyvo.com), the owner's subject, opens tracked, the spin link", () => {
  const d = CAMPAIGNS.spin1;
  assert.equal(d.from, SPIN1_FROM);
  assert.equal(d.from, "Niko <niko@tryzyvo.com>"); // the same From as nw1 and scary1 (Resend log, 2026-12-11)
  assert.equal(d.from, CAMPAIGNS.nw1.from);
  assert.equal(d.replyTo, CAMPAIGNS.nw1.replyTo);
  assert.match(d.from, /@tryzyvo\.com>$/);
  assert.doesNotMatch(d.from, /notify\.|mail\./);
  assert.equal(d.subject, "We added a spin to your account");
  assert.equal(d.linkTo, "spin");
  assert.equal(d.opensTracked, true);
  assert.equal(SPIN_URL, "https://www.tryzyvo.com/?spin=1&utm_source=email&utm_medium=email&utm_campaign=launch_dec_spin");
});

test("spin1: every site link is the spin link; the unsubscribe and the footer's tryzyvo.com are the only others", () => {
  const { html, text } = render();
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.equal(hrefs.filter((h) => h === SPIN_URL).length, 3); // the picture + 2 buttons
  assert.deepEqual(hrefs.filter((h) => h !== SPIN_URL).sort(), ["https://example.invalid/unsub?t=1", "https://www.tryzyvo.com"].sort());
  assert.equal((text.match(/\?spin=1/g) ?? []).length, 2);
  assert.match(text, /Unsubscribe: https:\/\/example\.invalid\/unsub/);
  assert.ok(html.includes(SPIN_GIF));
  assert.ok(html.includes(SPIN1_PREVIEW)); // the preview text
  assert.equal((html.match(/Spin the wheel<\/a>/g) ?? []).length, 2);
});

test("spin1: the grand prize is named only while it can be won", () => {
  assert.doesNotMatch(render().html, /In This Town/);
  assert.doesNotMatch(render({ townPrize: false }).text, /grand prize/);
  assert.match(render({ townPrize: true }).html, /a rare grand prize: a full In This Town video\./);
  assert.match(render({ townPrize: true }).text, /grand prize/);
});

test("spin1: the expiry line names the day (the gift spins end Thu 17 Dec), not 7 days", () => {
  const { text } = render();
  assert.match(text, /expires next Thursday/);
  assert.doesNotMatch(text, /7 days/);
});

test("campaign-sender: the spin link, and the town prize switch for the real send, the test and the seed", () => {
  const src = readFileSync(new URL("../supabase/functions/campaign-sender/index.ts", import.meta.url), "utf8");
  assert.match(src, /def\.linkTo === "spin"\) return SPIN_URL/);
  assert.equal((src.match(/townPrize: townPrizeOn\(\)/g) ?? []).length, 2);
  assert.match(src, /Deno\.env\.get\("WHEEL_TOWN_PRIZE"\) \?\? "off"/);
});

test("spin1 migration: only gift-spin holders, groups 1–4 over 3 hours, group 5 behind the brake, only Friday", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261231180000_spin1.sql", import.meta.url), "utf8");
  assert.match(sql, /w\.source = 'email-launch-dec' and w\.prize is null and w\.expires_at > p_ends/);
  assert.match(sql, /v_group5_ok boolean := \(p_kind = 'campaign:spin1'\)/);
  assert.doesNotMatch(sql, /p_kind = 'campaign:nw1'/);
  assert.match(sql, /c\.starts_at \+ interval '3 hours' \*/);
  assert.match(sql, /when grp = 5 then c\.ends_at \+ interval '1 day'/);
  assert.match(sql, /if v_rate >= 0\.05 then/);
  assert.match(sql, /'spin1', 'waiting', 0, timestamptz '2026-12-11 11:00\+00', timestamptz '2026-12-11 16:00\+00'/);
  assert.match(sql, /'spin1-only-today', '5 16 11 12 \*'/);
  assert.match(sql, /'spin1-seeds', '45 10 11 12 \*'/);
});

test("spin1 (owner 2026-12-11): no provider check, 2 per tick", () => {
  assert.equal(CAMPAIGNS.spin1.skipProviderCheck, true);
  assert.equal(CAMPAIGNS.spin1.perTick, 2);
  const src = readFileSync(new URL("../supabase/functions/campaign-sender/index.ts", import.meta.url), "utf8");
  assert.ok(src.includes("Math.min(Number(def.perTick ?? 1), 3)"));
});
