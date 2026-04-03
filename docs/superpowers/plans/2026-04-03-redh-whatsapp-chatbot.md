# REDH WhatsApp Chatbot — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a WhatsApp chatbot (Meta Cloud API) that answers proximity queries in Spanish about REDH network locations (gas stations, lubriquemos, convenience stores, hotels) using CSV data and Claude for NLU.

**Architecture:** Bun/TypeScript HTTP server receives Meta webhook events, uses Claude to extract intent from Spanish messages, then filters and haversine-sorts CSV data to return the top 3 nearby results. Sessions (in-memory Map, 30-min TTL) store user coordinates. Users can reply 1/2/3 to receive a WhatsApp location pin.

**Tech Stack:** Bun runtime, TypeScript, `@anthropic-ai/sdk`, Nominatim (free geocoding), Meta Cloud API, Docker.

---

## File Map

| Path | Created/Modified | Purpose |
|---|---|---|
| `package.json` | Create | Bun project, single dep: `@anthropic-ai/sdk` |
| `tsconfig.json` | Create | TypeScript config |
| `.env.example` | Create | Required env vars documented |
| `.gitignore` | Create | Ignore node_modules, .env, dist |
| `src/types.ts` | Create | All shared interfaces (Coords, GasStation, Intent, Session, …) |
| `src/config.ts` | Create | Typed env var loading + prompt file reader |
| `src/data/loader.ts` | Create | Parse all 4 semicolon-delimited CSVs at startup |
| `src/data/search.ts` | Create | Haversine distance + filter + sort → top-N results |
| `src/session.ts` | Create | In-memory session Map with 30-min TTL |
| `src/geocoding.ts` | Create | Nominatim typed-address → Coords |
| `src/providers/claude.ts` | Create | Anthropic SDK call for NLU intent extraction |
| `prompts/system.md` | Create | Spanish NLU prompt for Claude |
| `src/whatsapp.ts` | Create | Parse inbound Meta webhook + send text/location via Graph API |
| `src/orchestrator.ts` | Create | Wire session → NLU → geocode → search → format reply |
| `src/index.ts` | Create | Bun HTTP server, GET/POST /webhook routing |
| `Dockerfile` | Create | Single-container Bun image |
| `docker-compose.yml` | Create | Single service, env_file |
| `test/data/search.test.ts` | Create | Unit tests: haversine, filtering, sorting |
| `test/data/loader.test.ts` | Create | Integration test: parse real CSVs |
| `test/session.test.ts` | Create | Unit tests: session get/set/expire |
| `test/geocoding.test.ts` | Create | Unit tests: geocoding with mocked fetch |
| `test/whatsapp.test.ts` | Create | Unit tests: parse inbound payloads |

---

## CSV Column Reference

**estaciones_de_servicio_turedh.csv** (semicolon-delimited, UTF-8 BOM, `TRUE`/`FALSE` booleans):
```
Región;Ciudad;Nombre Estación;Bandera;Dirección;Latitud;Longitud;
Diésel;Plus;Premium;Corriente;Extra G-Prix;GNV;Super;Regular;V-Power;Urea;Otros Combustibles;
Montallantas;Lubricantes;Lavado;Accesorios;Serviteca
```
Fuel normalization: `Diésel→diesel`, `Plus→plus`, `Premium→premium`, `Corriente→corriente`,
`Extra G-Prix→extra`, `GNV→gnv`, `Super→super`, `Regular→regular`, `V-Power→vpower`, `Urea→urea`
Service normalization: `Montallantas→montallantas`, `Lubricantes→lubricantes`, `Lavado→lavado`, `Accesorios→accesorios`, `Serviteca→serviteca`
(`Otros Combustibles` column is skipped.)

**lubriquemos_turedh.csv**: `Nombre;Región;Ciudad;Dirección;Latitud;Longitud`
**tiendas_de_conveniencia_turedh.csv**: `Marca;Nombre;Región;Ciudad;Dirección;Latitud;Longitud`
**hoteles_leyenda_turedh.csv**: `Nombre;Región;Ciudad;Dirección;Latitud;Longitud;Teléfono Reservas`

All CSVs: semicolon delimiter, UTF-8 BOM (`\uFEFF`) on first line, must be stripped.

---

## Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.env.example`
- Create: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "redh-chatbot",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "bun src/index.ts",
    "dev": "bun --watch src/index.ts",
    "test": "bun test"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.82.0"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "typescript": "^5.0.0"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "outDir": "dist",
    "rootDir": "."
  },
  "include": ["src", "test"]
}
```

- [ ] **Step 3: Create .env.example**

```env
# Anthropic
ANTHROPIC_API_KEY=your-key-here
AI_MODEL=claude-haiku-4-5-20251001
AI_TEMPERATURE=0.3

# Meta Cloud API
WHATSAPP_TOKEN=your-meta-bearer-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-number-id
WHATSAPP_VERIFY_TOKEN=any-random-string-you-choose

# Server
PORT=3000
PROMPT_FILE=prompts/system.md
```

- [ ] **Step 4: Create .gitignore**

```
node_modules/
.env
dist/
*.js.map
```

- [ ] **Step 5: Install dependencies**

```bash
bun install
```

Expected output: `bun.lock` created, `node_modules/` populated with `@anthropic-ai/sdk`.

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.json .env.example .gitignore bun.lock
git commit -m "feat: project scaffolding"
```

---

## Task 2: Shared Types

**Files:**
- Create: `src/types.ts`

- [ ] **Step 1: Create src/types.ts**

```typescript
export interface Coords {
  lat: number;
  lon: number;
}

export interface GasStation {
  nombre: string;
  bandera: string;
  ciudad: string;
  direccion: string;
  coords: Coords;
  fuels: string[];    // normalized names: "diesel", "plus", "premium", "corriente", "extra", "gnv", "super", "regular", "vpower", "urea"
  services: string[]; // normalized names: "montallantas", "lubricantes", "lavado", "accesorios", "serviteca"
}

export interface Lubriquemos {
  nombre: string;
  ciudad: string;
  direccion: string;
  coords: Coords;
}

export interface TiendaConveniencia {
  nombre: string;
  marca: string;
  ciudad: string;
  direccion: string;
  coords: Coords;
}

export interface Hotel {
  nombre: string;
  ciudad: string;
  direccion: string;
  coords: Coords;
  telefono: string;
}

export interface SearchResult {
  nombre: string;
  direccion: string;
  ciudad: string;
  coords: Coords;
  distanceKm: number;
  fuels?: string[];
  services?: string[];
  telefono?: string;
}

export interface Intent {
  entity: "estacion" | "lubriquemos" | "tienda" | "hotel" | "unknown";
  fuelFilters: string[];
  serviceFilters: string[];
  needsLocation: boolean;
  providedAddress?: string; // set when user includes an address in their query
  clarify?: string;         // Spanish question to send back when entity is "unknown"
}

export interface Session {
  coords?: Coords;
  lastResults?: SearchResult[];
  awaitingLocation: boolean; // true after bot asks for location, next text will be geocoded
  lastActivity: number;      // Date.now()
}

export interface DataStore {
  estaciones: GasStation[];
  lubriquemos: Lubriquemos[];
  tiendas: TiendaConveniencia[];
  hoteles: Hotel[];
}
```

- [ ] **Step 2: Commit**

```bash
git add src/types.ts
git commit -m "feat: shared types"
```

---

## Task 3: Config

**Files:**
- Create: `src/config.ts`

- [ ] **Step 1: Create src/config.ts**

```typescript
import { resolve } from "path";

export interface Config {
  port: number;
  model: string;
  temperature: number;
  anthropicApiKey: string;
  whatsappToken: string;
  whatsappPhoneNumberId: string;
  whatsappVerifyToken: string;
  promptFile: string;
}

export function loadConfig(): Config {
  return {
    port: Number(process.env.PORT) || 3000,
    model: process.env.AI_MODEL || "claude-haiku-4-5-20251001",
    temperature: Number(process.env.AI_TEMPERATURE) || 0.3,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
    whatsappToken: process.env.WHATSAPP_TOKEN || "",
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
    promptFile: process.env.PROMPT_FILE || "prompts/system.md",
  };
}

export async function loadPrompt(relativePath: string): Promise<string> {
  const absolutePath = resolve(import.meta.dir, "..", relativePath);
  const file = Bun.file(absolutePath);
  return (await file.text()).trim();
}
```

- [ ] **Step 2: Commit**

```bash
git add src/config.ts
git commit -m "feat: config loader"
```

---

## Task 4: Data Loader

**Files:**
- Create: `src/data/loader.ts`
- Create: `test/data/loader.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// test/data/loader.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
bun test test/data/loader.test.ts
```

Expected: FAIL — `Cannot find module '../../src/data/loader'`

- [ ] **Step 3: Create src/data/loader.ts**

```typescript
import { resolve } from "path";
import type { DataStore, GasStation, Lubriquemos, TiendaConveniencia, Hotel, Coords } from "../types";

const DATA_DIR = resolve(import.meta.dir, "../../data");

const FUEL_MAP: Record<string, string> = {
  "Diésel": "diesel",
  "Plus": "plus",
  "Premium": "premium",
  "Corriente": "corriente",
  "Extra G-Prix": "extra",
  "GNV": "gnv",
  "Super": "super",
  "Regular": "regular",
  "V-Power": "vpower",
  "Urea": "urea",
};

const SERVICE_MAP: Record<string, string> = {
  "Montallantas": "montallantas",
  "Lubricantes": "lubricantes",
  "Lavado": "lavado",
  "Accesorios": "accesorios",
  "Serviteca": "serviteca",
};

async function readCsv(filename: string): Promise<string[][]> {
  const path = resolve(DATA_DIR, filename);
  const raw = await Bun.file(path).text();
  const lines = raw.replace(/^\uFEFF/, "").split("\n").filter(l => l.trim());
  return lines.map(l => l.split(";"));
}

function parseCoords(latStr: string, lonStr: string): Coords {
  return {
    lat: parseFloat(latStr.trim()),
    lon: parseFloat(lonStr.trim()),
  };
}

async function loadEstaciones(): Promise<GasStation[]> {
  const rows = await readCsv("estaciones_de_servicio_turedh.csv");
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).map(cols => {
    const get = (name: string) => (cols[headers.indexOf(name)] || "").trim();
    const fuels = Object.entries(FUEL_MAP)
      .filter(([col]) => get(col).toUpperCase() === "TRUE")
      .map(([, norm]) => norm);
    const services = Object.entries(SERVICE_MAP)
      .filter(([col]) => get(col).toUpperCase() === "TRUE")
      .map(([, norm]) => norm);
    return {
      nombre: get("Nombre Estación"),
      bandera: get("Bandera"),
      ciudad: get("Ciudad"),
      direccion: get("Dirección"),
      coords: parseCoords(get("Latitud"), get("Longitud")),
      fuels,
      services,
    };
  }).filter(s => !isNaN(s.coords.lat) && !isNaN(s.coords.lon));
}

async function loadLubriquemos(): Promise<Lubriquemos[]> {
  const rows = await readCsv("lubriquemos_turedh.csv");
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).map(cols => {
    const get = (name: string) => (cols[headers.indexOf(name)] || "").trim();
    return {
      nombre: get("Nombre"),
      ciudad: get("Ciudad"),
      direccion: get("Dirección"),
      coords: parseCoords(get("Latitud"), get("Longitud")),
    };
  }).filter(s => !isNaN(s.coords.lat) && !isNaN(s.coords.lon));
}

async function loadTiendas(): Promise<TiendaConveniencia[]> {
  const rows = await readCsv("tiendas_de_conveniencia_turedh.csv");
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).map(cols => {
    const get = (name: string) => (cols[headers.indexOf(name)] || "").trim();
    return {
      nombre: get("Nombre"),
      marca: get("Marca"),
      ciudad: get("Ciudad"),
      direccion: get("Dirección"),
      coords: parseCoords(get("Latitud"), get("Longitud")),
    };
  }).filter(s => !isNaN(s.coords.lat) && !isNaN(s.coords.lon));
}

async function loadHoteles(): Promise<Hotel[]> {
  const rows = await readCsv("hoteles_leyenda_turedh.csv");
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1).map(cols => {
    const get = (name: string) => (cols[headers.indexOf(name)] || "").trim();
    return {
      nombre: get("Nombre"),
      ciudad: get("Ciudad"),
      direccion: get("Dirección"),
      coords: parseCoords(get("Latitud"), get("Longitud")),
      telefono: get("Teléfono Reservas"),
    };
  }).filter(s => !isNaN(s.coords.lat) && !isNaN(s.coords.lon));
}

export async function loadData(): Promise<DataStore> {
  const [estaciones, lubriquemos, tiendas, hoteles] = await Promise.all([
    loadEstaciones(),
    loadLubriquemos(),
    loadTiendas(),
    loadHoteles(),
  ]);
  return { estaciones, lubriquemos, tiendas, hoteles };
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test test/data/loader.test.ts
```

Expected: all 6 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/data/loader.ts test/data/loader.test.ts
git commit -m "feat: CSV data loader for all 4 REDH datasets"
```

---

## Task 5: Search Engine

**Files:**
- Create: `src/data/search.ts`
- Create: `test/data/search.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// test/data/search.test.ts
import { describe, it, expect } from "bun:test";
import { haversineKm, search } from "../../src/data/search";
import type { DataStore } from "../../src/types";

const BOGOTA: { lat: number; lon: number } = { lat: 4.711, lon: -74.0721 };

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

  it("calculates known distance between Bogotá and Medellín (~210 km)", () => {
    const medellin = { lat: 6.2442, lon: -75.5812 };
    const dist = haversineKm(BOGOTA, medellin);
    expect(dist).toBeGreaterThan(200);
    expect(dist).toBeLessThan(220);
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test test/data/search.test.ts
```

Expected: FAIL — `Cannot find module '../../src/data/search'`

- [ ] **Step 3: Create src/data/search.ts**

```typescript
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
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test test/data/search.test.ts
```

Expected: all 9 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/data/search.ts test/data/search.test.ts
git commit -m "feat: search engine with haversine distance and filters"
```

---

## Task 6: Session Store

**Files:**
- Create: `src/session.ts`
- Create: `test/session.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// test/session.test.ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test test/session.test.ts
```

Expected: FAIL — `Cannot find module '../src/session'`

- [ ] **Step 3: Create src/session.ts**

```typescript
import type { Session, Coords, SearchResult } from "./types";

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

const store = new Map<string, Session>();

export function getSession(phone: string): Session {
  const existing = store.get(phone);
  if (existing && Date.now() - existing.lastActivity < SESSION_TTL_MS) {
    existing.lastActivity = Date.now();
    return existing;
  }
  const fresh: Session = { awaitingLocation: false, lastActivity: Date.now() };
  store.set(phone, fresh);
  return fresh;
}

export function setCoords(phone: string, coords: Coords): void {
  const s = getSession(phone);
  s.coords = coords;
  s.awaitingLocation = false;
}

export function setLastResults(phone: string, results: SearchResult[]): void {
  const s = getSession(phone);
  s.lastResults = results;
}

/** For testing only — clears all sessions. */
export function clearSessions(): void {
  store.clear();
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test test/session.test.ts
```

Expected: all 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/session.ts test/session.test.ts
git commit -m "feat: in-memory session store with 30-min TTL"
```

---

## Task 7: Geocoding

**Files:**
- Create: `src/geocoding.ts`
- Create: `test/geocoding.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// test/geocoding.test.ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test test/geocoding.test.ts
```

Expected: FAIL — `Cannot find module '../src/geocoding'`

- [ ] **Step 3: Create src/geocoding.ts**

```typescript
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

  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
  });

  if (!res.ok) return null;

  const data = (await res.json()) as { lat: string; lon: string }[];
  if (!data.length) return null;

  return {
    lat: parseFloat(data[0].lat),
    lon: parseFloat(data[0].lon),
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test test/geocoding.test.ts
```

Expected: all 2 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/geocoding.ts test/geocoding.test.ts
git commit -m "feat: Nominatim geocoding for Colombian addresses"
```

---

## Task 8: Claude NLU Provider + System Prompt

**Files:**
- Create: `prompts/system.md`
- Create: `src/providers/claude.ts`

- [ ] **Step 1: Create prompts/system.md**

```markdown
Eres un extractor de intenciones para un chatbot de WhatsApp de la red REDH en Colombia.

Dado un mensaje en español del usuario, extrae la intención y devuelve SOLO un objeto JSON válido con esta estructura exacta (sin texto adicional, sin markdown, sin bloques de código):

{
  "entity": "estacion" | "lubriquemos" | "tienda" | "hotel" | "unknown",
  "fuelFilters": [],
  "serviceFilters": [],
  "needsLocation": true | false,
  "providedAddress": null | "la dirección que mencionó el usuario",
  "clarify": null | "pregunta amigable en español"
}

Reglas para entity:
- "estacion": preguntas sobre estaciones de servicio, gasolina, combustible, EDS, surtidor, bomba de gasolina
- "lubriquemos": cambio de aceite, lubricación de motor, Lubriquemos
- "tienda": Tumarket, tienda de conveniencia, mini mercado
- "hotel": hotel, alojamiento, hospedaje, dónde dormir, Hotel Leyenda
- "unknown": saludos, preguntas fuera de tema, mensajes ambiguos

Valores válidos para fuelFilters (solo incluir los que el usuario menciona):
"diesel", "plus", "premium", "corriente", "extra", "gnv", "super", "regular", "vpower", "urea"

Sinónimos: "diésel"→"diesel", "corriente"→"corriente", "extra g-prix"→"extra", "v-power"→"vpower", "gas natural"→"gnv"

Valores válidos para serviceFilters (solo incluir los que el usuario menciona):
"montallantas", "lubricantes", "lavado", "accesorios", "serviteca"

Sinónimos: "lavado de carro"→"lavado", "cambio de llanta"→"montallantas", "aceite"→"lubricantes"

Nota: si el usuario pregunta por "lubricantes" como servicio en una estación (no cambio de aceite de motor), usa entity "estacion" + serviceFilters: ["lubricantes"].

Reglas para needsLocation:
- true si la pregunta implica proximidad: "cerca", "más cercana", "en mi zona", "por aquí", "cerca de mí", "cerca de [lugar]", etc.
- true si es una búsqueda sin ubicación específica (asume que el usuario quiere resultados cercanos)
- false solo si el usuario claramente pide información general sin proximidad

Reglas para providedAddress:
- Extrae la dirección si el usuario la incluye en su mensaje (ej: "estaciones cerca de Calle 80 # 40-20, Bogotá" → "Calle 80 # 40-20, Bogotá")
- null si no hay dirección en el mensaje

Reglas para clarify:
- Solo usa clarify si entity es "unknown". Escribe una pregunta amigable en español explicando qué puede hacer el bot.
- Si entity NO es "unknown", clarify debe ser null.

Ejemplo de respuesta correcta para "¿dónde hay extra cerca?":
{"entity":"estacion","fuelFilters":["extra"],"serviceFilters":[],"needsLocation":true,"providedAddress":null,"clarify":null}
```

- [ ] **Step 2: Create src/providers/claude.ts**

```typescript
import Anthropic from "@anthropic-ai/sdk";
import type { Intent } from "../types";

export function createClaudeProvider(apiKey: string, clientOverride?: Anthropic) {
  const client = clientOverride ?? new Anthropic({ apiKey });
  return { client };
}

export async function extractIntent(
  message: string,
  systemPrompt: string,
  model: string,
  temperature: number,
  client: Anthropic
): Promise<Intent> {
  const response = await client.messages.create({
    model,
    max_tokens: 256,
    temperature,
    system: systemPrompt,
    messages: [{ role: "user", content: message }],
  });

  const textBlock = response.content.find(b => b.type === "text");
  const raw = textBlock?.type === "text" ? textBlock.text.trim() : "";

  try {
    const parsed = JSON.parse(raw) as Intent;
    return {
      entity: parsed.entity ?? "unknown",
      fuelFilters: parsed.fuelFilters ?? [],
      serviceFilters: parsed.serviceFilters ?? [],
      needsLocation: parsed.needsLocation ?? true,
      providedAddress: parsed.providedAddress ?? undefined,
      clarify: parsed.clarify ?? undefined,
    };
  } catch {
    return {
      entity: "unknown",
      fuelFilters: [],
      serviceFilters: [],
      needsLocation: false,
      clarify: "Lo siento, no entendí tu mensaje. ¿Me puedes preguntar por una estación, Lubriquemos, Tumarket o hotel cerca de ti?",
    };
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add prompts/system.md src/providers/claude.ts
git commit -m "feat: Claude NLU provider and Spanish system prompt"
```

---

## Task 9: WhatsApp Client

**Files:**
- Create: `src/whatsapp.ts`
- Create: `test/whatsapp.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// test/whatsapp.test.ts
import { describe, it, expect, mock, beforeEach } from "bun:test";
import { parseInbound } from "../src/whatsapp";

// Fixture: inbound text message from Meta webhook POST body
const textPayload = {
  object: "whatsapp_business_account",
  entry: [{
    changes: [{
      value: {
        messages: [{
          from: "573001234567",
          type: "text",
          text: { body: "¿cuál es la estación más cercana?" },
        }],
      },
      field: "messages",
    }],
  }],
};

// Fixture: inbound location message
const locationPayload = {
  object: "whatsapp_business_account",
  entry: [{
    changes: [{
      value: {
        messages: [{
          from: "573001234567",
          type: "location",
          location: { latitude: 4.711, longitude: -74.072 },
        }],
      },
      field: "messages",
    }],
  }],
};

// Fixture: unsupported type
const imagePayload = {
  object: "whatsapp_business_account",
  entry: [{
    changes: [{
      value: {
        messages: [{
          from: "573001234567",
          type: "image",
          image: { id: "abc123" },
        }],
      },
      field: "messages",
    }],
  }],
};

// Fixture: entry with no messages (status update)
const statusPayload = {
  object: "whatsapp_business_account",
  entry: [{
    changes: [{
      value: { statuses: [{ id: "wamid", status: "delivered" }] },
      field: "messages",
    }],
  }],
};

describe("parseInbound", () => {
  it("parses a text message", () => {
    const msg = parseInbound(textPayload);
    expect(msg).not.toBeNull();
    expect(msg!.from).toBe("573001234567");
    expect(msg!.type).toBe("text");
    expect(msg!.text).toBe("¿cuál es la estación más cercana?");
  });

  it("parses a location message", () => {
    const msg = parseInbound(locationPayload);
    expect(msg).not.toBeNull();
    expect(msg!.from).toBe("573001234567");
    expect(msg!.type).toBe("location");
    expect(msg!.location?.latitude).toBe(4.711);
    expect(msg!.location?.longitude).toBe(-74.072);
  });

  it("returns null for unsupported message type", () => {
    const msg = parseInbound(imagePayload);
    expect(msg).toBeNull();
  });

  it("returns null for status-only payloads", () => {
    const msg = parseInbound(statusPayload);
    expect(msg).toBeNull();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
bun test test/whatsapp.test.ts
```

Expected: FAIL — `Cannot find module '../src/whatsapp'`

- [ ] **Step 3: Create src/whatsapp.ts**

```typescript
import type { Coords } from "./types";

const GRAPH_API_VERSION = "v20.0";
const GRAPH_API_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

export interface InboundMessage {
  from: string;
  type: "text" | "location";
  text?: string;
  location?: { latitude: number; longitude: number };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseInbound(body: any): InboundMessage | null {
  try {
    const messages = body?.entry?.[0]?.changes?.[0]?.value?.messages;
    if (!messages?.length) return null;
    const msg = messages[0];
    if (msg.type === "text") {
      return { from: msg.from, type: "text", text: msg.text?.body ?? "" };
    }
    if (msg.type === "location") {
      return {
        from: msg.from,
        type: "location",
        location: { latitude: msg.location.latitude, longitude: msg.location.longitude },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function sendText(
  to: string,
  text: string,
  phoneNumberId: string,
  token: string
): Promise<void> {
  await fetch(`${GRAPH_API_BASE}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    }),
  });
}

export async function sendLocation(
  to: string,
  coords: Coords,
  name: string,
  address: string,
  phoneNumberId: string,
  token: string
): Promise<void> {
  await fetch(`${GRAPH_API_BASE}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "location",
      location: {
        latitude: coords.lat,
        longitude: coords.lon,
        name,
        address,
      },
    }),
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
bun test test/whatsapp.test.ts
```

Expected: all 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/whatsapp.ts test/whatsapp.test.ts
git commit -m "feat: WhatsApp client — parse inbound, send text and location pins"
```

---

## Task 10: Orchestrator

**Files:**
- Create: `src/orchestrator.ts`

- [ ] **Step 1: Create src/orchestrator.ts**

```typescript
import Anthropic from "@anthropic-ai/sdk";
import { extractIntent } from "./providers/claude";
import { search } from "./data/search";
import { geocodeAddress } from "./geocoding";
import { getSession, setCoords, setLastResults } from "./session";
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
  const label = labels[entity] ?? "resultado";
  const plural = results.length === 1 ? label : label + "s";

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
  config: { model: string; temperature: number; anthropicApiKey: string; whatsappToken: string; whatsappPhoneNumberId: string },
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
    const idx = parseInt(body) - 1;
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

  // Handle typed address in the query itself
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
    currentSession.awaitingLocation = true;
    await send("Para buscar cerca de ti necesito tu ubicación. 📍\n\nPuedes:\n• Compartir tu ubicación desde WhatsApp (clip 📎 → Ubicación)\n• O escribir tu dirección (ej: _Calle 80 # 40-20, Bogotá_)");
    return;
  }

  if (!currentSession.coords) {
    currentSession.awaitingLocation = true;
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
```

- [ ] **Step 2: Commit**

```bash
git add src/orchestrator.ts
git commit -m "feat: orchestrator — NLU to search to WhatsApp reply"
```

---

## Task 11: HTTP Server

**Files:**
- Create: `src/index.ts`

- [ ] **Step 1: Create src/index.ts**

```typescript
import Anthropic from "@anthropic-ai/sdk";
import { loadConfig, loadPrompt } from "./config";
import { loadData } from "./data/loader";
import { parseInbound } from "./whatsapp";
import { handleMessage } from "./orchestrator";

const config = loadConfig();

if (!config.anthropicApiKey) {
  console.error("❌ ANTHROPIC_API_KEY is missing");
  process.exit(1);
}
if (!config.whatsappToken || !config.whatsappPhoneNumberId || !config.whatsappVerifyToken) {
  console.error("❌ WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_VERIFY_TOKEN are required");
  process.exit(1);
}

const [systemPrompt, data] = await Promise.all([
  loadPrompt(config.promptFile),
  loadData(),
]);

const anthropicClient = new Anthropic({ apiKey: config.anthropicApiKey });

console.log(
  `✅ REDH Chatbot ready — ${data.estaciones.length} estaciones, ` +
  `${data.lubriquemos.length} lubriquemos, ` +
  `${data.tiendas.length} tiendas, ` +
  `${data.hoteles.length} hoteles`
);

export function startServer() {
  return Bun.serve({
    port: config.port,
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url);

      // Health check
      if (req.method === "GET" && url.pathname === "/") {
        return new Response("REDH Chatbot is running!", { status: 200 });
      }

      // Webhook verification (Meta GET challenge)
      if (req.method === "GET" && url.pathname === "/webhook") {
        const mode = url.searchParams.get("hub.mode");
        const token = url.searchParams.get("hub.verify_token");
        const challenge = url.searchParams.get("hub.challenge");
        if (mode === "subscribe" && token === config.whatsappVerifyToken) {
          return new Response(challenge ?? "", { status: 200 });
        }
        return new Response("Forbidden", { status: 403 });
      }

      // Webhook inbound messages (Meta POST)
      if (req.method === "POST" && url.pathname === "/webhook") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return new Response("Bad Request", { status: 400 });
        }

        const msg = parseInbound(body);
        if (msg) {
          // Process asynchronously — respond to Meta immediately (required within 5s)
          handleMessage(
            msg.from,
            msg.type,
            msg.text,
            msg.location,
            data,
            systemPrompt,
            config,
            anthropicClient
          ).catch(err => console.error("handleMessage error:", err));
        }

        return new Response("EVENT_RECEIVED", { status: 200 });
      }

      return new Response("Not Found", { status: 404 });
    },
  });
}

if (import.meta.main) {
  const server = startServer();
  console.log(`🚀 Listening on port ${server.port}...`);
}
```

- [ ] **Step 2: Verify the server starts (no .env needed — just check for startup error)**

```bash
ANTHROPIC_API_KEY=test WHATSAPP_TOKEN=test WHATSAPP_PHONE_NUMBER_ID=test WHATSAPP_VERIFY_TOKEN=test bun src/index.ts &
sleep 2
curl -s http://localhost:3000/
kill %1
```

Expected output: `REDH Chatbot is running!`

- [ ] **Step 3: Commit**

```bash
git add src/index.ts
git commit -m "feat: Bun HTTP server with Meta webhook routing"
```

---

## Task 12: Docker Files

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`

- [ ] **Step 1: Create Dockerfile**

```dockerfile
FROM oven/bun:1-slim AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

FROM base AS runner
COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 bunuser

USER bunuser
EXPOSE 3000
CMD ["bun", "src/index.ts"]
```

- [ ] **Step 2: Create docker-compose.yml**

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file: .env
    restart: unless-stopped
```

- [ ] **Step 3: Commit**

```bash
git add Dockerfile docker-compose.yml
git commit -m "feat: Docker single-container setup"
```

---

## Task 13: Run All Tests

- [ ] **Step 1: Run the full test suite**

```bash
bun test
```

Expected: all tests in `test/` PASS. Output should show tests from:
- `test/data/loader.test.ts` (6 tests)
- `test/data/search.test.ts` (9 tests)
- `test/session.test.ts` (5 tests)
- `test/geocoding.test.ts` (2 tests)
- `test/whatsapp.test.ts` (4 tests)

Total: 26 tests, all PASS.

- [ ] **Step 2: Commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: address any test failures"
```

---

## Local Testing Checklist (Manual, after implementation)

1. Copy `.env.example` to `.env` and fill in real values (Anthropic key + Meta credentials)
2. Start server: `bun run dev`
3. In a separate terminal: `ngrok http 3000`
4. In Meta App Dashboard → WhatsApp → Configuration → Webhook: paste the ngrok URL + `/webhook`, set verify token to match `WHATSAPP_VERIFY_TOKEN`
5. Subscribe to the `messages` field
6. From your WhatsApp test number, send:
   - `"hola"` → bot should ask what you're looking for
   - Share a location pin → bot should confirm and ask for query
   - `"estación con extra y lavado"` → should return 3 results
   - Reply `"1"` → should receive a location pin on the map
   - `"estaciones cerca de Calle 80 # 40-20, Bogotá"` → bot geocodes + returns results
