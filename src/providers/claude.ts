import Anthropic from "@anthropic-ai/sdk";
import type { Intent } from "../types";

export async function extractIntent(
  message: string,
  systemPrompt: string,
  model: string,
  temperature: number,
  client: Anthropic
): Promise<Intent> {
  const response = await client.messages.create({
    model,
    max_tokens: 512,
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
      // Claude returns null for absent fields; convert to undefined to match Intent interface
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
