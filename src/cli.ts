/**
 * Interactive CLI for testing the REDH chatbot without WhatsApp.
 *
 * Usage:
 *   ANTHROPIC_API_KEY=sk-ant-... bun run src/cli.ts
 *
 * Special commands:
 *   /location <lat> <lon>   — simulate sharing a WhatsApp location pin
 *   /reset                  — clear your session (forget location + results)
 *   exit                    — quit
 */
import Anthropic from "@anthropic-ai/sdk";
import * as readline from "readline";
import { loadConfig, loadPrompt } from "./config";
import { loadData } from "./data/loader";
import { handleMessage } from "./orchestrator";
import { clearSessions } from "./session";

const FAKE_PHONE = "cli_user";

// Intercept calls to the Meta Graph API and print the payload as console output.
const _originalFetch = globalThis.fetch;
globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
  const urlStr = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;

  if (urlStr.includes("graph.facebook.com")) {
    const body = JSON.parse((init?.body as string) ?? "{}");
    if (body.type === "text") {
      console.log(`\nBot: ${body.text.body}\n`);
    } else if (body.type === "location") {
      const loc = body.location;
      console.log(`\nBot: 📍 *${loc.name}*`);
      console.log(`     ${loc.address}`);
      console.log(`     (${loc.latitude}, ${loc.longitude})\n`);
    }
    return new Response("{}", { status: 200 });
  }

  // Pass everything else through (Nominatim geocoding, etc.)
  return _originalFetch(url, init);
};

async function main() {
  const config = loadConfig();

  if (!config.anthropicApiKey) {
    console.error("Error: ANTHROPIC_API_KEY environment variable is required.");
    process.exit(1);
  }

  console.log("Loading data and prompt…");
  const [systemPrompt, data] = await Promise.all([
    loadPrompt(config.promptFile),
    loadData(),
  ]);
  const anthropicClient = new Anthropic({ apiKey: config.anthropicApiKey });

  console.log("REDH Chatbot CLI ready.");
  console.log("Commands: /location <lat> <lon> | /reset | exit\n");

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const ask = () => {
    rl.question("You: ", async (input) => {
      const trimmed = input.trim();
      if (!trimmed) { ask(); return; }

      if (trimmed === "exit") {
        rl.close();
        return;
      }

      if (trimmed === "/reset") {
        clearSessions();
        console.log("Session cleared.\n");
        ask();
        return;
      }

      const locMatch = trimmed.match(/^\/location\s+([\d.-]+)\s+([\d.-]+)/);
      if (locMatch) {
        await handleMessage(
          FAKE_PHONE, "location", undefined,
          { latitude: parseFloat(locMatch[1]), longitude: parseFloat(locMatch[2]) },
          data, systemPrompt, config, anthropicClient,
        );
      } else {
        await handleMessage(
          FAKE_PHONE, "text", trimmed, undefined,
          data, systemPrompt, config, anthropicClient,
        );
      }

      ask();
    });
  };

  ask();
}

main().catch((err) => { console.error(err); process.exit(1); });
