const BASE_URL = "https://graph.facebook.com/v25.0";

function getConfig() {
  return {
    token: process.env.METAWHATSAPP_API_KEY,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
  };
}

async function callApi(phoneNumberId, token, body) {
  const res = await fetch(`${BASE_URL}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (!res.ok) {
    const err = data?.error?.message || "WhatsApp API error";
    throw new Error(`WhatsApp API (${res.status}): ${err}`);
  }

  return data;
}

// Bare 10-digit Indian numbers get the country code prefix; 12-digit numbers pass through.
const DEFAULT_COUNTRY_CODE = process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "91";
function normalisePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length === 10 ? `${DEFAULT_COUNTRY_CODE}${digits}` : digits;
}

export async function sendTemplateMessage(to, templateName, languageCode = "en_US", components = []) {
  const { token, phoneNumberId } = getConfig();
  return callApi(phoneNumberId, token, {
    messaging_product: "whatsapp",
    to: normalisePhone(to),
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
      components,
    },
  });
}

export async function sendOtpVerification(phone, { code }) {
  if (!phone) throw new Error("NO_PHONE");
  return sendTemplateMessage(normalisePhone(phone), "otp_verification", "en", [
    { type: "body", parameters: [{ type: "text", text: code }] },
    {
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: code }],
    },
  ]);
}

