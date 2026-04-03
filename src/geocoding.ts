import type { Coords } from "./types";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "redh-chatbot/1.0 (contact: info@turedh.com)";

export async function geocodeAddress(address: string): Promise<Coords | null> {
  const params = new URLSearchParams({
    q: address,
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
