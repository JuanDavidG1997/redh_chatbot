import Anthropic from "@anthropic-ai/sdk";
import { loadConfig, loadPrompt } from "./config";
import { loadData } from "./data/loader";
import { parseInbound } from "./whatsapp";
import { handleMessage } from "./orchestrator";

const config = loadConfig();

if (!config.anthropicApiKey) {
  console.error("❌ ANTHROPIC_API_KEY is missing");
  process.exit(1);
}
if (!config.whatsappToken || !config.whatsappPhoneNumberId || !config.whatsappVerifyToken) {
  console.error("❌ WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_VERIFY_TOKEN are required");
  process.exit(1);
}

const [systemPrompt, data] = await Promise.all([
  loadPrompt(config.promptFile),
  loadData(),
]);

const anthropicClient = new Anthropic({ apiKey: config.anthropicApiKey });

console.log(
  `✅ REDH Chatbot ready — ${data.estaciones.length} estaciones, ` +
  `${data.lubriquemos.length} lubriquemos, ` +
  `${data.tiendas.length} tiendas, ` +
  `${data.hoteles.length} hoteles`
);

export function startServer() {
  return Bun.serve({
    port: config.port,
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url);

      // Health check
      if (req.method === "GET" && url.pathname === "/") {
        return new Response("REDH Chatbot is running!", { status: 200 });
      }

      // Webhook verification (Meta GET challenge)
      if (req.method === "GET" && url.pathname === "/webhook") {
        const mode = url.searchParams.get("hub.mode");
        const token = url.searchParams.get("hub.verify_token");
        const challenge = url.searchParams.get("hub.challenge");
        if (mode === "subscribe" && token === config.whatsappVerifyToken) {
          return new Response(challenge ?? "", { status: 200 });
        }
        return new Response("Forbidden", { status: 403 });
      }

      // Webhook inbound messages (Meta POST)
      if (req.method === "POST" && url.pathname === "/webhook") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return new Response("Bad Request", { status: 400 });
        }

        const msg = parseInbound(body);
        if (msg) {
          // Process asynchronously — respond to Meta immediately (required within 5s)
          handleMessage(
            msg.from,
            msg.type,
            msg.text,
            msg.location,
            data,
            systemPrompt,
            config,
            anthropicClient
          ).catch(err => console.error("handleMessage error:", err));
        }

        return new Response("EVENT_RECEIVED", { status: 200 });
      }

      return new Response("Not Found", { status: 404 });
    },
  });
}

if (import.meta.main) {
  const server = startServer();
  console.log(`🚀 Listening on port ${server.port}...`);
}
