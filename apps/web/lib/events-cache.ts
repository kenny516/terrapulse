import { type EventsResult, fetchEvents } from 'terrapulse';

/**
 * Short-lived in-memory cache so that visitors never hit the official
 * sources directly. Nothing is persisted: entries expire after TTL_MS.
 * The CDN cache (see the route's Cache-Control header) absorbs most traffic.
 */
const TTL_MS = 60_000;
/** Retry sooner when a source failed, so an outage does not linger. */
const PARTIAL_TTL_MS = 10_000;

let cached: { value: EventsResult; expires: number } | null = null;
let inFlight: Promise<EventsResult> | null = null;

export async function getEvents(): Promise<EventsResult> {
  if (cached && cached.expires > Date.now()) return cached.value;
  inFlight ??= fetchEvents({ timeoutMs: 8_000 })
    .then((value) => {
      cached = { value, expires: Date.now() + (value.partial ? PARTIAL_TTL_MS : TTL_MS) };
      return value;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
