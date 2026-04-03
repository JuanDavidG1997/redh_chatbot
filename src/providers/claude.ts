import Anthropic from "@anthropic-ai/sdk";
import type { Intent } from "../types";

export function createClaudeProvider(apiKey: string, clientOverride?: Anthropic) {
  const client = clientOverride ?? new Anthropic({ apiKey });
  return { client };
}

export async function extractIntent(
  message: string,
  systemPrompt: string,
  model: string,
  temperature: number,
  client: Anthropic
): Promise<Intent> {
  const response = await client.messages.create({
    model,
    max_tokens: 256,
    temperature,
    system: systemPrompt,
    messages: [{ role: "user", content: message }],
  });

  const textBlock = response.content.find(b => b.type === "text");
  const raw = textBlock?.type === "text" ? textBlock.text.trim() : "";

  try {
    const parsed = JSON.parse(raw) as Intent;
    return {
      entity: parsed.entity ?? "unknown",
      fuelFilters: parsed.fuelFilters ?? [],
      serviceFilters: parsed.serviceFilters ?? [],
      needsLocation: parsed.needsLocation ?? true,
      providedAddress: parsed.providedAddress ?? undefined,
      clarify: parsed.clarify ?? undefined,
    };
  } catch {
    return {
      entity: "unknown",
      fuelFilters: [],
      serviceFilters: [],
      needsLocation: false,
      clarify: "Lo siento, no entendí tu mensaje. ¿Me puedes preguntar por una estación, Lubriquemos, Tumarket o hotel cerca de ti?",
    };
  }
}
