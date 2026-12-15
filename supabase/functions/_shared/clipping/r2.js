// Cloudflare R2 (S3 API) for Clipping files (owner 2026-12-16). Plain Web Crypto SigV4 presigning, so the same file
// runs in Deno (edge functions) and Node 18+ (the Fly worker, scripts). No SDK.
//
// Stored paths: a file in R2 is stored in the database as "r2:<key>", e.g. "r2:clipping/<user>/<job>/video.mp4".
// Anything without the prefix is an old Supabase Storage path (bucket "clipping") and keeps working until it expires.
// Served from R2_PUBLIC_URL (https://media.tryzyvo.com/<key>).
//
// Env: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT (https://<account>.r2.cloudflarestorage.com), R2_BUCKET,
//      R2_PUBLIC_URL. Values are never logged.

export const R2_PREFIX = "r2:";
export const isR2Path = (p) => typeof p === "string" && p.startsWith(R2_PREFIX);
export const r2Key = (p) => (isR2Path(p) ? p.slice(R2_PREFIX.length) : null);
/** the key a Clipping file gets in R2: clipping/<path in the old bucket> */
export const clipKey = (path) => `clipping/${String(path).replace(/^\/+/, "")}`;
/** the user's own upload, in either store: "<uid>/uploads/..." (Supabase) or "r2:clipping/<uid>/uploads/..." (R2) */
export const isOwnClipUpload = (path, userId) => {
  const p = String(path ?? "");
  return p.startsWith(`${userId}/uploads/`) || p.startsWith(`${R2_PREFIX}clipping/${userId}/uploads/`);
};

// not secrets (the owner's bucket + its public domain); env can override
export const R2_DEFAULT_BUCKET = "zyvo-media";
export const R2_DEFAULT_PUBLIC_URL = "https://media.tryzyvo.com";

/** reads the R2 config from an env getter (Deno.env.get or (k) => process.env[k]); null when R2 is not set up.
 *  Either ONE secret R2_S3_URL = https://<access key id>:<secret>@<account>.r2.cloudflarestorage.com (Supabase is at its
 *  secret limit), or the separate R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_ENDPOINT. */
export function r2Config(get) {
  let accessKeyId = get("R2_ACCESS_KEY_ID"), secret = get("R2_SECRET_ACCESS_KEY"), endpoint = String(get("R2_ENDPOINT") ?? "");
  const one = get("R2_S3_URL");
  if (one) {
    try {
      const u = new URL(one);
      accessKeyId = decodeURIComponent(u.username); secret = decodeURIComponent(u.password); endpoint = `${u.protocol}//${u.host}`;
    } catch { return null; }
  }
  const c = {
    accessKeyId, secret, endpoint: endpoint.replace(/\/+$/, ""),
    bucket: get("R2_BUCKET") || R2_DEFAULT_BUCKET, publicUrl: String(get("R2_PUBLIC_URL") || R2_DEFAULT_PUBLIC_URL).replace(/\/+$/, ""),
  };
  return c.accessKeyId && c.secret && /^https:\/\//.test(c.endpoint) ? c : null;
}

/** the public link of a stored R2 path (or a bare key) */
export const r2PublicUrl = (cfg, pathOrKey) => `${cfg.publicUrl}/${encodePath(r2Key(pathOrKey) ?? pathOrKey)}`;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const encodePath = (key) => String(key).split("/").map(rfc3986).join("/");
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(data));
}
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

/** a presigned URL (SigV4, query auth, only the host header signed): method on key, extra query params, expiry seconds */
export async function r2Presign(cfg, method, key, { expires = 3600, query = {} } = {}) {
  const url = new URL(`${cfg.endpoint}/${encodePath(cfg.bucket)}${key ? `/${encodePath(key)}` : ""}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const params = {
    ...query,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.min(604800, Math.max(1, Math.round(expires)))),
    "X-Amz-SignedHeaders": "host",
  };
  const qs = Object.keys(params).sort().map((k) => `${rfc3986(k)}=${rfc3986(String(params[k]))}`).join("&");
  const canonical = [method, url.pathname, qs, `host:${url.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonical)].join("\n");
  let k = await hmac(`AWS4${cfg.secret}`, day);
  for (const part of ["auto", "s3", "aws4_request"]) k = await hmac(k, part);
  const sig = hex(await hmac(k, toSign));
  return `${url.origin}${url.pathname}?${qs}&X-Amz-Signature=${sig}`;
}

async function call(cfg, method, key, opts = {}, init = {}) {
  const r = await fetch(await r2Presign(cfg, method, key, opts), { method, ...init });
  if (!r.ok && !(method === "DELETE" && r.status === 404)) throw new Error(`R2 ${method} ${key || "(list)"}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
}

/** uploads bytes; returns the stored path "r2:<key>" */
export async function r2Put(cfg, key, body, contentType = "application/octet-stream") {
  await call(cfg, "PUT", key, {}, { body, headers: { "content-type": contentType } });
  return `${R2_PREFIX}${key}`;
}
export const r2Get = async (cfg, key) => new Uint8Array(await (await call(cfg, "GET", key)).arrayBuffer());
export const r2Delete = async (cfg, key) => { await call(cfg, "DELETE", key); };

/** one page of keys under a prefix: { items: [{ key, size, lastModified }], next } (next = token for the next page) */
export async function r2List(cfg, prefix, next = null) {
  const query = { "list-type": "2", prefix, "max-keys": "1000", ...(next ? { "continuation-token": next } : {}) };
  const xml = await (await call(cfg, "GET", "", { query })).text();
  const tag = (s, t) => s.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1] ?? null;
  const unxml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const items = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(([, c]) => ({
    key: unxml(tag(c, "Key") ?? ""), size: Number(tag(c, "Size") ?? 0), lastModified: new Date(tag(c, "LastModified") ?? 0),
  }));
  return { items, next: tag(xml, "IsTruncated") === "true" ? unxml(tag(xml, "NextContinuationToken") ?? "") || null : null };
}
