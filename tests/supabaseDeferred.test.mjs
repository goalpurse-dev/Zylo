// The deferred Supabase client (src/lib/supabaseDeferred.js): everything the site does with the real client must work the
// same while the real one is still loading, and after.
import test from "node:test";
import assert from "node:assert/strict";
import { makeDeferredClient } from "../src/lib/supabaseDeferred.js";

// a tiny stand-in for supabase-js: lazy query builders (run on then), channels, auth listeners, rpc
function fakeClient(log) {
  class Builder {
    constructor(table) { this.table = table; this.filters = []; }
    select(cols) { this.cols = cols; return this; }
    eq(k, v) { this.filters.push(`${k}=${v}`); return this; }
    then(res, rej) { log.push(`fetch ${this.table} ${this.cols} [${this.filters.join(",")}]`); return Promise.resolve({ data: [this.table, ...this.filters], error: null }).then(res, rej); }
  }
  const listeners = new Set();
  return {
    from: (t) => new Builder(t),
    rpc: (name) => { log.push(`rpc ${name}`); return Promise.resolve({ data: 21000, error: null }); },
    auth: {
      getSession() { log.push("getSession"); return Promise.resolve({ data: { session: null } }); },
      onAuthStateChange(cb) { listeners.add(cb); log.push("listen"); return { data: { subscription: { unsubscribe: () => { listeners.delete(cb); log.push("unlisten"); } } } }; },
      _count: () => listeners.size,
    },
    channel(name) { const ch = { name, on() { return ch; }, subscribe() { log.push(`subscribe ${name}`); return ch; } }; return ch; },
    removeChannel(ch) { log.push(`remove ${ch.name}`); return Promise.resolve("ok"); },
    storage: { from: (b) => ({ getPublicUrl: (p) => ({ data: { publicUrl: `REAL/${b}/${p}` } }) }) },
  };
}

test("a query built in steps before the client loads still runs once, with every filter", async () => {
  const log = [];
  const { client } = makeDeferredClient(() => new Promise((r) => setTimeout(() => r(fakeClient(log)), 20)));
  const q = client.from("jobs").select("id");
  q.eq("user_id", "u1");
  const { data } = await q;
  assert.deepEqual(data, ["jobs", "user_id=u1"]);
  assert.deepEqual(log, ["fetch jobs id [user_id=u1]"], "one request, filters applied");
});

test("calls nobody awaits still happen, in order; channels can be removed later", async () => {
  const log = [];
  const d = makeDeferredClient(() => Promise.resolve(fakeClient(log)));
  const ch = d.client.channel("credits").on("postgres_changes", {}, () => {}).subscribe();
  const { data: { subscription } } = d.client.auth.onAuthStateChange(() => {});
  await d.load();
  assert.deepEqual(log, ["subscribe credits", "listen"]);
  subscription.unsubscribe();
  await d.client.removeChannel(ch);
  assert.deepEqual(log, ["subscribe credits", "listen", "unlisten", "remove credits"], "the SAME listener and channel, not new ones");
});

test("after it has loaded, the client is the real one (rpc, auth, storage)", async () => {
  const log = [];
  const d = makeDeferredClient(() => Promise.resolve(fakeClient(log)), { url: "https://x.supabase.co" });
  await d.load();
  assert.equal(d.isLoaded(), true);
  assert.equal((await d.client.rpc("public_creator_count")).data, 21000);
  assert.equal(d.client.storage.from("b").getPublicUrl("p.png").data.publicUrl, "REAL/b/p.png");
});

test("getPublicUrl is answered at once, before the client loads (the site reads it synchronously)", () => {
  let loaded = false;
  const d = makeDeferredClient(() => { loaded = true; return Promise.resolve({}); }, { url: "https://x.supabase.co" });
  const { data: { publicUrl } } = d.client.storage.from("avatars").getPublicUrl("/u1/me pic.png");
  assert.equal(publicUrl, "https://x.supabase.co/storage/v1/object/public/avatars/u1/me%20pic.png");
  assert.equal(loaded, false, "no download just for a URL");
});

test("errors reach the caller who awaits; a failed call nobody awaits never breaks the others", async () => {
  const log = [];
  const real = fakeClient(log);
  real.rpc = () => Promise.reject(new Error("boom"));
  const d = makeDeferredClient(() => Promise.resolve(real));
  d.client.from("x").select("*").explode(); // not a function: must not stop the queue
  await assert.rejects(async () => { await d.client.rpc("nope"); }, /boom/);
  const r = await d.client.auth.getSession();
  assert.equal(r.data.session, null);
});

test("the site's client file uses it, and nothing imports the real client directly", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/lib/supabaseClient.ts", import.meta.url), "utf8");
  assert.match(src, /makeDeferredClient\(\s*\(\) => import\("\.\/supabaseReal"\)/);
  const { execSync } = await import("node:child_process");
  const direct = execSync("git grep -l supabaseReal -- src", { cwd: new URL("..", import.meta.url) }).toString().trim().split("\n").filter(Boolean);
  assert.deepEqual(direct.sort(), ["src/lib/supabaseClient.ts", "src/lib/supabaseReal.ts"].sort().filter((f) => direct.includes(f)), String(direct));
});
