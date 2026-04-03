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
