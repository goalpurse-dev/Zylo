// The WASM codecs for webpThumb/core.js inside Edge Functions (jSquash: the Squoosh codecs as WebAssembly, no native
// binaries). Loaded on the first thumbnail only. NOT YET RUN IN DENO (2026-12-16): the laptop test (Node, same
// packages) turned a 2.1 MB PNG into a 22 KB 480 px WebP in 0.27 s. Every failure is caught: the job keeps its
// original and the site shows the original (src/lib/thumbs.js).
import { makeWebpThumb, thumbPath, wantsThumb } from "./core.js";

type Codecs = Parameters<typeof makeWebpThumb>[2];
let codecs: Promise<Codecs> | null = null;
function loadCodecs(): Promise<Codecs> {
  codecs ??= (async () => {
    const [png, jpeg, webpDec, webpEnc, resize] = await Promise.all([
      import("npm:@jsquash/png@3/decode.js"),
      import("npm:@jsquash/jpeg@1/decode.js"),
      import("npm:@jsquash/webp@1/decode.js"),
      import("npm:@jsquash/webp@1/encode.js"),
      import("npm:@jsquash/resize@2"),
    ]);
    return {
      decode: (bytes: Uint8Array, mime: string) => {
        const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        if (/png/i.test(mime)) return png.default(buf);
        if (/jpe?g/i.test(mime)) return jpeg.default(buf);
        if (/webp/i.test(mime)) return webpDec.default(buf);
        throw new Error(`no decoder for ${mime}`);
      },
      resize: (img: ImageData, size: { width: number; height: number }) => resize.default(img, size),
      encodeWebp: (img: ImageData, opts: { quality: number }) => webpEnc.default(img, opts),
    } as Codecs;
  })();
  codecs.catch(() => { codecs = null; });
  return codecs;
}

/**
 * Writes "<path>.thumb.webp" next to an original just uploaded to `bucket` (only for wantsThumb paths). Never throws:
 * returns the thumbnail path, or null (with the reason in `log`).
 */
export async function putWebpThumb(
  storage: { from: (b: string) => { upload: (p: string, body: Uint8Array, o: Record<string, unknown>) => Promise<{ error: { message: string } | null }> } },
  bucket: string, path: string, bytes: Uint8Array | ArrayBuffer | Blob, mime: string,
  log: (msg: string) => void = () => {},
): Promise<string | null> {
  if (!wantsThumb(bucket, path)) return null;
  try {
    const raw = bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const webp = await makeWebpThumb(raw, mime, await loadCodecs());
    const to = thumbPath(path);
    const { error } = await storage.from(bucket).upload(to, webp, { contentType: "image/webp", cacheControl: "31536000", upsert: true });
    if (error) throw new Error(error.message);
    return to;
  } catch (e) {
    log(`webp thumb ${bucket}/${path}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    return null;
  }
}
