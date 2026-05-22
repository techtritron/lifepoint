/** Shared HTML email shell — Life Point warm paper + teal brand. */

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function escapeAttr(s: string): string {
  return s.replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function wrapLifePointEmail(opts: {
  title: string;
  preheader?: string;
  innerHtml: string;
}): string {
  const pre = opts.preheader ? escapeHtml(opts.preheader) : escapeHtml(opts.title);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:#e8e4de;font-family:Segoe UI,system-ui,-apple-system,sans-serif;">
  <span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;color:transparent;">${pre}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#e8e4de;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#fffefb;border-radius:16px;overflow:hidden;box-shadow:0 16px 48px rgba(15,41,34,0.12);border:1px solid #e7e5e0;">
          <tr>
            <td style="background:linear-gradient(135deg,#115e59 0%,#0d9488 55%,#14b8a6 100%);padding:28px 28px 22px;">
              <p style="margin:0 0 6px;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:rgba(255,255,255,0.88);">Life Point Medical Centre</p>
              <h1 style="margin:0;font-size:22px;line-height:1.25;color:#ffffff;font-weight:700;">${escapeHtml(opts.title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px;color:#334155;font-size:16px;line-height:1.6;">
              ${opts.innerHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px;">
              <p style="margin:20px 0 0;padding-top:20px;border-top:1px solid #e7e5e0;font-size:12px;line-height:1.5;color:#94a3b8;">
                This message was sent by Life Point Medical Centre. Please do not reply to automated notices unless a reply address is given.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function emailPrimaryButton(href: string, label: string): string {
  return `<p style="margin:24px 0;">
    <a href="${escapeAttr(href)}" style="display:inline-block;padding:14px 26px;background:#0d9488;color:#ffffff!important;text-decoration:none;border-radius:10px;font-weight:600;font-size:15px;">
      ${escapeHtml(label)}
    </a>
  </p>`;
}
