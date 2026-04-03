import { describe, it, expect, mock } from "bun:test";
import Anthropic from "@anthropic-ai/sdk";
import { extractIntent } from "../../src/providers/claude";

const SYSTEM_PROMPT = "test prompt";
const MODEL = "claude-haiku-4-5-20251001";
const TEMP = 0.3;

function mockClient(responseText: string): Anthropic {
  return {
    messages: {
      create: mock(async () => ({
        content: [{ type: "text", text: responseText }],
      })),
    },
  } as unknown as Anthropic;
}

describe("extractIntent", () => {
  it("parses a valid JSON response correctly", async () => {
    const raw = JSON.stringify({
      entity: "estacion",
      fuelFilters: ["extra"],
      serviceFilters: [],
      needsLocation: true,
      providedAddress: null,
      clarify: null,
    });
    const intent = await extractIntent("¿extra cerca?", SYSTEM_PROMPT, MODEL, TEMP, mockClient(raw));
    expect(intent.entity).toBe("estacion");
    expect(intent.fuelFilters).toEqual(["extra"]);
    expect(intent.serviceFilters).toEqual([]);
    expect(intent.needsLocation).toBe(true);
  });

  it("converts null providedAddress to undefined", async () => {
    const raw = JSON.stringify({
      entity: "estacion",
      fuelFilters: [],
      serviceFilters: [],
      needsLocation: true,
      providedAddress: null,
      clarify: null,
    });
    const intent = await extractIntent("estación", SYSTEM_PROMPT, MODEL, TEMP, mockClient(raw));
    expect(intent.providedAddress).toBeUndefined();
  });

  it("converts null clarify to undefined", async () => {
    const raw = JSON.stringify({
      entity: "hotel",
      fuelFilters: [],
      serviceFilters: [],
      needsLocation: true,
      providedAddress: null,
      clarify: null,
    });
    const intent = await extractIntent("hotel", SYSTEM_PROMPT, MODEL, TEMP, mockClient(raw));
    expect(intent.clarify).toBeUndefined();
  });

  it("extracts providedAddress when present", async () => {
    const raw = JSON.stringify({
      entity: "estacion",
      fuelFilters: [],
      serviceFilters: [],
      needsLocation: true,
      providedAddress: "Calle 80 # 40-20, Bogotá",
      clarify: null,
    });
    const intent = await extractIntent("estación cerca de Calle 80", SYSTEM_PROMPT, MODEL, TEMP, mockClient(raw));
    expect(intent.providedAddress).toBe("Calle 80 # 40-20, Bogotá");
  });

  it("returns fallback intent on non-JSON response", async () => {
    const intent = await extractIntent("hola", SYSTEM_PROMPT, MODEL, TEMP, mockClient("Lo siento, no entiendo"));
    expect(intent.entity).toBe("unknown");
    expect(intent.fuelFilters).toEqual([]);
    expect(intent.serviceFilters).toEqual([]);
    expect(intent.needsLocation).toBe(false);
    expect(intent.clarify).toBeTruthy();
  });

  it("returns fallback intent on empty response", async () => {
    const intent = await extractIntent("", SYSTEM_PROMPT, MODEL, TEMP, mockClient(""));
    expect(intent.entity).toBe("unknown");
  });
});
