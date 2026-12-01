import { z } from 'zod';
import { errorMessage, getJson, type RequestOptions } from '../http.js';
import type { ConnectorResult, HazardEvent, Severity } from '../schema.js';

export const USGS_ATTRIBUTION = 'U.S. Geological Survey (USGS) Earthquake Hazards Program';
const FEED_BASE = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary';

/** USGS summary feeds: https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php */
export type UsgsPeriod = 'hour' | 'day' | 'week' | 'month';
export type UsgsMinMagnitude = 'significant' | '4.5' | '2.5' | '1.0' | 'all';

export interface UsgsOptions extends RequestOptions {
  /** Time window of the feed. Defaults to `day`. */
  period?: UsgsPeriod;
  /** Lowest magnitude included by the feed. Defaults to `2.5`. */
  minMagnitude?: UsgsMinMagnitude;
}

export function usgsFeedUrl(
  period: UsgsPeriod = 'day',
  minMagnitude: UsgsMinMagnitude = '2.5',
): string {
  return `${FEED_BASE}/${minMagnitude}_${period}.geojson`;
}

const UsgsFeature = z.object({
  id: z.string(),
  properties: z.object({
    mag: z.number().nullable(),
    place: z.string().nullable(),
    time: z.number(),
    updated: z.number(),
    url: z.string(),
    title: z.string(),
    type: z.string(),
    alert: z.enum(['green', 'yellow', 'orange', 'red']).nullable().optional(),
    tsunami: z.number().optional(),
  }),
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number(), z.number()]),
  }),
});
type UsgsFeature = z.infer<typeof UsgsFeature>;

const UsgsCollection = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(z.unknown()),
});

/**
 * Common severity level for an earthquake.
 * The USGS PAGER alert (estimated impact) wins when present; otherwise the
 * magnitude is used. Thresholds are provisional and documented in the README.
 */
export function earthquakeSeverity(magnitude: number | null, alert?: string | null): Severity {
  if (alert) {
    const level = alert === 'green' ? 'low' : alert === 'yellow' ? 'moderate' : 'high';
    return {
      level,
      basis: 'usgs-pager',
      ...(magnitude !== null && { value: magnitude, unit: 'Mw' }),
    };
  }
  const m = magnitude ?? 0;
  const level = m >= 6.5 ? 'high' : m >= 5.5 ? 'moderate' : 'low';
  return { level, basis: 'magnitude', value: m, unit: 'Mw' };
}

function toEvent(feature: UsgsFeature): HazardEvent {
  const { properties: p, geometry } = feature;
  const [lon, lat, depthKm] = geometry.coordinates;
  const time = new Date(p.time).toISOString();
  const metrics: Record<string, number> = { depthKm };
  if (p.mag !== null) metrics.magnitude = p.mag;
  if (p.tsunami !== undefined) metrics.tsunami = p.tsunami;
  return {
    id: `usgs:${feature.id}`,
    hazard: 'earthquake',
    title: p.title,
    status: 'ended',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    severity: earthquakeSeverity(p.mag, p.alert),
    startedAt: time,
    endedAt: time,
    updatedAt: new Date(p.updated).toISOString(),
    metrics,
    sources: [
      {
        source: 'usgs',
        sourceEventId: feature.id,
        url: p.url,
        attribution: USGS_ATTRIBUTION,
        updatedAt: new Date(p.updated).toISOString(),
      },
    ],
  };
}

/**
 * Converts a USGS GeoJSON summary feed into Terrapulse events.
 * Features that are not earthquakes (quarry blasts, explosions…) or fail
 * validation are skipped and counted. Throws if the payload is not a feed.
 */
export function parseUsgsFeed(payload: unknown): { events: HazardEvent[]; skipped: number } {
  const collection = UsgsCollection.parse(payload);
  const events: HazardEvent[] = [];
  let skipped = 0;
  for (const raw of collection.features) {
    const parsed = UsgsFeature.safeParse(raw);
    if (!parsed.success || parsed.data.properties.type !== 'earthquake') {
      skipped++;
      continue;
    }
    events.push(toEvent(parsed.data));
  }
  return { events, skipped };
}

/** Fetches recent earthquakes from the USGS. Never throws. */
export async function fetchUsgs(options: UsgsOptions = {}): Promise<ConnectorResult> {
  const started = Date.now();
  const fetchedAt = new Date(started).toISOString();
  try {
    const payload = await getJson(usgsFeedUrl(options.period, options.minMagnitude), options);
    const { events, skipped } = parseUsgsFeed(payload);
    return {
      source: 'usgs',
      ok: true,
      events,
      skipped,
      fetchedAt,
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      source: 'usgs',
      ok: false,
      events: [],
      skipped: 0,
      fetchedAt,
      durationMs: Date.now() - started,
      error: error instanceof z.ZodError ? 'Unexpected USGS payload format' : errorMessage(error),
    };
  }
}
