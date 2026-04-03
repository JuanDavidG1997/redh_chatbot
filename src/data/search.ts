import type { DataStore, SearchResult, Coords, Intent } from "../types";

export function haversineKm(a: Coords, b: Coords): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLon *
      sinDLon;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Returns the top-N nearest results of the given entity type, sorted by haversine distance.
 * Callers must not pass entity === "unknown"; doing so returns [].
 */
export function search(
  entity: Intent["entity"],
  fuelFilters: string[],
  serviceFilters: string[],
  userCoords: Coords,
  data: DataStore,
  topN = 3
): SearchResult[] {
  let results: SearchResult[] = [];

  if (entity === "estacion") {
    results = data.estaciones
      .filter(s =>
        fuelFilters.every(f => s.fuels.includes(f)) &&
        serviceFilters.every(sv => s.services.includes(sv))
      )
      .map(s => ({
        nombre: s.nombre,
        direccion: s.direccion,
        ciudad: s.ciudad,
        coords: s.coords,
        distanceKm: haversineKm(userCoords, s.coords),
        fuels: s.fuels,
        services: s.services,
      }));
  } else if (entity === "lubriquemos") {
    results = data.lubriquemos.map(l => ({
      nombre: l.nombre,
      direccion: l.direccion,
      ciudad: l.ciudad,
      coords: l.coords,
      distanceKm: haversineKm(userCoords, l.coords),
    }));
  } else if (entity === "tienda") {
    results = data.tiendas.map(t => ({
      nombre: t.nombre,
      direccion: t.direccion,
      ciudad: t.ciudad,
      coords: t.coords,
      distanceKm: haversineKm(userCoords, t.coords),
    }));
  } else if (entity === "hotel") {
    results = data.hoteles.map(h => ({
      nombre: h.nombre,
      direccion: h.direccion,
      ciudad: h.ciudad,
      coords: h.coords,
      distanceKm: haversineKm(userCoords, h.coords),
      telefono: h.telefono,
    }));
  }

  return results
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, topN);
}
