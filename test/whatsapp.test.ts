import { describe, it, expect, mock, beforeEach } from "bun:test";
import { parseInbound, sendText, sendLocation } from "../src/whatsapp";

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

describe("sendText", () => {
  let fetchMock: ReturnType<typeof mock>;
  let capturedBody: unknown;

  beforeEach(() => {
    fetchMock = mock(async (_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(init?.body as string);
      return new Response("{}", { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;
  });

  it("sends correct Meta API payload for text message", async () => {
    await sendText("573001234567", "Hola!", "PHONE_ID", "TOKEN");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(capturedBody).toMatchObject({
      messaging_product: "whatsapp",
      to: "573001234567",
      type: "text",
      text: { body: "Hola!" },
    });
  });
});

describe("sendLocation", () => {
  let fetchMock: ReturnType<typeof mock>;
  let capturedBody: unknown;

  beforeEach(() => {
    fetchMock = mock(async (_url: string, init?: RequestInit) => {
      capturedBody = JSON.parse(init?.body as string);
      return new Response("{}", { status: 200 });
    });
    globalThis.fetch = fetchMock as typeof fetch;
  });

  it("sends correct Meta API payload for location pin", async () => {
    await sendLocation(
      "573001234567",
      { lat: 4.711, lon: -74.072 },
      "EDS Texaco",
      "Calle 80 # 68-30",
      "PHONE_ID",
      "TOKEN"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(capturedBody).toMatchObject({
      messaging_product: "whatsapp",
      to: "573001234567",
      type: "location",
      location: {
        latitude: 4.711,
        longitude: -74.072,
        name: "EDS Texaco",
        address: "Calle 80 # 68-30",
      },
    });
  });
});
