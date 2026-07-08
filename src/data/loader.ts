import { resolve } from "path";
import type { DataStore, GasStation, Lubriquemos, TiendaConveniencia, Hotel, Coords } from "../types";

const DATA_DIR = resolve(import.meta.dir, "../../data");

// "Otros Combustibles" is intentionally excluded — it contains free-text notes, not a boolean flag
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
  const lines = raw.replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n").filter(l => l.trim());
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
