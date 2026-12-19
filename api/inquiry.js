// Vercel serverless function: receives the contact-page inquiry form and emails
// it to the EPOCH team through Resend, with an acknowledgement to the sender.
//
// Environment variables (Vercel project settings):
//   RESEND_API_KEY     required, same Resend account as epochfinancial.com
//   INQUIRY_TO_EMAIL   comma-separated recipients (default below)
//   INQUIRY_FROM_EMAIL verified sender (default below)
//   INQUIRY_DRY_RUN    "1" logs instead of sending (local testing only)

const TO = (process.env.INQUIRY_TO_EMAIL || "tatenhan@epochfinancial.com")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const FROM = process.env.INQUIRY_FROM_EMAIL || "EPOCH Funding <noreply@epochfinancial.com>";
const REPLY_TO = "reachus@epochfinancial.com";
const FIELDS = ["Business", "Name", "Email", "Phone", "Product", "Amount", "Revenue", "Industry", "Objective"];

const hits = new Map(); // naive per-instance rate limit: 5 submissions / 10 min / IP
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 600000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 5;
}

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function rows(data) {
  return FIELDS.filter((k) => String(data[k] ?? "").trim())
    .map(
      (k) =>
        `<tr><td style="padding:8px 12px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:600">${esc(k)}</td><td style="padding:8px 12px;border:1px solid #e5e7eb;white-space:pre-wrap">${esc(data[k])}</td></tr>`
    )
    .join("");
}

async function send(apiKey, payload) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out?.message || `Resend error ${res.status}`);
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const data = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";

  // Bots: honeypot filled or submitted within 3 seconds of page load get a quiet OK.
  if (String(data.Fax || "").trim() || (data._t && Date.now() - Number(data._t) < 3000)) {
    return res.status(200).json({ ok: true });
  }
  if (rateLimited(ip)) {
    return res.status(429).json({ error: "Too many submissions. Please try again later or email " + REPLY_TO + "." });
  }
  const email = String(data.Email || "").trim();
  if (!data.Business || !data.Name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !data.Product || !data.Amount || !data.Revenue) {
    return res.status(400).json({ error: "Please complete the required fields." });
  }

  const subject = `New financing inquiry — ${String(data.Business).trim()} (${data.Product}, ${data.Amount})`;
  const notify = {
    from: FROM,
    to: TO,
    reply_to: email,
    subject,
    html: `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#111827;background:#f3f4f6;padding:24px"><div style="max-width:640px;margin:0 auto;background:#fff;border-radius:8px;padding:24px;border:1px solid #e5e7eb"><h2 style="margin:0 0 8px;color:#0b2a4a">${esc(subject)}</h2><p style="margin:0 0 16px;color:#4b5563">A new inquiry was submitted on epochfunding.net.</p><table style="width:100%;border-collapse:collapse;font-size:14px">${rows(data)}</table><p style="margin:24px 0 0;color:#6b7280;font-size:12px">IP ${esc(ip)}</p></div></body></html>`,
  };
  const ack = {
    from: FROM,
    to: [email],
    reply_to: REPLY_TO,
    subject: "Thank you for contacting EPOCH Funding",
    html: `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#111827;background:#f3f4f6;padding:24px"><div style="max-width:640px;margin:0 auto;background:#fff;border-radius:8px;padding:24px;border:1px solid #e5e7eb"><h2 style="margin:0 0 12px;color:#0b2a4a">Thank you for contacting EPOCH Funding</h2><p>Hi ${esc(data.Name)},</p><p>We have received your financing inquiry for <strong>${esc(data.Business)}</strong> and a member of our team will be in touch shortly.</p><p>If you have anything to add, simply reply to this email.</p><p style="margin:24px 0 0">Regards,<br/>EPOCH Funding</p></div></body></html>`,
  };

  if (process.env.INQUIRY_DRY_RUN === "1") {
    console.log("[inquiry] dry run", JSON.stringify({ notify: { ...notify, html: undefined }, ack: { ...ack, html: undefined } }));
    return res.status(200).json({ ok: true, dryRun: true });
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[inquiry] RESEND_API_KEY is not set");
    return res.status(500).json({ error: "Inquiry service is not configured. Please email " + REPLY_TO + "." });
  }
  try {
    await send(apiKey, notify);
    try {
      await send(apiKey, ack);
    } catch (e) {
      console.warn("[inquiry] acknowledgement failed:", e.message);
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("[inquiry] send failed:", e.message);
    return res.status(502).json({ error: "Email delivery failed. Please try again or email " + REPLY_TO + "." });
  }
}
