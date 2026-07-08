import { describe, it, expect, mock, beforeEach } from "bun:test";
import { geocodeAddress } from "../src/geocoding";

const successResponse = [{ lat: "4.7110", lon: "-74.0721" }];
const emptyResponse: unknown[] = [];

beforeEach(() => {
  // Reset global fetch mock between tests
  globalThis.fetch = mock(async (url: string) => {
    if (url.includes("Bogot")) {
      return new Response(JSON.stringify(successResponse), {
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify(emptyResponse), {
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
});

describe("geocodeAddress", () => {
  it("returns coords for a recognized address", async () => {
    const coords = await geocodeAddress("Calle 80, Bogotá");
    expect(coords).not.toBeNull();
    expect(coords!.lat).toBeCloseTo(4.711, 3);
    expect(coords!.lon).toBeCloseTo(-74.0721, 3);
  });

  it("returns null when Nominatim returns no results", async () => {
    const coords = await geocodeAddress("XYZ Unknown Place 99999");
    expect(coords).toBeNull();
  });
});
