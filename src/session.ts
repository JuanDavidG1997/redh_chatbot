import type { Session, Coords, SearchResult } from "./types";

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

const store = new Map<string, Session>();

// Periodically evict expired sessions so the Map doesn't grow unbounded in production
setInterval(() => {
  const now = Date.now();
  for (const [key, session] of store) {
    if (now - session.lastActivity >= SESSION_TTL_MS) store.delete(key);
  }
}, SESSION_TTL_MS);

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

export function setAwaitingLocation(phone: string, value: boolean): void {
  const s = getSession(phone);
  s.awaitingLocation = value;
}

/** For testing only — clears all sessions. */
export function clearSessions(): void {
  store.clear();
}
