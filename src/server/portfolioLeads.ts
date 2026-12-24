type PortfolioLeadResponse = {
  status: number;
  body: { ok?: boolean; error?: string };
};

type PortfolioLead = {
  name: string;
  email: string;
  phone: string;
  message: string;
  consent: true;
  source: "portfolio_chatbot";
  timestamp: string;
};

const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHONE_LENGTH = 40;
const MAX_MESSAGE_LENGTH = 1000;
const emailPattern = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(
  status: number,
  error: string,
): PortfolioLeadResponse {
  return { status, body: { error } };
}

export async function createPortfolioLead(
  payload: unknown,
  configuredWebhookUrl = process.env.MAXI_LEADS_WEBHOOK_URL,
): Promise<PortfolioLeadResponse> {
  if (!isRecord(payload)) {
    return failure(400, "Please enter your contact details and try again.");
  }

  const { name, email, phone, message, consent } = payload;
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof phone !== "string" ||
    (message !== undefined && typeof message !== "string") ||
    consent !== true
  ) {
    return failure(400, "Please enter your contact details and give consent.");
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim();
  const cleanPhone = phone.trim();
  const cleanMessage = typeof message === "string" ? message.trim() : "";
  if (cleanName.length === 0 || cleanName.length > MAX_NAME_LENGTH) {
    return failure(400, "Enter your name.");
  }

  if (
    cleanEmail.length === 0 ||
    cleanEmail.length > MAX_EMAIL_LENGTH ||
    !emailPattern.test(cleanEmail)
  ) {
    return failure(400, "Enter a valid email address.");
  }

  if (
    cleanPhone.length === 0 ||
    cleanPhone.length > MAX_PHONE_LENGTH ||
    !/^[+\d\s().-]+$/.test(cleanPhone) ||
    cleanPhone.replace(/\D/g, "").length < 7
  ) {
    return failure(400, "Enter a valid WhatsApp number.");
  }

  if (cleanMessage.length > MAX_MESSAGE_LENGTH) {
    return failure(400, "Your message is too long.");
  }

  const webhookUrl = configuredWebhookUrl?.trim();
  if (!webhookUrl) {
    return failure(
      503,
      "The follow-up form is not available yet. Please email moeezahmed13@gmail.com.",
    );
  }

  let endpoint: URL;
  try {
    endpoint = new URL(webhookUrl);
  } catch {
    console.error("Maxi leads webhook URL is invalid.");
    return failure(
      503,
      "The follow-up form is temporarily unavailable. Please email moeezahmed13@gmail.com.",
    );
  }

  if (endpoint.protocol !== "https:") {
    console.error("Maxi leads webhook must use HTTPS.");
    return failure(
      503,
      "The follow-up form is temporarily unavailable. Please email moeezahmed13@gmail.com.",
    );
  }

  const lead: PortfolioLead = {
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    message: cleanMessage,
    consent: true,
    source: "portfolio_chatbot",
    timestamp: new Date().toISOString(),
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lead),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.error(`Maxi leads webhook failed (${response.status}).`);
      return failure(
        502,
        "Your request could not be sent. Please try again or email Moeez directly.",
      );
    }
  } catch {
    console.error("Maxi leads webhook delivery failed.");
    return failure(
      502,
      "Your request could not be sent. Please try again or email Moeez directly.",
    );
  }

  return { status: 202, body: { ok: true } };
}
