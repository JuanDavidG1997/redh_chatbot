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

async function postToMeta(phoneNumberId: string, token: string, payload: unknown): Promise<void> {
  const res = await fetch(`${GRAPH_API_BASE}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`Meta API error ${res.status}: ${body}`);
  }
}

export async function sendText(
  to: string,
  text: string,
  phoneNumberId: string,
  token: string
): Promise<void> {
  await postToMeta(phoneNumberId, token, {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: text },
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
  await postToMeta(phoneNumberId, token, {
    messaging_product: "whatsapp",
    to,
    type: "location",
    location: {
      latitude: coords.lat,
      longitude: coords.lon,
      name,
      address,
    },
  });
}
