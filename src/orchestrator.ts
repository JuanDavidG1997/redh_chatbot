import Anthropic from "@anthropic-ai/sdk";
import { extractIntent } from "./providers/claude";
import { search } from "./data/search";
import { geocodeAddress } from "./geocoding";
import { getSession, setCoords, setLastResults, setAwaitingLocation } from "./session";
import { sendText, sendLocation } from "./whatsapp";
import type { DataStore, SearchResult } from "./types";

function formatResults(results: SearchResult[], entity: string): string {
  if (!results.length) {
    return "Lo siento, no encontré resultados con esos filtros cerca de ti. Intenta con otros criterios.";
  }

  const labels: Record<string, string> = {
    estacion: "estación",
    lubriquemos: "Lubriquemos",
    tienda: "Tumarket",
    hotel: "hotel",
  };
  const pluralLabels: Record<string, string> = {
    estacion: "estaciones",
    lubriquemos: "Lubriquemos",
    tienda: "Tumarket",
    hotel: "hoteles",
  };
  const label = labels[entity] ?? "resultado";
  const plural = results.length === 1 ? label : (pluralLabels[entity] ?? label + "s");

  let reply = `Encontré ${results.length} ${plural} cerca de ti:\n\n`;

  results.forEach((r, i) => {
    reply += `${i + 1}. *${r.nombre}* — ${r.distanceKm.toFixed(1)} km\n`;
    reply += `   📍 ${r.direccion}, ${r.ciudad}\n`;
    if (r.fuels?.length) {
      const fuelLabels: Record<string, string> = {
        diesel: "Diésel", plus: "Plus", premium: "Premium", corriente: "Corriente",
        extra: "Extra G-Prix", gnv: "GNV", super: "Super", regular: "Regular",
        vpower: "V-Power", urea: "Urea",
      };
      const fuelNames = r.fuels.map(f => fuelLabels[f] ?? f).join(", ");
      reply += `   ⛽ ${fuelNames}\n`;
    }
    if (r.services?.length) {
      const svcLabels: Record<string, string> = {
        montallantas: "Montallantas", lubricantes: "Lubricantes", lavado: "Lavado",
        accesorios: "Accesorios", serviteca: "Serviteca",
      };
      const svcNames = r.services.map(s => svcLabels[s] ?? s).join(", ");
      reply += `   🔧 ${svcNames}\n`;
    }
    if (r.telefono) {
      reply += `   📞 ${r.telefono}\n`;
    }
    reply += "\n";
  });

  reply += "Responde con 1, 2 o 3 para recibir la ubicación en el mapa. 📌";
  return reply;
}

export async function handleMessage(
  from: string,
  type: "text" | "location",
  text: string | undefined,
  location: { latitude: number; longitude: number } | undefined,
  data: DataStore,
  systemPrompt: string,
  config: { model: string; temperature: number; whatsappToken: string; whatsappPhoneNumberId: string },
  anthropicClient: Anthropic
): Promise<void> {
  const send = (msg: string) =>
    sendText(from, msg, config.whatsappPhoneNumberId, config.whatsappToken);

  // Handle location pin
  if (type === "location" && location) {
    setCoords(from, { lat: location.latitude, lon: location.longitude });
    await send("✅ Ubicación guardada. ¿Qué estás buscando? Puedo ayudarte con estaciones de servicio, Lubriquemos, Tumarket o hoteles Leyenda cerca de ti.");
    return;
  }

  if (type !== "text" || !text) return;

  const session = getSession(from);
  const body = text.trim();

  // Handle result selection (1, 2, 3)
  if (["1", "2", "3"].includes(body) && session.lastResults?.length) {
    const idx = parseInt(body, 10) - 1;
    const result = session.lastResults[idx];
    if (result) {
      await sendLocation(
        from,
        result.coords,
        result.nombre,
        result.direccion,
        config.whatsappPhoneNumberId,
        config.whatsappToken
      );
    } else {
      await send("Opción no válida. Responde con 1, 2 o 3.");
    }
    return;
  }

  // Handle awaiting location: try to geocode the text as an address
  if (session.awaitingLocation) {
    const coords = await geocodeAddress(body);
    if (coords) {
      setCoords(from, coords);
      await send(`✅ Ubicación "${body}" encontrada. ¿Qué estás buscando?`);
    } else {
      await send("No pude encontrar esa dirección. Por favor intenta con una dirección más específica o comparte tu ubicación desde WhatsApp.");
    }
    return;
  }

  // NLU: extract intent
  const intent = await extractIntent(body, systemPrompt, config.model, config.temperature, anthropicClient);

  // Handle typed address embedded in the query itself
  if (intent.providedAddress && !session.coords) {
    const coords = await geocodeAddress(intent.providedAddress);
    if (coords) {
      setCoords(from, coords);
    }
  }

  const currentSession = getSession(from);

  if (intent.entity === "unknown" || intent.clarify) {
    await send(intent.clarify ?? "¿En qué te puedo ayudar? Puedo buscar estaciones de servicio, Lubriquemos, Tumarket o hoteles Leyenda cerca de ti.");
    return;
  }

  if (intent.needsLocation && !currentSession.coords) {
    setAwaitingLocation(from, true);
    await send("Para buscar cerca de ti necesito tu ubicación. 📍\n\nPuedes:\n• Compartir tu ubicación desde WhatsApp (clip 📎 → Ubicación)\n• O escribir tu dirección (ej: _Calle 80 # 40-20, Bogotá_)");
    return;
  }

  if (!currentSession.coords) {
    setAwaitingLocation(from, true);
    await send("¿Desde dónde quieres buscar? Comparte tu ubicación o escribe tu dirección.");
    return;
  }

  const results = search(
    intent.entity,
    intent.fuelFilters,
    intent.serviceFilters,
    currentSession.coords,
    data
  );

  setLastResults(from, results);
  await send(formatResults(results, intent.entity));
}
