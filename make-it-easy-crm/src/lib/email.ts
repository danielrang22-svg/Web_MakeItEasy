export interface EmailNotificationPayload {
  to: string[];
  subject: string;
  html: string;
  text: string;
}

const DEFAULT_REPORT_RECIPIENTS = [
  "daniel.makeiteasy@gmail.com",
  "luis.makeiteasy@gmail.com",
  "cristian.makeiteasy@gmail.com",
];

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getReportNotificationRecipients(desarrolladorEmail?: string | null): string[] {
  const fromEnv = (process.env.NOTIFY_REPORT_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);

  const devEmails = (desarrolladorEmail || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);

  const list = [
    ...devEmails,
    ...(fromEnv.length > 0 ? fromEnv : DEFAULT_REPORT_RECIPIENTS),
  ];

  return [...new Set(list.map((e) => e.toLowerCase()))];
}

/**
 * Sends a fire-and-forget notification email via Resend when RESEND_API_KEY is configured.
 */
export async function sendNotificationEmail(payload: EmailNotificationPayload): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || payload.to.length === 0) return false;

  const from = process.env.EMAIL_FROM?.trim() || "Make It Easy CRM <notificaciones@makeiteasycol.com>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("sendNotificationEmail Resend error:", res.status, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.error("sendNotificationEmail error:", err);
    return false;
  }
}
