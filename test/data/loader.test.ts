import { describe, it, expect, beforeAll } from "bun:test";
import { loadData } from "../../src/data/loader";
import type { DataStore } from "../../src/types";

let store: DataStore;
beforeAll(async () => { store = await loadData(); });

describe("loadData", () => {
  it("loads gas stations with correct count and structure", () => {
    expect(store.estaciones.length).toBeGreaterThan(0);
    const first = store.estaciones[0];
    expect(first.nombre).toBeTruthy();
    expect(first.coords.lat).toBeGreaterThan(0);
    expect(first.coords.lon).toBeLessThan(0); // Colombia: negative longitude
    expect(Array.isArray(first.fuels)).toBe(true);
    expect(Array.isArray(first.services)).toBe(true);
  });

  it("loads lubriquemos with coords", () => {
    expect(store.lubriquemos.length).toBeGreaterThan(0);
    expect(store.lubriquemos[0].coords.lat).toBeGreaterThan(0);
  });

  it("loads tiendas with marca field", () => {
    expect(store.tiendas.length).toBeGreaterThan(0);
    expect(store.tiendas[0].marca).toBeTruthy();
  });

  it("loads hoteles with telefono field", () => {
    expect(store.hoteles.length).toBeGreaterThan(0);
    expect(store.hoteles[0].telefono).toBeTruthy();
  });

  it("normalizes fuel column names", () => {
    const station = store.estaciones.find(s => s.fuels.includes("extra"));
    expect(station).toBeTruthy();
  });

  it("normalizes service column names", () => {
    const station = store.estaciones.find(s => s.services.includes("lavado"));
    expect(station).toBeTruthy();
  });
});
