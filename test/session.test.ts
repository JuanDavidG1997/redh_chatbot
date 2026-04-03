import { describe, it, expect, beforeEach } from "bun:test";
import { getSession, setCoords, setLastResults, clearSessions } from "../src/session";
import type { SearchResult } from "../src/types";

const PHONE = "573001234567";

const RESULT: SearchResult = {
  nombre: "EDS Test",
  direccion: "Calle 1",
  ciudad: "Bogotá",
  coords: { lat: 4.72, lon: -74.07 },
  distanceKm: 1.2,
};

beforeEach(() => {
  clearSessions();
});

describe("session store", () => {
  it("creates a new session for a new phone number", () => {
    const s = getSession(PHONE);
    expect(s.coords).toBeUndefined();
    expect(s.lastResults).toBeUndefined();
    expect(s.awaitingLocation).toBe(false);
  });

  it("returns the same session for the same phone number", () => {
    const s1 = getSession(PHONE);
    s1.awaitingLocation = true;
    const s2 = getSession(PHONE);
    expect(s2.awaitingLocation).toBe(true);
  });

  it("setCoords saves coordinates and clears awaitingLocation", () => {
    const s = getSession(PHONE);
    s.awaitingLocation = true;
    setCoords(PHONE, { lat: 4.711, lon: -74.072 });
    const updated = getSession(PHONE);
    expect(updated.coords?.lat).toBe(4.711);
    expect(updated.awaitingLocation).toBe(false);
  });

  it("setLastResults saves results", () => {
    setLastResults(PHONE, [RESULT]);
    const s = getSession(PHONE);
    expect(s.lastResults?.length).toBe(1);
    expect(s.lastResults?.[0].nombre).toBe("EDS Test");
  });

  it("expired sessions return a fresh session", () => {
    const s = getSession(PHONE);
    s.coords = { lat: 4.711, lon: -74.072 };
    // Simulate 31 minutes ago
    s.lastActivity = Date.now() - 31 * 60 * 1000;
    const renewed = getSession(PHONE);
    expect(renewed.coords).toBeUndefined();
  });
});
