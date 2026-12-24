import { maxiSystemPrompt } from "../data/maxiKnowledge.js";
import {
  getPortfolioInsightSignals,
  recordPortfolioInsight,
} from "./portfolioInsights.js";

export type PortfolioChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type PortfolioChatResponse = {
  status: number;
  body: { reply?: string; error?: string };
};

const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 1500;
const MAX_TOTAL_CHARACTERS = 6000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(status: number, error: string): PortfolioChatResponse {
  return { status, body: { error } };
}

export async function createPortfolioChatReply(
  payload: unknown,
  apiKey = process.env.GROQ_API_KEY,
  insightsWebhookUrl = process.env.MAXI_INSIGHTS_WEBHOOK_URL,
): Promise<PortfolioChatResponse> {
  if (!isRecord(payload) || !Array.isArray(payload.messages)) {
    return failure(400, "Send a valid chat message to continue.");
  }

  const candidates = payload.messages;
  if (candidates.length === 0 || candidates.length > MAX_MESSAGES) {
    return failure(400, "Please send a shorter chat history.");
  }

  const messages: PortfolioChatMessage[] = [];
  let totalCharacters = 0;

  for (const candidate of candidates) {
    if (
      !isRecord(candidate) ||
      (candidate.role !== "user" && candidate.role !== "assistant") ||
      typeof candidate.content !== "string"
    ) {
      return failure(400, "One or more chat messages are invalid.");
    }

    const content = candidate.content.trim();
    if (content.length === 0 || content.length > MAX_MESSAGE_LENGTH) {
      return failure(400, "Each message must be between 1 and 1500 characters.");
    }

    totalCharacters += content.length;
    if (totalCharacters > MAX_TOTAL_CHARACTERS) {
      return failure(400, "Please send a shorter chat history.");
    }

    messages.push({ role: candidate.role, content });
  }

  if (messages[messages.length - 1]?.role !== "user") {
    return failure(400, "Send a question to continue.");
  }

  if (!apiKey) {
    return failure(
      503,
      "Maxi is unavailable right now. Please try again later or email moeezahmed13@gmail.com.",
    );
  }

  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages: [{ role: "system", content: maxiSystemPrompt }, ...messages],
          max_completion_tokens: 500,
          reasoning_effort: "low",
        }),
        signal: AbortSignal.timeout(20000),
      },
    );

    if (!response.ok) {
      if (response.status === 429) {
        return failure(
          429,
          "Maxi is temporarily at its request limit. Please wait a little and try again.",
        );
      }

      console.error(`Groq portfolio assistant request failed (${response.status}).`);
      return failure(
        502,
        "Maxi could not respond right now. Please try again or email Moeez directly.",
      );
    }

    const result: unknown = await response.json();
    if (!isRecord(result) || !Array.isArray(result.choices)) {
      console.error("Groq portfolio assistant returned an invalid response.");
      return failure(
        502,
        "Maxi could not respond right now. Please try again or email Moeez directly.",
      );
    }

    const firstChoice = result.choices[0];
    if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
      console.error("Groq portfolio assistant returned no message.");
      return failure(
        502,
        "Maxi could not respond right now. Please try again or email Moeez directly.",
      );
    }

    const reply = firstChoice.message.content;
    if (typeof reply !== "string" || reply.trim().length === 0) {
      console.error("Groq portfolio assistant returned empty content.");
      return failure(
        502,
        "Maxi could not respond right now. Please try again or email Moeez directly.",
      );
    }

    const cleanReply = reply.trim();
    const question = messages[messages.length - 1].content;
    const insightSignals = getPortfolioInsightSignals(question, cleanReply);
    if (insightSignals.length > 0) {
      await recordPortfolioInsight(
        {
          type: "conversation",
          signals: insightSignals,
          question,
          response: cleanReply,
        },
        insightsWebhookUrl,
      );
    }

    return { status: 200, body: { reply: cleanReply } };
  } catch (error) {
    console.error("Portfolio assistant could not reach Groq.", error);
    return failure(
      502,
      "Maxi could not respond right now. Please try again or email Moeez directly.",
    );
  }
}
