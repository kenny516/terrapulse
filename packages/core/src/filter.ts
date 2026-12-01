import type { EventsResult, SourceStatus } from './events.js';
import type { Geometry, HazardEvent, HazardType, SeverityLevel } from './schema.js';

/** [minLon, minLat, maxLon, maxLat] */
export type BBox = [number, number, number, number];

export interface EventFilter {
  hazards?: HazardType[];
  severities?: SeverityLevel[];
  /** Keep events whose position falls in this box. Boxes crossing the antimeridian are supported. */
  bbox?: BBox;
  /** Keep events updated at or after this ISO date. */
  since?: string;
  status?: HazardEvent['status'][];
  limit?: number;
}

function anchor(geometry: Geometry): [number, number] {
  if (geometry.type === 'Point') return geometry.coordinates;
  if (geometry.type === 'LineString') return geometry.coordinates[0] ?? [0, 0];
  return geometry.coordinates[0]?.[0] ?? [0, 0];
}

export function inBBox(
  [lon, lat]: [number, number],
  [minLon, minLat, maxLon, maxLat]: BBox,
): boolean {
  if (lat < minLat || lat > maxLat) return false;
  return minLon <= maxLon ? lon >= minLon && lon <= maxLon : lon >= minLon || lon <= maxLon;
}

export function filterEvents(events: HazardEvent[], filter: EventFilter = {}): HazardEvent[] {
  const { hazards, severities, bbox, since, status, limit } = filter;
  const result = events.filter(
    (e) =>
      (!hazards?.length || hazards.includes(e.hazard)) &&
      (!severities?.length || severities.includes(e.severity.level)) &&
      (!status?.length || status.includes(e.status)) &&
      (!since || e.updatedAt >= since) &&
      (!bbox || inBBox(anchor(e.geometry), bbox)),
  );
  return limit === undefined ? result : result.slice(0, limit);
}

export interface EventFeatureCollection {
  type: 'FeatureCollection';
  generatedAt: string;
  partial: boolean;
  sources: SourceStatus[];
  /** Attribution texts to display with the data. */
  attribution: string[];
  features: Array<{
    type: 'Feature';
    id: string;
    geometry: Geometry;
    properties: Omit<HazardEvent, 'id' | 'geometry'>;
  }>;
}

/** Wraps events as a GeoJSON FeatureCollection, with source health and attribution. */
export function toFeatureCollection(
  result: Pick<EventsResult, 'generatedAt' | 'partial' | 'sources'>,
  events: HazardEvent[],
): EventFeatureCollection {
  const attribution = [...new Set(events.flatMap((e) => e.sources.map((s) => s.attribution)))];
  return {
    type: 'FeatureCollection',
    generatedAt: result.generatedAt,
    partial: result.partial,
    sources: result.sources,
    attribution,
    features: events.map(({ id, geometry, ...properties }) => ({
      type: 'Feature',
      id,
      geometry,
      properties,
    })),
  };
}
