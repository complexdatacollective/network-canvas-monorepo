type JsonObject = Record<string, unknown>;

/** The paths that PostHog clients send events to. */
const EVENT_PATH = /^\/(?:e|batch|capture|track|i\/v0\/e)\/?$/;

// Must equal POSTHOG_LOCATION_PROPERTIES in @codaco/shared-consts, which would
// add the whole package to the Worker.
const LOCATION_PROPERTIES = ['$timezone', '$timezone_offset'];

export function isEventPath(pathname: string): boolean {
  return EVENT_PATH.test(pathname);
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Far more than PostHog accepts, and far less than the Worker's memory. */
const MAX_PAYLOAD_BYTES = 10 * 1024 * 1024;

export class PayloadTooLargeError extends Error {}

/** Stops at the limit, because a small body can expand to fill the memory. */
async function gunzip(body: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([body])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_PAYLOAD_BYTES) {
      await reader.cancel();
      throw new PayloadTooLargeError();
    }
    chunks.push(new Uint8Array(value));
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

function parseJson(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);
    return value;
  } catch {
    return undefined;
  }
}

function decodeBase64(encoded: string): string {
  // A `+` that was not escaped in the form is read as a space.
  const bytes = atob(encoded.replaceAll(' ', '+'));
  return new TextDecoder().decode(
    Uint8Array.from(bytes, (character) => character.charCodeAt(0)),
  );
}

/**
 * Reads a body as gzip or plain JSON, or as a form with JSON or base64 in its
 * `data` field, which `sendBeacon` uses. Returns undefined for anything else.
 */
export async function readPayload(body: ArrayBuffer): Promise<unknown> {
  if (body.byteLength > MAX_PAYLOAD_BYTES) throw new PayloadTooLargeError();
  try {
    const received = new Uint8Array(body);
    const isGzip = received[0] === 0x1f && received[1] === 0x8b;
    const text = new TextDecoder().decode(
      isGzip ? await gunzip(body) : received,
    );
    const payload = parseJson(text);
    if (payload !== undefined) return payload;

    const data = new URLSearchParams(text).get('data');
    if (data === null) return undefined;
    return parseJson(data) ?? parseJson(decodeBase64(data));
  } catch (error) {
    if (error instanceof PayloadTooLargeError) throw error;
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
 * False if an event asks not to be located, as anonymous feedback does, or if
 * the payload cannot be read, because it could contain such an event.
 */
export function mayBeLocated(payload: unknown): boolean {
  return (
    payload !== undefined &&
    !eventProperties(payload).some(
      (properties) => properties.$geoip_disable === true,
    )
  );
}

/** Returns whether there was anything to delete. */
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
