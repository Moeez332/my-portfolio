import type { IncomingMessage, ServerResponse } from "node:http";
import { createPortfolioFeedback } from "../src/server/portfolioInsights.js";

type FeedbackRequest = IncomingMessage & { body?: unknown };

export const config = {
  api: {
    bodyParser: { sizeLimit: "16kb" },
  },
};

export default async function handler(
  request: FeedbackRequest,
  response: ServerResponse,
) {
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");

  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    response.statusCode = 405;
    response.end(JSON.stringify({ error: "Method not allowed." }));
    return;
  }

  const result = await createPortfolioFeedback(request.body);
  response.statusCode = result.status;
  response.end(JSON.stringify(result.body));
}
