import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type PortfolioInsightSignal =
  | "high_intent"
  | "unanswered"
  | "thumbs_up"
  | "thumbs_down";

export type PortfolioInsight = {
  type: "conversation" | "feedback";
  signals: PortfolioInsightSignal[];
  question: string;
  response: string;
  rating?: "up" | "down";
};

type FeedbackResponse = {
  status: number;
  body: { ok?: boolean; error?: string };
};

const MAX_LOCAL_INSIGHTS = 500;
const MAX_QUESTION_LENGTH = 1500;
const MAX_RESPONSE_LENGTH = 4000;
const allowedSignals = new Set([
  "high_intent",
  "unanswered",
  "thumbs_up",
  "thumbs_down",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPortfolioInsightRecord(
  value: unknown,
): value is PortfolioInsight & { timestamp: string } {
  return (
    isRecord(value) &&
    (value.type === "conversation" || value.type === "feedback") &&
    Array.isArray(value.signals) &&
    value.signals.every(
      (signal) => typeof signal === "string" && allowedSignals.has(signal),
    ) &&
    typeof value.question === "string" &&
    typeof value.response === "string" &&
    typeof value.timestamp === "string" &&
    (value.rating === undefined ||
      value.rating === "up" ||
      value.rating === "down")
  );
}

export function getPortfolioInsightSignals(
  question: string,
  response: string,
): PortfolioInsightSignal[] {
  const signals: PortfolioInsightSignal[] = [];
  const hasContactDetails =
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(question) ||
    /\+?\d[\d\s().-]{7,}\d/.test(question);
  const hasProjectType =
    /\b(?:website|web app|shopify|wordpress|woocommerce|online store|project|app)\b/i.test(
      question,
    );
  const hasProjectIntent =
    /\b(?:need|want|looking|build|create|develop|redesign|budget|timeline|deadline|quote|hire|launch)\b/i.test(
      question,
    );
  const sharesProjectDetails =
    /\b(?:budget|timeline|deadline|scope|requirements|features|launch date|page count|project details)\b/i.test(
      question,
    );

  if (
    hasContactDetails ||
    sharesProjectDetails ||
    (hasProjectType && hasProjectIntent)
  ) {
    signals.push("high_intent");
  }

  if (
    /\b(?:i (?:don't|do not) (?:know|have)|i(?:'m| am) not sure|can't confirm|cannot confirm|not in (?:my|the) (?:information|knowledge)|don't have that information|unable to answer|not specified|not listed)\b/i.test(
      response,
    )
  ) {
    signals.push("unanswered");
  }

  return signals;
}

async function readLocalInsights(
  filePath: string,
): Promise<Array<PortfolioInsight & { timestamp: string }>> {
  try {
    const contents = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(contents);
    if (!Array.isArray(parsed)) {
      throw new Error("The local Maxi insights file must contain a JSON array.");
    }

    return parsed.filter(isPortfolioInsightRecord);
  } catch (error) {
    if (isRecord(error) && error.code === "ENOENT") return [];
    throw error;
  }
}

export async function recordPortfolioInsight(
  insight: PortfolioInsight,
  configuredWebhookUrl = process.env.MAXI_INSIGHTS_WEBHOOK_URL,
): Promise<void> {
  const record: PortfolioInsight & { timestamp: string } = {
    ...insight,
    question: insight.question.slice(0, MAX_QUESTION_LENGTH),
    response: insight.response.slice(0, MAX_RESPONSE_LENGTH),
    timestamp: new Date().toISOString(),
  };
  const webhookUrl = configuredWebhookUrl?.trim();

  if (webhookUrl) {
    try {
      const endpoint = new URL(webhookUrl);
      if (endpoint.protocol !== "https:") {
        console.error("Maxi insights webhook must use HTTPS.");
        return;
      }

      const webhookResponse = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
        signal: AbortSignal.timeout(3000),
      });
      if (!webhookResponse.ok) {
        console.error(
          `Maxi insights webhook failed (${webhookResponse.status}).`,
        );
      }
    } catch {
      console.error("Maxi insights webhook delivery failed.");
    }
    return;
  }

  if (process.env.NODE_ENV === "production") return;

  try {
    const filePath = path.join(process.cwd(), "chat-insights.json");
    const existingInsights = await readLocalInsights(filePath);
    existingInsights.push(record);
    await writeFile(
      filePath,
      `${JSON.stringify(existingInsights.slice(-MAX_LOCAL_INSIGHTS), null, 2)}\n`,
      "utf8",
    );
  } catch (error) {
    console.error("Could not write the local Maxi insights log.", error);
  }
}

export async function createPortfolioFeedback(
  payload: unknown,
  configuredWebhookUrl = process.env.MAXI_INSIGHTS_WEBHOOK_URL,
): Promise<FeedbackResponse> {
  if (!isRecord(payload)) {
    return { status: 400, body: { error: "Invalid feedback." } };
  }

  const { rating, question, response } = payload;
  if (
    (rating !== "up" && rating !== "down") ||
    typeof question !== "string" ||
    question.trim().length === 0 ||
    question.length > MAX_QUESTION_LENGTH ||
    typeof response !== "string" ||
    response.trim().length === 0 ||
    response.length > MAX_RESPONSE_LENGTH
  ) {
    return { status: 400, body: { error: "Invalid feedback." } };
  }

  await recordPortfolioInsight({
    type: "feedback",
    signals: [rating === "up" ? "thumbs_up" : "thumbs_down"],
    question: question.trim(),
    response: response.trim(),
    rating,
  }, configuredWebhookUrl);

  return { status: 202, body: { ok: true } };
}
