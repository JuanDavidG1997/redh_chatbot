# REDH WhatsApp Chatbot — Design Spec

**Date:** 2026-04-03  
**Author:** Juan Garcia  
**Status:** Approved

---

## Overview

A WhatsApp chatbot (in Spanish) for the REDH network in Colombia. Users ask natural-language proximity questions and the bot returns the nearest matching locations filtered by fuel type, services, or category. Integration is via the official Meta Cloud API.

---

## Architecture

```
WhatsApp User
     │  (message / location pin)
     ▼
Meta Cloud API
     │  (POST /webhook)
     ▼
Bun HTTP Server  ──── GET /webhook (verify token)
     │
     ├── Session Store (in-memory Map, 30-min TTL)
     │     └── per user: { lat, lon, lastActivity }
     │
     ├── WhatsApp Client  ──── sends replies via Graph API
     │
     ├── Orchestrator
     │     ├── Claude (NLU) ──── extracts intent + filters
     │     ├── Geocoder (Nominatim) ──── typed address → coords
     │     └── Searcher ──── haversine filter + sort → top 3
     │
     └── Data Store (loaded at startup from CSVs)
           ├── 68 gas stations  (fuels, services, coords)
           ├── 16 lubriquemos   (coords)
           ├── 22 Tumarket      (coords)
           └── 5 hotels         (coords, phone)
```

### Message Flow

1. Webhook receives message → identify user by phone number.
2. If **location pin** → save coords to session, confirm in Spanish.
3. If **text** → Claude extracts structured intent (see NLU section).
4. If location needed but missing → ask user to share pin or type address.
5. If **typed address** → Nominatim geocodes → save coords to session.
6. Filter dataset + sort by haversine distance → top 3 results.
7. Format Spanish reply → send via Meta Graph API.

---

## File Structure

```
redh_chatbot/
├── src/
│   ├── index.ts              # Bun HTTP server, webhook routing
│   ├── config.ts             # Typed env vars
│   ├── session.ts            # In-memory session store (30-min TTL)
│   ├── orchestrator.ts       # NLU → search → reply wiring
│   ├── whatsapp.ts           # Meta Graph API client (send/parse)
│   ├── geocoding.ts          # Nominatim: typed address → {lat, lon}
│   ├── data/
│   │   ├── loader.ts         # Parse CSVs at startup → typed arrays
│   │   └── search.ts         # Haversine filter + sort, returns top-N
│   └── providers/
│       └── claude.ts         # Anthropic SDK wrapper
├── prompts/
│   └── system.md             # Spanish system prompt
├── data/                     # Existing CSVs (untouched)
│   ├── estaciones_de_servicio_turedh.csv
│   ├── lubriquemos_turedh.csv
│   ├── tiendas_de_conveniencia_turedh.csv
│   └── hoteles_leyenda_turedh.csv
├── .env.example
├── Dockerfile
├── docker-compose.yml
└── package.json
```

### Component Responsibilities

| File | Single responsibility |
|---|---|
| `whatsapp.ts` | Speaks Meta API — parses inbound messages, sends outbound replies |
| `session.ts` | Stores user location + TTL, nothing else |
| `geocoding.ts` | Typed address → `{lat, lon}` via Nominatim (free, OSM-based) |
| `data/loader.ts` | Reads all 4 CSVs (semicolon-delimited) once at boot, returns typed arrays |
| `data/search.ts` | Pure function: `(entity, filters, coords) → results[]` sorted by haversine distance |
| `orchestrator.ts` | Wires Claude NLU → geocode/session → search → Spanish reply |
| `providers/claude.ts` | Anthropic SDK wrapper (same pattern as pytes_chatbot) |

---

## Claude NLU — Intent Structure

Claude receives the raw Spanish message and returns:

```typescript
interface Intent {
  entity: "estacion" | "lubriquemos" | "tienda" | "hotel" | "unknown";
  fuelFilters: string[];    // e.g. ["extra", "gnv", "diesel", "premium"]
  serviceFilters: string[]; // e.g. ["lavado", "lubricantes", "montallantas", "accesorios"]
  needsLocation: boolean;
  clarify?: string;         // Spanish question to ask user if intent is unclear
}
```

### Example Mappings

| User message | Extracted intent |
|---|---|
| "¿cuál es la estación más cercana?" | `{ entity: "estacion", needsLocation: true }` |
| "¿dónde venden extra cerca de mí?" | `{ entity: "estacion", fuelFilters: ["extra"], needsLocation: true }` |
| "estación con lavado y lubricación" | `{ entity: "estacion", serviceFilters: ["lavado", "lubricantes"], needsLocation: true }` |
| "¿hay un Tumarket cerca?" | `{ entity: "tienda", needsLocation: true }` |
| "hoteles leyenda" | `{ entity: "hotel", needsLocation: true }` |
| "hola" | `{ entity: "unknown", clarify: "¡Hola! ¿En qué te puedo ayudar? ..." }` |

---

## Reply Format

Top 3 results, in Spanish, using WhatsApp-compatible bold (`*text*`):

```
Encontré 3 estaciones cerca de ti:

1. *Estación Texaco Calle 80* — 1.2 km
   📍 Calle 80 # 68-30, Bogotá
   ⛽ Extra, Premium, Corriente
   🔧 Lavado, Lubricantes

2. *Estación Primax Av. Boyacá* — 2.1 km
   📍 Av. Boyacá # 72-15, Bogotá
   ⛽ Diesel, Extra
   🔧 Montallantas
```

Hotels additionally show phone number. Lubriquemos and Tumarket show name, distance, and address only.

After sending results, the bot always appends:
```
Responde con 1, 2 o 3 para recibir la ubicación en el mapa. 📌
```

When the user replies with `1`, `2`, or `3`, the bot sends a WhatsApp **location pin message** (native Meta API location object) for the chosen result. This requires storing the last 3 results in the session.

---

## Location Handling

- **WhatsApp location pin:** parsed directly from the Meta webhook payload (`latitude`, `longitude`), saved to session.
- **Typed address:** sent to Nominatim (`https://nominatim.openstreetmap.org/search`) with `countrycodes=co` to bias results to Colombia. Returns `{lat, lon}`.
- Session stores one location per user. Sending a new pin or address overwrites the previous one.
- Session also stores the last 3 search results so the user can request a location pin by replying `1`, `2`, or `3`.
- Sessions expire after 30 minutes of inactivity.

---

2## Meta Cloud API Integration

### Webhook Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/webhook` | Verification handshake (hub.verify_token check) |
| `POST` | `/webhook` | Receive inbound messages |

### Inbound Message Types Handled

- `type: "text"` — natural language query, or `"1"` / `"2"` / `"3"` to select a result
- `type: "location"` — WhatsApp location pin with `latitude` / `longitude`
- All other types are silently ignored

### Outbound Message Types Sent

- `type: "text"` — search results list and conversational replies
- `type: "location"` — native WhatsApp location pin sent when user selects a result (uses Meta `messages` API with `type: "location"` and `latitude`, `longitude`, `name`, `address` fields)

---

## Environment Variables

```env
# Anthropic
ANTHROPIC_API_KEY=
AI_MODEL=claude-haiku-4-5-20251001
AI_TEMPERATURE=0.3

# Meta Cloud API
WHATSAPP_TOKEN=              # Bearer token from Meta app dashboard
WHATSAPP_PHONE_NUMBER_ID=    # Phone number ID (not the actual number)
WHATSAPP_VERIFY_TOKEN=       # Any string you choose for webhook verification

# Server
PORT=3000
PROMPT_FILE=prompts/system.md
```

---

## Docker

Single container (no ChromaDB needed — simpler than pytes_chatbot):

```yaml
services:
  app:
    build: .
    ports: ["3000:3000"]
    env_file: .env
```

---

## Local Testing

1. Run `bun run dev` (or `docker compose up`)
2. Run `ngrok http 3000` to get an HTTPS tunnel
3. Paste the ngrok URL into the Meta App Dashboard → Webhooks → Callback URL
4. Send messages from WhatsApp to your test number

---

## Out of Scope

- Multi-turn conversation memory beyond location (each query is independent except for stored location)
- Directions / navigation (only distance and address are provided)
- Real-time data updates (CSVs are loaded once at startup)
- User authentication
