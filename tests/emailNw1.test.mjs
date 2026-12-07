import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { emailFooter } from "../supabase/functions/_shared/emailRules.js";
import { CAMPAIGNS, NW_URL } from "../supabase/functions/_shared/campaigns.js";

// "This one is going viral" (owner, 2026-12-07): plain, one link (the Nightmare Wheel page) plus the unsubscribe.
const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\r/g, "");
const footer = emailFooter({ unsubscribeUrl: "https://www.tryzyvo.com/unsubscribe?u=1&t=2", why: "why", plain: true });
const TEXT = "Hey,\n\nIt's Niko from Zyvo.\n\nWe just dropped a new horror template called Nightmare Wheel, and the videos are blowing up right now.\n\nYour first horror short is completely free. Just open the link, sign in, and make one.\n\nMake yours here: tryzyvo.com/create/nightmare-wheel\n\nSend me what you make, I want to see it.\n\nNiko\n\n--\n";

test("nw1: the owner's text, one link to Nightmare Wheel", () => {
  const c = CAMPAIGNS.nw1;
  assert.equal(c.from, "Niko <niko@tryzyvo.com>");
  assert.equal(c.subject, "this one is going viral");
  assert.equal(c.linkTo, "nw");
  assert.equal(NW_URL, "https://www.tryzyvo.com/create/nightmare-wheel");
  const m = c.render(footer, { link: NW_URL });
  assert.ok(m.text.startsWith(TEXT), m.text.slice(0, 900));
  assert.equal([...m.html.matchAll(/<a href=/g)].length, 2);
  assert.doesNotMatch(m.html, /<img|<table|utm_/i);
  assert.match(read("supabase/functions/campaign-sender/index.ts"), /if \(def\.linkTo === "nw"\) return NW_URL;/);
});

test("nw1 pick + rules", () => {
  const sql = read("supabase/migrations/20261231150000_nw1.sql");
  assert.match(sql, /v_min_unopened int := case when p_kind = 'campaign:nw1' then 3 else 2 end/);
  assert.match(sql, /select \*, \(mk >= 3 and not any_open\) unengaged from g/);
  assert.match(sql, /case when ro_t is not null then 1 when cb_t is not null then 2 when mk = 0 then 3 else 4 end/);
  assert.match(sql, /where not unengaged;/);
  assert.match(sql, /p\.email_updates is true/);
  assert.match(sql, /e\.sent_at > p_ends - interval '24 hours'/);
  assert.match(sql, /\('nw1', 'waiting', 0, timestamptz '2026-12-07 10:00\+00', timestamptz '2026-12-07 18:00\+00', null\)/);
  assert.match(sql, /'nw1-seeds', '45 9 7 12 \*'/);
  assert.match(sql, /'nw1-only-today', '5 18 7 12 \*'/);
});
