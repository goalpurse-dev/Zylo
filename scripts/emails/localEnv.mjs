// The keys of .env.local for the scripts in this folder. Never prints them.
import { readFileSync } from "node:fs";
export const env = Object.fromEntries(readFileSync(new URL("../../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => {
  const i = l.indexOf("=");
  return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
}));
