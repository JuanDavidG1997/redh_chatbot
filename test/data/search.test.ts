import { describe, it, expect } from "bun:test";
import { haversineKm, search } from "../../src/data/search";
import type { Coords, DataStore } from "../../src/types";

const BOGOTA: Coords = { lat: 4.711, lon: -74.0721 };

const mockStore: DataStore = {
  estaciones: [
    {
      nombre: "EDS Cercana",
      bandera: "Texaco",
      ciudad: "Bogotá",
      direccion: "Calle 1",
      coords: { lat: 4.720, lon: -74.070 },
      fuels: ["extra", "diesel"],
      services: ["lavado", "lubricantes"],
    },
    {
      nombre: "EDS Lejana",
      bandera: "Primax",
      ciudad: "Bogotá",
      direccion: "Calle 100",
      coords: { lat: 4.800, lon: -74.100 },
      fuels: ["corriente"],
      services: ["montallantas"],
    },
    {
      nombre: "EDS Media",
      bandera: "Biomax",
      ciudad: "Bogotá",
      direccion: "Calle 50",
      coords: { lat: 4.750, lon: -74.080 },
      fuels: ["extra", "premium"],
      services: ["lavado"],
    },
  ],
  lubriquemos: [
    {
      nombre: "Lubriquemos Centro",
      ciudad: "Bogotá",
      direccion: "Av. 1",
      coords: { lat: 4.715, lon: -74.072 },
    },
  ],
  tiendas: [
    {
      nombre: "Tumarket Norte",
      marca: "Tumarket",
      ciudad: "Bogotá",
      direccion: "Calle Norte",
      coords: { lat: 4.722, lon: -74.071 },
    },
  ],
  hoteles: [
    {
      nombre: "Hotel Leyenda",
      ciudad: "Cundinamarca",
      direccion: "Vía Mesitas",
      coords: { lat: 4.565, lon: -74.46 },
      telefono: "310 222 70 85",
    },
  ],
};

describe("haversineKm", () => {
  it("returns 0 for identical coordinates", () => {
    expect(haversineKm(BOGOTA, BOGOTA)).toBeCloseTo(0, 5);
  });

  it("calculates known distance between Bogotá and Medellín (~238 km)", () => {
    const medellin = { lat: 6.2442, lon: -75.5812 };
    const dist = haversineKm(BOGOTA, medellin);
    expect(dist).toBeGreaterThan(230);
    expect(dist).toBeLessThan(250);
  });
});

describe("search", () => {
  it("returns gas stations sorted by distance", () => {
    const results = search("estacion", [], [], BOGOTA, mockStore);
    expect(results[0].nombre).toBe("EDS Cercana");
    expect(results[1].nombre).toBe("EDS Media");
    expect(results[2].nombre).toBe("EDS Lejana");
  });

  it("filters gas stations by fuel type", () => {
    const results = search("estacion", ["extra"], [], BOGOTA, mockStore);
    expect(results.length).toBe(2);
    expect(results.every(r => r.fuels?.includes("extra"))).toBe(true);
  });

  it("filters gas stations by service", () => {
    const results = search("estacion", [], ["lavado"], BOGOTA, mockStore);
    expect(results.length).toBe(2);
    expect(results.every(r => r.services?.includes("lavado"))).toBe(true);
  });

  it("filters by multiple services (AND logic)", () => {
    const results = search("estacion", [], ["lavado", "lubricantes"], BOGOTA, mockStore);
    expect(results.length).toBe(1);
    expect(results[0].nombre).toBe("EDS Cercana");
  });

  it("filters by combined fuel AND service (AND logic across both)", () => {
    // Only EDS Cercana has extra AND lubricantes
    const results = search("estacion", ["extra"], ["lubricantes"], BOGOTA, mockStore);
    expect(results.length).toBe(1);
    expect(results[0].nombre).toBe("EDS Cercana");
  });

  it("returns lubriquemos sorted by distance", () => {
    const results = search("lubriquemos", [], [], BOGOTA, mockStore);
    expect(results.length).toBe(1);
    expect(results[0].nombre).toBe("Lubriquemos Centro");
  });

  it("returns tiendas sorted by distance", () => {
    const results = search("tienda", [], [], BOGOTA, mockStore);
    expect(results.length).toBe(1);
    expect(results[0].nombre).toBe("Tumarket Norte");
  });

  it("returns hoteles with telefono field", () => {
    const results = search("hotel", [], [], BOGOTA, mockStore);
    expect(results.length).toBe(1);
    expect(results[0].telefono).toBe("310 222 70 85");
  });

  it("respects topN limit", () => {
    const results = search("estacion", [], [], BOGOTA, mockStore, 2);
    expect(results.length).toBe(2);
  });

  it("distance is attached to each result", () => {
    const results = search("estacion", [], [], BOGOTA, mockStore);
    expect(results[0].distanceKm).toBeGreaterThan(0);
  });
});
