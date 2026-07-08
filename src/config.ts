import { resolve } from "path";

export interface Config {
  port: number;
  model: string;
  temperature: number;
  anthropicApiKey: string;
  whatsappToken: string;
  whatsappPhoneNumberId: string;
  whatsappVerifyToken: string;
  promptFile: string;
}

export function loadConfig(): Config {
  return {
    port: Number(process.env.PORT) || 3000,
    model: process.env.AI_MODEL || "claude-haiku-4-5-20251001",
    temperature: Number(process.env.AI_TEMPERATURE) || 0.3,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
    whatsappToken: process.env.WHATSAPP_TOKEN || "",
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
    promptFile: process.env.PROMPT_FILE || "prompts/system.md",
  };
}

export async function loadPrompt(relativePath: string): Promise<string> {
  const absolutePath = resolve(import.meta.dir, "..", relativePath);
  const file = Bun.file(absolutePath);
  return (await file.text()).trim();
}
