// The look of the unfinished-checkout emails: Zyvo's dark and green, phone first, one button, no pictures (so
// nothing is lost when a mail app hides images), except the pricing emails' one linked still ("image", with its words in alt). Tables and inline styles, because mail apps drop most other CSS.
// Pure: blocks in, { html, text } out. Every colour pair used for text is at least 4.5:1.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY = "'Barlow Condensed','Arial Narrow',Arial,sans-serif";
const LIME = "#BEF264";

const BLOCK = {
  p: (b) => `<p style="margin:0 0 16px;font:400 16px/1.55 ${FONT};color:#D5D9D2">${esc(b.text)}</p>`,
  small: (b) => `<p style="margin:0 0 16px;font:400 14px/1.55 ${FONT};color:#A3AAA0">${esc(b.text)}</p>`,
  // the plan box: name, price, short lines
  plan: (b) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td bgcolor="#171C14" style="background-color:#171C14;border:1px solid #3B4A24;border-radius:16px;padding:18px 18px 16px">
      <p style="margin:0;font:800 24px/1.1 ${DISPLAY};letter-spacing:.3px;text-transform:uppercase;color:#FFFFFF">${esc(b.name)}</p>
      ${b.was ? `<p style="margin:8px 0 0;font:700 20px/1.3 ${FONT};color:${LIME}">${esc(b.price)} <span style="font-weight:400;font-size:15px;color:#A3AAA0;text-decoration:line-through">${esc(b.was)}</span></p>` : b.price ? `<p style="margin:8px 0 0;font:700 17px/1.3 ${FONT};color:${LIME}">${esc(b.price)}</p>` : ""}
      ${(b.lines ?? []).map((l) => `<p style="margin:8px 0 0;font:400 15px/1.45 ${FONT};color:#D5D9D2">${esc(l)}</p>`).join("\n      ")}
    </td></tr></table>`,
  // "number  what": what the credits make
  list: (b) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${b.rows.map((r) => `<tr>
      <td width="64" valign="top" style="padding:9px 12px 9px 0;border-bottom:1px solid #23281F;font:800 22px/1.2 ${FONT};color:${LIME}">${esc(r[0])}</td>
      <td valign="middle" style="padding:9px 0;border-bottom:1px solid #23281F;font:400 15px/1.4 ${FONT};color:#D5D9D2">${esc(r[1])}</td></tr>`).join("")}</table>`,
  qa: (b) => b.rows.map((r) => `<p style="margin:0 0 3px;font:700 15px/1.45 ${FONT};color:#FFFFFF">${esc(r[0])}</p>
    <p style="margin:0 0 14px;font:400 15px/1.5 ${FONT};color:#B9BFB5">${esc(r[1])}</p>`).join("\n    "),
  // one still that opens a video
  image: (b) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td>
      <a href="${esc(b.url)}" style="display:block;color:${LIME};font:700 15px/1.4 ${FONT};text-decoration:none"><img src="${esc(b.src)}" alt="${esc(b.alt)}" width="478" style="display:block;width:100%;max-width:478px;height:auto;border:0;border-radius:16px;color:${LIME}"></a>
      <p style="margin:8px 0 0;font:400 14px/1.45 ${FONT};color:#A3AAA0">${esc(b.caption)}</p></td></tr></table>`,
  button: (b) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px"><tr><td align="center" bgcolor="${LIME}" style="background-color:${LIME};border-radius:999px;box-shadow:0 4px 0 #65A30D">
      <a href="${esc(b.url)}" style="display:block;padding:16px 20px;font:700 17px/1.2 ${FONT};color:#11150D;text-decoration:none;border-radius:999px">${esc(b.label)}</a></td></tr></table>`,
};
const TEXT = {
  p: (b) => [b.text],
  small: (b) => [b.text],
  plan: (b) => [[b.name, b.was ? `${b.price} (instead of ${b.was})` : b.price].filter(Boolean).join(": "), ...(b.lines ?? []).map((l) => `- ${l}`)],
  list: (b) => b.rows.map((r) => `- ${r[0]} ${r[1]}`),
  qa: (b) => b.rows.flatMap((r) => [r[0], r[1]]),
  image: (b) => [`${b.alt}: ${b.url}`, b.caption],
  button: (b) => [`${b.label}: ${b.url}`],
};

/** { title, preview (the inbox line after the subject), blocks } + the shared footer → { html, text } */
export function checkoutEmailPage({ title, preview, blocks }, footer) {
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background-color:#070908" bgcolor="#070908">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#070908;font-size:1px;line-height:1px">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#070908" style="background-color:#070908"><tr><td align="center" style="padding:20px 12px 28px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="padding:4px 8px 14px;font:800 20px/1 ${DISPLAY};letter-spacing:2px;color:${LIME}">ZYVO</td></tr>
    <tr><td bgcolor="#0D100E" style="background-color:#0D100E;background-image:linear-gradient(180deg,#0D100E 0%,#0D100E 55%,#1B2610 100%);border:1px solid #3B4A24;border-radius:24px;padding:26px 20px 12px">
    <h1 style="margin:0 0 16px;font:800 32px/1.05 ${DISPLAY};letter-spacing:.2px;text-transform:uppercase;color:${LIME}">${esc(title)}</h1>
    ${blocks.map((b) => BLOCK[b.type](b)).join("\n    ")}
    </td></tr>
    <tr><td>${footer.html}</td></tr>
  </table>
</td></tr></table>
</body></html>`;
  const text = [title, "", ...blocks.flatMap((b) => [...TEXT[b.type](b), ""]), footer.text].join("\n");
  return { html, text };
}
