import {
  type Footprint,
  fetchGdacsFootprint,
  type HazardEvent,
  parseGdacsEventId,
} from 'terrapulse';

/**
 * Footprints change only with a new GDACS episode (every few hours),
 * so they are kept 10 minutes in memory, keyed by event and episode.
 * Nothing is persisted; old entries are dropped as new ones come in.
 */
const TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 50;

const cache = new Map<string, { value: Footprint | null; expires: number }>();
const inFlight = new Map<string, Promise<Footprint | null>>();

/** Footprint of an event, or null when the source publishes none (USGS, or GDACS failed). */
export function getFootprint(event: HazardEvent): Promise<Footprint | null> {
  const episode = event.metrics?.episode;
  return episode === undefined ? Promise.resolve(null) : getFootprintById(event.id, episode);
}

/** Same, from the event id and GDACS episode, without loading the event list. */
export async function getFootprintById(id: string, episode: number): Promise<Footprint | null> {
  if (!parseGdacsEventId(id) || !Number.isInteger(episode) || episode < 0) return null;
  const key = `${id}#${episode}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  let pending = inFlight.get(key);
  if (!pending) {
    pending = fetchGdacsFootprint(id, episode, { timeoutMs: 20_000 })
      .then((value) => {
        remember(key, value, TTL_MS);
        return value;
      })
      .catch((error: unknown) => {
        console.warn(
          `[footprint] ${key}: ${error instanceof Error ? error.message : String(error)}`,
        );
        // Try again in a minute rather than hammering GDACS.
        remember(key, null, 60_000);
        return null;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  return pending;
}

function remember(key: string, value: Footprint | null, ttl: number) {
  cache.set(key, { value, expires: Date.now() + ttl });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}
