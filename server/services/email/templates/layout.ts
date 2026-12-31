export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeEmailHeader(raw: string, maxLength = 180): string {
  return raw.replace(/[\r\n\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeSafeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback below
  }
  return 'https://sillyfarms.co.uk';
}

export function renderBrandedEmailLayout(options: {
  preheader: string;
  heading: string;
  introParagraph: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const safePreheader = escapeHtml(options.preheader);
  const safeHeading = escapeHtml(options.heading);
  const safeIntro = escapeHtml(options.introParagraph);
  const safeFooter = escapeHtml(
    options.footerNote ??
      'This is an operational notification from Silly Farms UK (https://sillyfarms.co.uk). For assistance, contact info@sillyfarms.co.uk.'
  );

  return `<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeHeading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FAF9F6;color:#16211B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2DFD6;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="background-color:#16211B;padding:20px 28px;color:#FAF9F6;">
                <p style="margin:0;font-size:18px;font-weight:600;letter-spacing:-0.01em;">Silly Farms UK</p>
                <p style="margin:4px 0 0 0;font-size:12px;color:#C9D1CB;">https://sillyfarms.co.uk · info@sillyfarms.co.uk</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.25;color:#16211B;">${safeHeading}</h1>
                <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#435048;">${safeIntro}</p>
                <div style="font-size:14px;line-height:1.6;color:#16211B;">
                  ${options.bodyHtml}
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#F2F0EA;border-top:1px solid #E2DFD6;padding:18px 28px;">
                <p style="margin:0 0 10px 0;font-size:12px;line-height:1.5;color:#637068;">${safeFooter}</p>
                <p style="margin:0;font-size:12px;line-height:1.5;">
                  <a href="https://sillyfarms.co.uk/contact/whatsapp?ctx=email&amp;loc=email" rel="noopener noreferrer nofollow" style="display:inline-block;margin-right:10px;padding:6px 12px;border-radius:999px;background-color:#25D366;color:#FFFFFF;font-weight:600;text-decoration:none;">WhatsApp Support</a>
                  <a href="https://sillyfarms.co.uk/contact/telegram?ctx=email&amp;loc=email" rel="noopener noreferrer nofollow" style="display:inline-block;padding:6px 12px;border-radius:999px;background-color:#229ED9;color:#FFFFFF;font-weight:600;text-decoration:none;">Telegram Support</a>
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
