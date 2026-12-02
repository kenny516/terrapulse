import { z } from 'zod';
import { getJson, type RequestOptions } from '../http.js';
import { GDACS_ATTRIBUTION, type GdacsEventType, gdacsDate } from './gdacs.js';

const GEOMETRY_URL = 'https://www.gdacs.org/gdacsapi/api/polygons/getgeometry';

export type LonLat = [number, number];

/** Polygon or MultiPolygon, as in GeoJSON. */
export type Area =
  | { type: 'Polygon'; coordinates: LonLat[][] }
  | { type: 'MultiPolygon'; coordinates: LonLat[][][] };

export interface TrackPosition {
  lon: number;
  lat: number;
  /** ISO 8601, UTC. */
  time: string;
  /** True for positions after the latest analysis. */
  forecast: boolean;
}

/**
 * What GDACS publishes around an event, beyond its position:
 * cyclone track and forecast, wind zones, earthquake intensity, affected areas.
 */
export interface Footprint {
  /** Terrapulse event id, e.g. `gdacs:TC-1001346`. */
  eventId: string;
  episode: number;
  /** Time of the latest analysis (ISO 8601, UTC): later positions are forecasts. */
  analysisTime?: string;
  track?: {
    /** Observed path, one line per segment. */
    observed: LonLat[][];
    /** Forecast path, one line per segment. */
    forecast: LonLat[][];
    /** Dated positions, oldest first. */
    positions: TrackPosition[];
  };
  /** Forecast uncertainty cone. */
  cone?: Area;
  /** Areas reached by winds of at least `kmh`, weakest first. */
  windZones?: { kmh: number; area: Area }[];
  /** Earthquake shaking (Modified Mercalli intensity), weakest first. */
  intensity?: { mmi: number; area: Area }[];
  /** Other affected areas (floods, fires, droughts, volcanoes). */
  areas?: { label: string; area: Area }[];
  attribution: string;
}

export function gdacsGeometryUrl(type: GdacsEventType, eventId: string | number, episode: number) {
  const params = new URLSearchParams({
    eventtype: type,
    eventid: String(eventId),
    episodeid: String(episode),
  });
  return `${GEOMETRY_URL}?${params}`;
}

const RawFeature = z.object({
  geometry: z.object({ type: z.string(), coordinates: z.unknown() }).nullable().optional(),
  properties: z
    .object({
      Class: z.string().optional(),
      polygonlabel: z.string().nullish(),
      polygondate: z.string().nullish(),
      fromdate: z.string().nullish(),
      todate: z.string().nullish(),
      featuretype: z.string().nullish(),
      forecast: z.union([z.boolean(), z.string()]).nullish(),
      intensity: z.union([z.number(), z.string()]).nullish(),
    })
    .passthrough(),
});
type RawFeature = z.infer<typeof RawFeature>;

const RawCollection = z.object({ features: z.array(z.unknown()) });

/** Rounds to ~100 m: plenty for a map, and much smaller payloads. */
const round = (n: number) => Math.round(n * 1000) / 1000;

function toLonLat(value: unknown): LonLat | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const [lon, lat] = value;
  return typeof lon === 'number' && typeof lat === 'number' ? [round(lon), round(lat)] : null;
}

function toLine(value: unknown): LonLat[] {
  if (!Array.isArray(value)) return [];
  const line: LonLat[] = [];
  for (const point of value) {
    const p = toLonLat(point);
    const last = line[line.length - 1];
    if (p && !(last && last[0] === p[0] && last[1] === p[1])) line.push(p);
  }
  return line;
}

function toRings(value: unknown): LonLat[][] {
  if (!Array.isArray(value)) return [];
  return value.map(toLine).filter((ring) => ring.length >= 4);
}

function toArea(geometry: RawFeature['geometry']): Area | null {
  if (!geometry) return null;
  if (geometry.type === 'Polygon') {
    const rings = toRings(geometry.coordinates);
    return rings.length ? { type: 'Polygon', coordinates: rings } : null;
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    const polygons = geometry.coordinates.map(toRings).filter((p) => p.length > 0);
    return polygons.length ? { type: 'MultiPolygon', coordinates: polygons } : null;
  }
  return null;
}

/** Center of a small polygon (GDACS draws track positions as tiny circles). */
function centerOf(area: Area): LonLat {
  const ring = area.type === 'Polygon' ? area.coordinates[0] : area.coordinates[0]?.[0];
  const points = (ring ?? []).slice(0, -1);
  if (points.length === 0) return [0, 0];
  const lon = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const lat = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  return [round(lon), round(lat)];
}

/**
 * "01/11 06:00 UTC" → ISO date. The year comes from the episode date;
 * a December–January crossing is handled.
 */
export function gdacsLabelTime(label: string, reference: string): string | null {
  const match = /(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(label);
  if (!match) return null;
  const [, day, month, hour, minute] = match.map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const ref = new Date(reference);
  let year = ref.getUTCFullYear();
  const refMonth = ref.getUTCMonth() + 1;
  if (month - refMonth > 6) year -= 1;
  if (refMonth - month > 6) year += 1;
  const time = Date.UTC(year, month - 1, day, hour, minute);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

const isTrue = (value: unknown) => value === true || value === 'true';
const indexOf = (cls: string) => Number(/(\d+)$/.exec(cls)?.[1] ?? 0);

/**
 * Converts a GDACS `getgeometry` response into a footprint.
 * Unknown or invalid features are ignored. Throws if the payload is not a feature list.
 */
export function parseGdacsGeometry(payload: unknown, eventId: string, episode: number): Footprint {
  const collection = RawCollection.parse(payload);
  const features = collection.features
    .map((raw) => RawFeature.safeParse(raw))
    .flatMap((parsed) => (parsed.success ? [parsed.data] : []));

  // Latest analysis: the episode's end date, carried by every feature.
  const reference = features.find((f) => f.properties.todate)?.properties.todate;
  const analysisTime = reference ? gdacsDate(reference) : undefined;

  const lines: { index: number; forecast: boolean; line: LonLat[] }[] = [];
  const positions: (TrackPosition & { index: number })[] = [];
  const winds: { kmh: number; area: Area }[] = [];
  const intensity: { mmi: number; area: Area }[] = [];
  const areas: { label: string; area: Area }[] = [];
  let cone: Area | undefined;

  for (const feature of features) {
    const p = feature.properties;
    const cls = p.Class ?? '';
    if (cls.startsWith('Line_') && feature.geometry?.type === 'LineString') {
      const line = toLine(feature.geometry.coordinates);
      if (line.length >= 2) lines.push({ index: indexOf(cls), forecast: isTrue(p.forecast), line });
      continue;
    }
    const area = toArea(feature.geometry);
    if (!area) continue;
    if (cls.startsWith('Point_Polygon_Point')) {
      const time =
        analysisTime && p.polygonlabel ? gdacsLabelTime(p.polygonlabel, analysisTime) : null;
      if (!time) continue;
      const [lon, lat] = centerOf(area);
      positions.push({ index: indexOf(cls), lon, lat, time, forecast: false });
    } else if (cls === 'Poly_Cones') {
      cone = area;
    } else if (/^Poly_(Green|Orange|Red)$/.test(cls)) {
      // Wind radii at given times are drawn as rings; only the cumulative zones are kept.
      if (p.featuretype === 'WindRadii') continue;
      const kmh = Number(/(\d+)\s*km\/h/i.exec(p.polygonlabel ?? '')?.[1]);
      if (kmh > 0) winds.push({ kmh, area });
    } else if (cls.startsWith('Poly_SMPInt')) {
      const mmi = Number(p.intensity ?? indexOf(cls));
      if (mmi > 0) intensity.push({ mmi, area });
    } else if (cls.startsWith('Poly_') && cls !== 'Poly_Circle') {
      areas.push({ label: p.polygonlabel ?? cls.slice(5), area });
    }
  }

  lines.sort((a, b) => a.index - b.index);
  positions.sort((a, b) => a.time.localeCompare(b.time) || a.index - b.index);
  const analysis = analysisTime ? Date.parse(analysisTime) : Number.POSITIVE_INFINITY;

  const footprint: Footprint = {
    eventId,
    episode,
    ...(analysisTime && { analysisTime }),
    attribution: GDACS_ATTRIBUTION,
  };
  if (lines.length || positions.length) {
    footprint.track = {
      observed: lines.filter((l) => !l.forecast).map((l) => l.line),
      forecast: lines.filter((l) => l.forecast).map((l) => l.line),
      positions: positions.map(({ index: _, ...position }) => ({
        ...position,
        forecast: Date.parse(position.time) > analysis,
      })),
    };
  }
  if (cone) footprint.cone = cone;
  if (winds.length) footprint.windZones = winds.sort((a, b) => a.kmh - b.kmh);
  if (intensity.length) footprint.intensity = intensity.sort((a, b) => a.mmi - b.mmi);
  if (areas.length) footprint.areas = areas;
  return footprint;
}

/** `gdacs:TC-1001346` → `{ type: 'TC', id: '1001346' }`, or null for another source. */
export function parseGdacsEventId(eventId: string): { type: GdacsEventType; id: string } | null {
  const match = /^gdacs:(EQ|TC|FL|VO|DR|WF)-(\d+)$/.exec(eventId);
  return match ? { type: match[1] as GdacsEventType, id: match[2] as string } : null;
}

/**
 * Fetches the footprint of a GDACS event episode.
 * Throws on network or format errors, so the caller can decide what to show.
 */
export async function fetchGdacsFootprint(
  eventId: string,
  episode: number,
  options: RequestOptions = {},
): Promise<Footprint> {
  const parsed = parseGdacsEventId(eventId);
  if (!parsed) throw new Error(`Not a GDACS event: ${eventId}`);
  const payload = await getJson(gdacsGeometryUrl(parsed.type, parsed.id, episode), options);
  return parseGdacsGeometry(payload, eventId, episode);
}
