import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";
import { createPortfolioChatReply } from "./src/server/portfolioChat.js";
import { createPortfolioLead } from "./src/server/portfolioLeads.js";
import { createPortfolioFeedback } from "./src/server/portfolioInsights.js";

const chatRequestSizeLimit = 16 * 1024;
type LocalApiResult = { status: number; body: unknown };

function sendJson(
  response: import("node:http").ServerResponse,
  status: number,
  body: unknown,
) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.end(JSON.stringify(body));
}

function localChatApi(
  apiKey: string | undefined,
  insightsWebhookUrl: string | undefined,
  leadsWebhookUrl: string | undefined,
): Plugin {
  return {
    name: "local-portfolio-chat-api",
    configureServer(server) {
      const registerPostEndpoint = (
        route: string,
        handler: (payload: unknown) => Promise<LocalApiResult>,
        failureMessage: string,
      ) => {
        server.middlewares.use(route, async (request, response) => {
          if (request.method !== "POST") {
            response.setHeader("Allow", "POST");
            sendJson(response, 405, { error: "Method not allowed." });
            return;
          }

          const chunks: Buffer[] = [];
          let totalSize = 0;
          let tooLarge = false;

          for await (const chunk of request) {
            const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalSize += data.length;
            if (totalSize > chatRequestSizeLimit) {
              tooLarge = true;
            } else if (!tooLarge) {
              chunks.push(data);
            }
          }

          if (tooLarge) {
            sendJson(response, 413, { error: "The chat request is too large." });
            return;
          }

          let payload: unknown;
          try {
            payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            sendJson(response, 400, { error: "Send a valid JSON request." });
            return;
          }

          try {
            const result = await handler(payload);
            sendJson(response, result.status, result.body);
          } catch (error) {
            console.error(failureMessage, error);
            sendJson(response, 500, {
              error: "The chat service could not respond. Please try again.",
            });
          }
        });
      };

      registerPostEndpoint(
        "/api/chat-lead",
        (payload) => createPortfolioLead(payload, leadsWebhookUrl),
        "Local portfolio chatbot lead request failed.",
      );
      registerPostEndpoint(
        "/api/chat-feedback",
        (payload) => createPortfolioFeedback(payload, insightsWebhookUrl),
        "Local portfolio chatbot feedback request failed.",
      );
      registerPostEndpoint(
        "/api/chat",
        (payload) =>
          createPortfolioChatReply(payload, apiKey, insightsWebhookUrl),
        "Local portfolio chatbot request failed.",
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      localChatApi(
        env.GROQ_API_KEY,
        env.MAXI_INSIGHTS_WEBHOOK_URL,
        env.MAXI_LEADS_WEBHOOK_URL,
      ),
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["favicon/favicon.svg", "favicon/apple-touch-icon.png"],
        manifest: {
          name: "Moeez Ahmad | Senior React JS Developer, Senior Frontend Developer & Senior Full-Stack WordPress Developer in Lahore, Pakistan",
          short_name: "Moeez Ahmad",
          description: "Moeez Ahmad - Senior React JS Developer, Senior Frontend Developer & Senior Full-Stack WordPress Developer in Lahore, Pakistan. Expert in React.js, Next.js, WordPress, WooCommerce, PHP, TypeScript, JavaScript, and Tailwind CSS.",
          theme_color: "#ffffff",
          display: "standalone", // ✅ ADD THIS
          icons: [
            {
              src: "/favicon/web-app-manifest-192x192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any maskable",
            },
            {
              src: "/favicon/web-app-manifest-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable",
            },
            {
              src: "/favicon/web-app-manifest-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable",
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    css: {
      preprocessorOptions: {
        scss: {
          silenceDeprecations: ["import", "global-builtin", "mixed-decls"],
        },
      },
    },
  };
});
