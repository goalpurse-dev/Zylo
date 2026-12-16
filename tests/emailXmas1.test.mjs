// xmas1: the Christmas email (owner, 2026-12-16): Thu 17 Dec 12:00–17:00 Finnish, plain, one link to /pricing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAMPAIGNS, ROOT_NIKO, XMAS_URL, XMAS1_LINES, XMAS1_SIGNATURE } from "../supabase/functions/_shared/campaigns.js";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";

const footer = emailFooter({ unsubscribeUrl: "https://example.invalid/unsub?t=1", why: "why" });
const render = () => CAMPAIGNS.xmas1.render(footer, { link: XMAS_URL });

test("xmas1: from Niko <niko@tryzyvo.com> like the past campaigns, the owner's subject, plain, opens tracked", () => {
  const d = CAMPAIGNS.xmas1;
  assert.equal(d.from, "Niko <niko@tryzyvo.com>");
  assert.equal(d.from, ROOT_NIKO);
  assert.equal(d.from, CAMPAIGNS.nw1.from);
  assert.equal(d.replyTo, CAMPAIGNS.nw1.replyTo);
  assert.doesNotMatch(d.from, /notify\.|mail\./);
  assert.equal(d.subject, "a little christmas gift from me");
  assert.equal(d.plain, true);
  assert.equal(d.opensTracked, true);
  assert.equal(d.linkTo, "xmas");
  assert.equal(XMAS_URL, "https://www.tryzyvo.com/pricing?utm_source=email&utm_medium=email&utm_campaign=xmas_dec");
});

test("xmas1: the owner's text word for word, no images, one link (+ the unsubscribe and the footer's tryzyvo.com)", () => {
  const { html, text } = render();
  assert.deepEqual(XMAS1_LINES, [
    "Hey,",
    "It's Niko from Zyvo.",
    "A lot happened on Zyvo this month:\n- Nightmare Wheel, the horror shorts that are going viral\n- Scary Stories, horror stories in episodes\n- Clipping: Reddit Story and Document Story videos",
    "For Christmas, you get 20% off your first month on any plan, until 24 December.",
    "Pick yours here: tryzyvo.com",
  ]);
  assert.equal(XMAS1_SIGNATURE, "Merry Christmas,\nNiko");
  assert.doesNotMatch(html, /<img/i);
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.equal(hrefs.filter((h) => h === XMAS_URL).length, 1);
  assert.deepEqual(hrefs.filter((h) => h !== XMAS_URL).sort(), ["https://example.invalid/unsub?t=1", "https://www.tryzyvo.com"].sort());
  assert.ok(html.includes(">tryzyvo.com/pricing</a>"));
  assert.ok(html.includes("Merry Christmas,<br>Niko"));
  assert.ok(html.includes("this month:<br>- Nightmare Wheel"));
  assert.match(text, /Pick yours here: tryzyvo\.com\/pricing\?utm_source=email/);
  assert.match(text, /Merry Christmas,\nNiko/);
  assert.match(text, /Unsubscribe: https:\/\/example\.invalid\/unsub/);
});

test("xmas1: other plain emails keep their link text and one-line signature", () => {
  const { html } = CAMPAIGNS.nw1.render(footer, { link: "https://www.tryzyvo.com/create/nightmare-wheel" });
  assert.ok(html.includes(">tryzyvo.com/create/nightmare-wheel</a>"));
  assert.doesNotMatch(html, /<br>Niko/);
});

test("campaign-sender: the xmas link; xmas1 skips the Runware/voice start check (the link needs neither), 2 per tick", () => {
  const src = readFileSync(new URL("../supabase/functions/campaign-sender/index.ts", import.meta.url), "utf8");
  assert.match(src, /def\.linkTo === "xmas"\) return XMAS_URL/);
  assert.equal(CAMPAIGNS.xmas1.skipProviderCheck, true);
  assert.equal(CAMPAIGNS.xmas1.perTick, 2);
});

test("xmas1 migration: no active paid plan, groups 1–4 over 3 hours, group 5 behind the brake, only Thursday 12–17", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20270104100000_xmas1.sql", import.meta.url), "utf8");
  assert.match(sql, /v_group5_ok boolean := \(p_kind = 'campaign:xmas1'\)/);
  assert.doesNotMatch(sql, /p_kind = 'campaign:spin1'/);
  assert.doesNotMatch(sql, /wheel_spins/);
  assert.match(sql, /coalesce\(nullif\(lower\(btrim\(p\.plan_code\)\), ''\), 'free'\) = 'free'/);
  assert.match(sql, /not \(p\.stripe_subscription_id is not null and coalesce\(p\.stripe_subscription_status, 'active'\) in \('active', 'paid', 'trialing', 'past_due'\)\)/);
  assert.match(sql, /c\.starts_at \+ interval '3 hours' \*/);
  assert.match(sql, /when grp = 5 then c\.ends_at \+ interval '1 day'/);
  assert.match(sql, /if v_rate >= 0\.05 then/);
  assert.match(sql, /complaint_before_group5/);
  assert.match(sql, /'xmas1', 'waiting', 0, timestamptz '2026-12-17 10:00\+00', timestamptz '2026-12-17 15:00\+00'/);
  assert.match(sql, /'xmas1-seeds', '30 9 17 12 \*'/);
  assert.match(sql, /'xmas1-only-today', '5 15 17 12 \*'/);
  assert.match(sql, /when p_campaign = 'xmas1' then interval '500 milliseconds'/);
});
