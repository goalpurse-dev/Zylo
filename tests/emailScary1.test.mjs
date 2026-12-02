import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";
import { CAMPAIGNS, SCARY_URL } from "../supabase/functions/_shared/campaigns.js";

// "We just made something scary" (owner, 2026-12-02): plain, one link (the Scary Stories page) plus the unsubscribe.
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const footer = emailFooter({ unsubscribeUrl: "https://www.tryzyvo.com/unsubscribe?u=1&t=2", why: "why", plain: true });
const TEXT = "Hey,\n\nIt's Niko from Zyvo.\n\nHorror story shorts are pulling millions of views right now, so we built a template for them.\n\nIt's called Scary Stories. Give it an idea and it makes a full horror story in episodes, up to 5 parts, so people keep coming back for the next one.\n\nMake your first one here: tryzyvo.com/create/short-form?template=the-witness\n\nSend me what you make, I want to see it.\n\nNiko\n\n--\n";

test("scary1: the owner's text, one link to Scary Stories", () => {
  const c = CAMPAIGNS.scary1;
  assert.equal(c.from, "Niko <niko@tryzyvo.com>");
  assert.equal(c.subject, "we just made something scary");
  assert.equal(c.linkTo, "scary");
  assert.equal(c.plain, true);
  assert.equal(c.opensTracked, true);
  assert.equal(SCARY_URL, "https://www.tryzyvo.com/create/short-form?template=the-witness");
  const m = c.render(footer, { link: SCARY_URL });
  assert.ok(m.text.startsWith(TEXT), m.text.slice(0, 900));
  assert.equal([...m.html.matchAll(/<a href=/g)].length, 2, "the page link plus the unsubscribe");
  assert.match(m.html, /<a href="https:\/\/www\.tryzyvo\.com\/create\/short-form\?template=the-witness"/);
  assert.doesNotMatch(m.html, /<img|<table|utm_/i);
});

test("the sender maps linkTo scary to the Scary Stories page", () => {
  assert.match(read("supabase/functions/campaign-sender/index.ts"), /if \(def\.linkTo === "scary"\) return SCARY_URL;/);
});

test("scary1 pick + rules", () => {
  const sql = read("supabase/migrations/20261231120000_scary1.sql");
  assert.match(sql, /q\.campaign in \('town_early1', 'town_launch1', 'town_launch2', 'town_free1', 'town_free2', 'town_update1'\)/);
  assert.match(sql, /case when unengaged then 5 when town_t is not null then 1 when cb_t is not null then 2 when ro_t is not null then 3 else 4 end/);
  assert.match(sql, /p\.email_updates is true/);
  assert.match(sql, /not exists \(select 1 from email_suppressions s/);
  assert.match(sql, /e\.sent_at > p_ends - interval '24 hours'/);
  assert.match(sql, /e\.kind = 'campaign:' \|\| p_campaign\)/);
  assert.match(sql, /case when grp = 5 then c\.ends_at \+ interval '1 day'/);
  assert.match(sql, /if v_rate >= 0\.05 then/);
  assert.match(sql, /v_group5_ok boolean := \(p_kind = 'campaign:scary1'\)/);
  assert.doesNotMatch(sql, /campaign:town_update1/);
  assert.match(sql, /when p_campaign = 'scary1' then interval '2 seconds'/);
  assert.match(sql, /\('scary1', 'waiting', 0, timestamptz '2026-12-03 11:00\+00', timestamptz '2026-12-03 18:00\+00', null\)/);
  assert.match(sql, /'scary1-go-check', '40 9 3 12 \*'/);
  assert.match(sql, /'scary1-seeds', '30 10 3 12 \*'/);
  assert.match(sql, /'scary1-pace-on', '59 10 3 12 \*'/);
  assert.match(sql, /'scary1-pace-back', '10 18 3 12 \*'/);
  assert.match(sql, /'scary1-only-today', '5 18 3 12 \*'/);
});

test("scary1 pace headroom: 1 s gap, 2 s tick for the day", () => {
  const sql = read("supabase/migrations/20261231130000_scary1_pace.sql");
  assert.match(sql, /when p_campaign = 'scary1' then interval '1 second'/);
  assert.match(sql, /replace\(command, '''3 seconds''', '''2 seconds'''\)\) from cron\.job where jobname = 'scary1-pace-on'/);
});
