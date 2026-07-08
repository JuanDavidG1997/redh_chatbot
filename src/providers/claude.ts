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

  // Strip markdown code fences if the model adds them despite the prompt instruction
  const json = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  if (process.env.DEBUG_NLU) console.error("[NLU raw]", JSON.stringify(raw));

  try {
    const parsed = JSON.parse(json) as Intent;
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
