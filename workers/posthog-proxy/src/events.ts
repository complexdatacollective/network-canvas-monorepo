type JsonObject = Record<string, unknown>;

/** The paths that PostHog clients send events to. */
const EVENT_PATH = /^\/(?:e|batch|capture|track|i\/v0\/e)\/?$/;

/**
 * Must equal POSTHOG_LOCATION_PROPERTIES in @codaco/shared-consts. They are
 * repeated here because that import would add the whole package to the Worker.
 */
const LOCATION_PROPERTIES = ['$timezone', '$timezone_offset'];

export function isEventPath(pathname: string): boolean {
  return EVENT_PATH.test(pathname);
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function gunzip(body: ArrayBuffer): Promise<string> {
  const stream = new Blob([body])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/**
 * Reads a request body in any of the formats that PostHog clients send: gzip,
 * JSON, or base64 in a form field, which `sendBeacon` uses. Returns undefined
 * for anything else.
 */
export async function readPayload(body: ArrayBuffer): Promise<unknown> {
  try {
    const [first, second] = new Uint8Array(body);
    const isGzip = first === 0x1f && second === 0x8b;
    let text = isGzip ? await gunzip(body) : new TextDecoder().decode(body);

    if (text.startsWith('data=')) {
      const encoded = new URLSearchParams(text).get('data') ?? '';
      text = new TextDecoder().decode(
        Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0)),
      );
    }

    const payload: unknown = JSON.parse(text);
    return payload;
  } catch {
    return undefined;
  }
}

/** The properties of each event in a payload: one event, a list or a batch. */
function eventProperties(payload: unknown): JsonObject[] {
  let events: unknown[] = [payload];
  if (Array.isArray(payload)) events = payload;
  else if (isObject(payload) && Array.isArray(payload.batch)) {
    events = payload.batch;
  }
  return events
    .filter(isObject)
    .map((event) => event.properties)
    .filter(isObject);
}

/**
 * Whether a payload may be sent with the network address of the person. It may
 * not if an event asks not to be located, as anonymous feedback does, or if the
 * payload cannot be read, because it could contain such an event.
 */
export function mayBeLocated(payload: unknown): boolean {
  return (
    payload !== undefined &&
    !eventProperties(payload).some(
      (properties) => properties.$geoip_disable === true,
    )
  );
}

/**
 * Deletes the properties that show roughly where the person is. Returns whether
 * there were any.
 */
export function deleteLocations(payload: unknown): boolean {
  let deleted = false;
  for (const properties of eventProperties(payload)) {
    for (const key of LOCATION_PROPERTIES) {
      if (key in properties) {
        delete properties[key];
        deleted = true;
      }
    }
  }
  return deleted;
}
