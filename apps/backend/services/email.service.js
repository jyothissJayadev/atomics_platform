import { Resend } from "resend";

const APP_URL = process.env.APP_URL || "http://localhost:5173";
const FROM = process.env.EMAIL_FROM || "Agentic Bot Studio <onboarding@resend.dev>";

const TIER_LABELS = { studio: "Studio", agency: "Agency" };

function formatINR(paise) {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

function formatDate(d) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

let resend = null;
function getResend() {
  if (!resend) resend = new Resend(process.env.RESEND_API_KEY);
  return resend;
}

export async function sendPaymentConfirmation({ toEmail, name, tier, amount, periodEnd }) {
  if (!process.env.RESEND_API_KEY) {
    console.log(`[DEV] Payment confirmation for ${toEmail} — ${TIER_LABELS[tier] || tier} ₹${amount / 100}, renews ${formatDate(periodEnd)}`);
    return;
  }

  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: "Your Agentic Bot plan is active",
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 8px">You're on ${TIER_LABELS[tier] || tier}!</h2>
        <p style="color:#555;margin:0 0 24px">Hi ${name || "there"}, your payment was successful.</p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
          <tr><td style="padding:8px 0;color:#999;font-size:13px;">Plan</td><td style="padding:8px 0;font-weight:600;">${TIER_LABELS[tier] || tier}</td></tr>
          <tr><td style="padding:8px 0;color:#999;font-size:13px;">Amount paid</td><td style="padding:8px 0;font-weight:600;">${formatINR(amount)}</td></tr>
          <tr><td style="padding:8px 0;color:#999;font-size:13px;">Next renewal</td><td style="padding:8px 0;font-weight:600;">${formatDate(periodEnd)}</td></tr>
        </table>
        <a href="${APP_URL}/settings/billing"
           style="display:inline-block;padding:12px 28px;background:#000;color:#fff;
                  text-decoration:none;border-radius:6px;font-weight:600;">
          View your plan
        </a>
        <p style="color:#999;font-size:12px;margin-top:32px">Agentic Bot Studio · Powered by Razorpay</p>
      </div>
    `,
  });
}

export async function sendPlanExpiryReminder({ toEmail, name, daysLeft, periodEnd }) {
  if (!process.env.RESEND_API_KEY) {
    console.log(`[DEV] Expiry reminder for ${toEmail} — ${daysLeft} day(s) left, expires ${formatDate(periodEnd)}`);
    return;
  }

  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `Your Agentic Bot plan expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 8px">Your plan is expiring soon</h2>
        <p style="color:#555;margin:0 0 24px">Hi ${name || "there"}, your Agentic Bot plan expires on <strong>${formatDate(periodEnd)}</strong> — that's ${daysLeft} day${daysLeft === 1 ? "" : "s"} away.</p>
        <p style="color:#555;margin:0 0 24px">Renew now to keep your team access and billing benefits uninterrupted.</p>
        <a href="${APP_URL}/settings/billing"
           style="display:inline-block;padding:12px 28px;background:#000;color:#fff;
                  text-decoration:none;border-radius:6px;font-weight:600;">
          Renew plan
        </a>
        <p style="color:#999;font-size:12px;margin-top:32px">If you have questions, reply to this email.</p>
      </div>
    `,
  });
}

export async function sendPlanExpired({ toEmail, name }) {
  if (!process.env.RESEND_API_KEY) {
    console.log(`[DEV] Plan expired email for ${toEmail}`);
    return;
  }

  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: "Your Agentic Bot plan has expired",
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 8px">Your plan has expired</h2>
        <p style="color:#555;margin:0 0 24px">Hi ${name || "there"}, your Agentic Bot plan has expired. You've been moved to the free tier.</p>
        <p style="color:#555;margin:0 0 24px">Renew anytime to restore your full limits.</p>
        <a href="${APP_URL}/settings/billing"
           style="display:inline-block;padding:12px 28px;background:#000;color:#fff;
                  text-decoration:none;border-radius:6px;font-weight:600;">
          Renew now
        </a>
        <p style="color:#999;font-size:12px;margin-top:32px">Agentic Bot Studio</p>
      </div>
    `,
  });
}

export async function sendStudioInvite({ toEmail, fromName, studioName, role, token }) {
  const link = `${APP_URL}/accept-invite?token=${token}`;
  const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

  if (!process.env.RESEND_API_KEY) {
    console.log(`[DEV] Studio invite for ${toEmail} — ${link}`);
    return;
  }

  await getResend().emails.send({
    from: FROM,
    to: toEmail,
    subject: `${fromName} invited you to join ${studioName}`,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="margin:0 0 8px">${studioName}</h2>
        <p style="color:#555;margin:0 0 24px">
          <strong>${fromName}</strong> has invited you to join as a <strong>${roleLabel}</strong>.
        </p>
        <a href="${link}"
           style="display:inline-block;padding:12px 28px;background:#000;color:#fff;
                  text-decoration:none;border-radius:6px;font-weight:600;">
          Accept Invitation
        </a>
        <p style="color:#999;font-size:12px;margin-top:32px">
          This link expires in 7 days. If you didn't expect this invite, ignore this email.
        </p>
      </div>
    `,
  });
}
