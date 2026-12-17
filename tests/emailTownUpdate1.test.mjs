import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";
import { CAMPAIGNS, TOWN_URL } from "../supabase/functions/_shared/campaigns.js";

// "In this town got a big update" (owner, 2026-11-29): plain, one link (the In This Town page) plus the unsubscribe.
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r\n/g, "\n");
const footer = emailFooter({ unsubscribeUrl: "https://www.tryzyvo.com/unsubscribe?u=1&t=2", why: "why", plain: true });
const TEXT = "Hey,\n\nIt's Niko from Zyvo.\n\nA lot of you tried In This Town and told me what wasn't working. So I rebuilt it.\n\nWhat's new:\n- A new engine, so every scene looks much better\n- You see the scenes before your video is made, and can tell it what to change\n- Videos are now 60 to 120 seconds\n\nYou can try the first 10 seconds free.\n\nTry it here: tryzyvo.com/workspace/in-this-town\n\nSend me what you make, I want to see it.\n\nNiko\n\n--\n";

test("town_update1: the owner's text, the free-10-seconds line, one link to In This Town", () => {
  const c = CAMPAIGNS.town_update1;
  assert.equal(c.from, "Niko <niko@tryzyvo.com>");
  assert.equal(c.subject, "in this town got a big update");
  assert.equal(c.linkTo, "town");
  assert.equal(c.plain, true);
  assert.equal(c.opensTracked, true);
  assert.notEqual(c.skipProviderCheck, true);
  const m = c.render(footer, { link: TOWN_URL });
  assert.ok(m.text.startsWith(TEXT), m.text.slice(0, 900));
  assert.equal([...m.html.matchAll(/<a href=/g)].length, 2, "the page link plus the unsubscribe");
  assert.match(m.html, /What&#39;s new:<br>- A new engine, so every scene looks much better<br>- You see the scenes/);
  assert.match(m.html, /<a href="https:\/\/www\.tryzyvo\.com\/workspace\/in-this-town"[^>]*>tryzyvo\.com\/workspace\/in-this-town<\/a>/);
  assert.doesNotMatch(m.html, /<img|<table|utm_/i);
});

test("the older plain emails are unchanged by the line-break support (no line breaks in them)", () => {
  const m = CAMPAIGNS.town_free2.render(footer, { link: "https://www.tryzyvo.com/x" });
  assert.doesNotMatch(m.html.split("margin:28px")[0], /<br>/);
});

test("town_update1 pick: 5 groups in order, group 5 only after the 5% check, the rules", () => {
  const sql = read("supabase/migrations/20261230100000_town_update1.sql");
  assert.match(sql, /q\.campaign in \('town_early1', 'town_launch1', 'town_launch2', 'town_free1', 'town_free2'\)/);
  assert.match(sql, /case when unengaged then 5 when town_t is not null then 1 when cb_t is not null then 2 when ro_t is not null then 3 else 4 end/);
  assert.match(sql, /p\.email_updates is true/);
  assert.match(sql, /not exists \(select 1 from email_suppressions s/);
  assert.match(sql, /e\.sent_at > p_ends - interval '24 hours'/);
  assert.match(sql, /e\.kind = 'campaign:' \|\| p_campaign\)/);
  assert.match(sql, /o\.t > d\.t \+ interval '30 seconds'/);
  assert.match(sql, /case when grp = 5 then c\.ends_at \+ interval '1 day'/, "group 5 waits for the check");
  assert.match(sql, /if v_rate >= 0\.05 then/);
  assert.match(sql, /reason = 'g14_gmail_opens_under_5pct'/);
  assert.match(sql, /q\.email like '%@gmail\.com'/);
  assert.match(sql, /v_group5_ok boolean := \(p_kind = 'campaign:town_update1'\)/);
  assert.match(sql, /if not v_group5_ok\n\s+and \(select count\(\*\) from email_sends/);
  assert.doesNotMatch(sql, /v_no_rules/, "the town_free2 exception is gone");
  assert.match(sql, /\('town_update1', 'approved', 0, timestamptz '2026-11-30 11:00\+00', timestamptz '2026-11-30 18:00\+00', null\)/);
  assert.match(sql, /fill_town_update1\('town_update1', 5000\)/);
  assert.match(sql, /'town-update1-seeds', '30 10 30 11 \*'/);
  assert.match(sql, /'town-update1-pace-on', '59 10 30 11 \*'/);
  assert.match(sql, /'town-update1-pace-back', '10 18 30 11 \*'/);
  assert.match(sql, /'town-update1-only-today', '5 18 30 11 \*'/);
});
