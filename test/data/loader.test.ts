import { describe, it, expect } from "bun:test";
import { loadData } from "../../src/data/loader";

describe("loadData", () => {
  it("loads gas stations with correct count and structure", async () => {
    const store = await loadData();
    expect(store.estaciones.length).toBeGreaterThan(0);
    const first = store.estaciones[0];
    expect(first.nombre).toBeTruthy();
    expect(first.coords.lat).toBeGreaterThan(0);
    expect(first.coords.lon).toBeLessThan(0); // Colombia: negative longitude
    expect(Array.isArray(first.fuels)).toBe(true);
    expect(Array.isArray(first.services)).toBe(true);
  });

  it("loads lubriquemos with coords", async () => {
    const store = await loadData();
    expect(store.lubriquemos.length).toBeGreaterThan(0);
    expect(store.lubriquemos[0].coords.lat).toBeGreaterThan(0);
  });

  it("loads tiendas with marca field", async () => {
    const store = await loadData();
    expect(store.tiendas.length).toBeGreaterThan(0);
    expect(store.tiendas[0].marca).toBeTruthy();
  });

  it("loads hoteles with telefono field", async () => {
    const store = await loadData();
    expect(store.hoteles.length).toBeGreaterThan(0);
    expect(store.hoteles[0].telefono).toBeTruthy();
  });

  it("normalizes fuel column names", async () => {
    const store = await loadData();
    const station = store.estaciones.find(s => s.fuels.includes("extra"));
    expect(station).toBeTruthy();
  });

  it("normalizes service column names", async () => {
    const store = await loadData();
    const station = store.estaciones.find(s => s.services.includes("lavado"));
    expect(station).toBeTruthy();
  });
});
