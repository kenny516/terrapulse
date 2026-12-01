import { z } from 'zod';

/** Kinds of natural hazards covered by Terrapulse. */
export const HazardType = z.enum([
  'earthquake',
  'tropical-cyclone',
  'volcano',
  'flood',
  'wildfire',
  'drought',
  'other',
]);
export type HazardType = z.infer<typeof HazardType>;

/** Common severity scale shared by every hazard type. */
export const SeverityLevel = z.enum(['low', 'moderate', 'high']);
export type SeverityLevel = z.infer<typeof SeverityLevel>;

export const Severity = z.object({
  level: SeverityLevel,
  /** Short identifier of the rule that produced `level`, e.g. `usgs-pager` or `magnitude`. */
  basis: z.string(),
  /** Raw value the level was derived from, when there is one (e.g. a magnitude). */
  value: z.number().optional(),
  unit: z.string().optional(),
});
export type Severity = z.infer<typeof Severity>;

export const SourceId = z.enum(['usgs', 'gdacs', 'eonet']);
export type SourceId = z.infer<typeof SourceId>;

/** Where an event comes from. An event keeps one reference per source that reported it. */
export const SourceRef = z.object({
  source: SourceId,
  /** The event identifier used by the source itself. */
  sourceEventId: z.string(),
  url: z.url().optional(),
  /** Attribution text that must be shown wherever the data is displayed. */
  attribution: z.string(),
  updatedAt: z.iso.datetime(),
});
export type SourceRef = z.infer<typeof SourceRef>;

/** [longitude, latitude] in WGS 84, as in GeoJSON. */
const Position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

export const Geometry = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Point'), coordinates: Position }),
  z.object({ type: z.literal('LineString'), coordinates: z.array(Position).min(2) }),
  z.object({ type: z.literal('Polygon'), coordinates: z.array(z.array(Position).min(4)).min(1) }),
]);
export type Geometry = z.infer<typeof Geometry>;

/** A natural hazard event in the unified Terrapulse format. */
export const HazardEvent = z.object({
  id: z.string(),
  hazard: HazardType,
  title: z.string(),
  status: z.enum(['ongoing', 'ended', 'unknown']),
  geometry: Geometry,
  severity: Severity,
  startedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().optional(),
  /** ISO 3166-1 alpha-3 codes, when known. */
  countries: z.array(z.string().length(3)).optional(),
  /** Hazard-specific numeric measurements, e.g. `magnitude`, `depthKm`, `windKmh`. */
  metrics: z.record(z.string(), z.number()).optional(),
  sources: z.array(SourceRef).min(1),
});
export type HazardEvent = z.infer<typeof HazardEvent>;

/**
 * What every connector returns. Connectors never throw: a failing source
 * yields `ok: false` with an error message, so other sources keep working.
 */
export interface ConnectorResult {
  source: SourceId;
  ok: boolean;
  events: HazardEvent[];
  /** Records the source returned that were not hazard events or failed validation. */
  skipped: number;
  fetchedAt: string;
  durationMs: number;
  error?: string;
}
