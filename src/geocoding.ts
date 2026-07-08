import type { Coords } from "./types";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "redh-chatbot/1.0 (contact: info@turedh.com)";

/**
 * Normalize Colombian address notation for Nominatim.
 *
 * Colombian format: "Carrera X # Y-Z, City" means "Carrera X at Calle Y, door Z".
 * Nominatim ignores the cross-street number and misplaces the result.
 * Swapping to "Calle Y # X, City" produces accurate results — but ONLY when a city
 * is present, because without it Nominatim picks random locations across Colombia.
 *
 * "Carrera 57 # 159-11, Bogotá" → "Calle 159 # 57, Bogotá"
 * "Carrera 57 # 159-11"         → unchanged (no city → don't risk wider mismatch)
 * "Calle 80 # 40-20, Bogotá"    → "Calle 80 # 40, Bogotá"
 */
function normalizeColombianAddress(address: string): string {
  const match = address.match(
    /^(carrera|transversal|diagonal)\s+(\d+[a-z]?)\s*#\s*(\d+[a-z]?)\s*[-–]\s*\d+\s*,\s*(.+)/i,
  );
  if (match) {
    const [, , primary, cross, city] = match;
    // Swap: "Carrera X # Y-Z, City" → "Calle Y # X, City"
    return `Calle ${cross} # ${primary}, ${city.trim()}`;
  }
  // Strip just the door number ("-Z") for other formats so Nominatim doesn't choke on it
  return address.replace(/(#\s*\d+[a-z]?)\s*[-–]\s*\d+/i, "$1").trim();
}

export async function geocodeAddress(address: string): Promise<Coords | null> {
  const params = new URLSearchParams({
    q: normalizeColombianAddress(address),
    countrycodes: "co",
    format: "json",
    limit: "1",
  });
  const url = `${NOMINATIM_URL}?${params}`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
    });

    if (!res.ok) return null;

    const data = (await res.json()) as { lat: string; lon: string }[];
    if (!data.length) return null;

    const lat = parseFloat(data[0].lat);
    const lon = parseFloat(data[0].lon);
    if (isNaN(lat) || isNaN(lon)) return null;

    return { lat, lon };
  } catch {
    return null;
  }
}
