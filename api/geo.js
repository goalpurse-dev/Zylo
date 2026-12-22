// The visitor's country as Vercel sees it (two letters, e.g. "IN"), for tracking only (owner 2026-12-22): the pricing
// page and checkout record it next to plan and currency. No IP address or anything else is returned or stored.
export default function handler(req, res) {
  const raw = String(req.headers["x-vercel-ip-country"] ?? "").toUpperCase();
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).json({ country: /^[A-Z]{2}$/.test(raw) ? raw : null });
}
