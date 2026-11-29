// LOCAL TEST (owner 2026-11-29): run one Supabase edge function on this laptop on its own port. The functions call
// Deno.serve(handler) with no port (Supabase picks it), so this wrapper passes PORT in, then imports the function.
//   deno run --allow-net --allow-env --allow-read scripts/dev/serveOn.ts   (env: PORT, ENTRY = the function's index.ts URL)
const port = Number(Deno.env.get("PORT") ?? "8801");
const entry = Deno.env.get("ENTRY");
if (!entry) throw new Error("ENTRY (the function's index.ts as a file URL) is missing");
const serve = Deno.serve.bind(Deno);
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (a: any, b?: any) => (typeof a === "function" ? serve({ port, hostname: "127.0.0.1" }, a) : serve({ ...a, port, hostname: "127.0.0.1" }, b));
await import(entry);
