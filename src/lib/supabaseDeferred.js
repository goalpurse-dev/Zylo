// A stand-in for the Supabase client that loads the real one only when it is first used (owner 2026-11-26: the client
// is ~165 KB of the first download). Plain JS so the Node tests can check it with a fake client.
//
// Everything written against the real client keeps working:
//   - Before the real client is there, each property read / call becomes a recorded step. Calls are replayed IN THE
//     ORDER THEY WERE MADE once it loads, so `q = supabase.from("t").select(); q.eq("a", 1); await q` still filters.
//   - `await <anything>` waits for the client, then resolves to the real value (a query runs once, not twice).
//   - Calls nobody awaits (subscribe(), unsubscribe(), removeChannel(...)) still happen, in order, on load.
//   - Once loaded, every recorded step behaves as the real object it stands for (no more recording).
//   - storage.from(b).getPublicUrl(p) is answered at once (its value is used synchronously all over the site).
export function makeDeferredClient(load, { url = "" } = {}) {
  let real = null;
  let loading = null;
  const queue = []; // nodes to run in order once loaded: { node, then?: [res, rej] }
  const NODE = Symbol("deferred-node");

  const start = () => (loading ??= Promise.resolve().then(load).then((client) => {
    real = client;
    for (const item of queue.splice(0)) {
      try {
        const value = evaluate(item.node);
        if (item.then) Promise.resolve(value).then(...item.then);
        else if (value instanceof Promise) value.catch(() => {}); // a call nobody awaited: its own callers see errors
      } catch (e) { if (item.then) item.then[1](e); }
    }
    return client;
  }));

  // the real value a node stands for (only once loaded); memoized, so every step runs exactly once
  function evaluate(node) {
    if (node.done) return node.value;
    const { parent, op } = node;
    let value;
    if (!parent) value = real;
    else {
      const base = evaluate(parent);
      if (op.get !== undefined) value = base?.[op.get];
      else {
        const holder = parent.parent ? evaluate(parent.parent) : real; // `this` for the call
        value = base.apply(holder, op.args.map(unwrap));
      }
    }
    node.done = true; node.value = value;
    return value;
  }
  const unwrap = (a) => (a && a[NODE] ? evaluate(a[NODE]) : a);

  const publicUrl = (bucket, path) => ({ data: { publicUrl: encodeURI(`${url}/storage/v1/object/public/${bucket}/${String(path ?? "").replace(/^\/+/, "")}`) } });
  // [storage].from(bucket).getPublicUrl(path), answered without the client
  const isGetPublicUrl = (node) => node.op?.get === "getPublicUrl" && node.parent?.op?.args && node.parent.parent?.op?.get === "from" && node.parent.parent.parent?.op?.get === "storage";

  function wrap(node) {
    return new Proxy(function deferred() {}, {
      get(_, key) {
        if (key === NODE) return node;
        if (real) { const v = evaluate(node); const out = v?.[key]; return typeof out === "function" ? out.bind(v) : out; }
        if (key === "then") return (res, rej) => { queue.push({ node, then: [res, rej ?? (() => {})] }); start(); };
        if (key === "catch") return (rej) => new Promise((res, r2) => { queue.push({ node, then: [res, r2] }); start(); }).catch(rej);
        if (key === "finally") return (fn) => new Promise((res, rej) => { queue.push({ node, then: [res, rej] }); start(); }).finally(fn);
        if (typeof key === "symbol") return undefined;
        return wrap({ parent: node, op: { get: key } });
      },
      apply(_, __, args) {
        if (real) { const v = evaluate(node); const holder = node.parent ? evaluate(node.parent) : real; return v.apply(holder, args.map(unwrap)); }
        if (isGetPublicUrl(node)) return publicUrl(unwrap(node.parent.op.args[0]), args[0]);
        const child = { parent: node, op: { args } };
        queue.push({ node: child });
        start();
        return wrap(child);
      },
    });
  }

  const root = { parent: null, op: null };
  const client = wrap(root);
  return { client, load: start, isLoaded: () => Boolean(real) };
}
