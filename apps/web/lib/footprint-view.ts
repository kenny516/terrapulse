import { geoContains, geoDistance } from 'd3-geo';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import type { Area, Footprint, HazardType, TrackPosition } from 'terrapulse';
import { SEVERITY } from './hazards';

/** Colors of wind zones and shaking, from the Terrapulse severity palette. */
export function windColor(kmh: number) {
  if (kmh >= 119) return SEVERITY.high.color;
  if (kmh >= 85) return SEVERITY.moderate.color;
  return SEVERITY.low.color;
}

export function intensityColor(mmi: number) {
  if (mmi >= 8) return '#B3261E';
  if (mmi >= 7) return SEVERITY.high.color;
  if (mmi >= 6) return SEVERITY.moderate.color;
  if (mmi >= 5) return '#F2D45C';
  return SEVERITY.low.color;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const roman = (mmi: number) => ROMAN[Math.round(mmi)] ?? String(Math.round(mmi));

/** Plain-language effect of a shaking intensity (Modified Mercalli scale). */
export function intensityEffect(mmi: number) {
  if (mmi >= 9) return 'Destructions importantes';
  if (mmi >= 8) return 'Dégâts importants';
  if (mmi >= 7) return 'Dégâts modérés';
  if (mmi >= 6) return 'Secousse forte, dégâts légers';
  if (mmi >= 5) return 'Secousse ressentie par tous';
  if (mmi >= 4) return 'Secousse ressentie à l’intérieur';
  return 'Secousse faible';
}

const feature = <G extends Feature['geometry']>(
  geometry: G,
  properties: Record<string, unknown> = {},
): Feature<G> => ({ type: 'Feature', geometry, properties });

const collection = (features: Feature[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features,
});

export const EMPTY = collection([]);

const shortDay = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayTime = new Intl.DateTimeFormat('fr', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
export const formatDay = (iso: string) => shortDay.format(new Date(iso));
export const formatDayTime = (iso: string) => `${dayTime.format(new Date(iso))} UTC`;

/** "+12 h" from the analysis time. */
export function hoursAfter(iso: string, reference: string) {
  const hours = Math.round((Date.parse(iso) - Date.parse(reference)) / 3_600_000);
  return `+${hours} h`;
}

/** GeoJSON sources for the map, one per kind of layer. */
export function footprintSources(footprint: Footprint | null) {
  const area = (a: Area, properties: Record<string, unknown>) => feature(a, properties);
  return {
    cone: collection(footprint?.cone ? [area(footprint.cone, {})] : []),
    wind: collection(
      (footprint?.windZones ?? []).map((z) =>
        area(z.area, { kmh: z.kmh, color: windColor(z.kmh) }),
      ),
    ),
    intensity: collection(
      (footprint?.intensity ?? []).map((i) =>
        area(i.area, { mmi: i.mmi, color: intensityColor(i.mmi) }),
      ),
    ),
    areas: collection((footprint?.areas ?? []).map((a) => area(a.area, { label: a.label }))),
    forecast: collection(
      (footprint?.track?.forecast ?? []).map((line) =>
        feature<LineString>({ type: 'LineString', coordinates: line }),
      ),
    ),
    positions: collection(positionFeatures(footprint)),
  };
}

/**
 * Track positions with a short label: the day for observed positions
 * (one per day, to keep the map readable), "+12 h" for forecasts.
 */
function positionFeatures(footprint: Footprint | null): Feature<Point>[] {
  const positions = footprint?.track?.positions ?? [];
  const reference = footprint?.analysisTime;
  let lastDay = '';
  return positions.map((p) => {
    let label = '';
    if (p.forecast && reference) {
      label = hoursAfter(p.time, reference);
    } else {
      const day = p.time.slice(0, 10);
      if (day !== lastDay) label = formatDay(p.time);
      lastDay = day;
    }
    return feature<Point>(
      { type: 'Point', coordinates: [p.lon, p.lat] },
      { forecast: p.forecast, label },
    );
  });
}

/**
 * The observed path as one line, oldest point first. Built from the dated positions:
 * GDACS lists the track segments newest first, so chaining them would zigzag.
 */
export function observedLine(footprint: Footprint | null): [number, number][] {
  const observed = (footprint?.track?.positions ?? []).filter((p) => !p.forecast);
  if (observed.length >= 2) return observed.map((p) => [p.lon, p.lat]);
  // No dated positions: chain the segments, oldest first (reverse of the GDACS order).
  const line: [number, number][] = [];
  for (const segment of [...(footprint?.track?.observed ?? [])].reverse()) {
    for (const point of segment) {
      const last = line[line.length - 1];
      if (!last || last[0] !== point[0] || last[1] !== point[1]) line.push(point);
    }
  }
  return line;
}

/** Part of a line, from its start to `progress` (0 to 1) of its length. */
export function partOfLine(line: [number, number][], progress: number): [number, number][] {
  const first = line[0];
  if (!first || line.length < 2 || progress >= 1) return line;
  const segments: { a: [number, number]; b: [number, number]; length: number }[] = [];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    if (a && b) segments.push({ a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) });
  }
  const total = segments.reduce((sum, s) => sum + s.length, 0);
  let remaining = total * Math.max(0, progress);
  const out: [number, number][] = [first];
  for (const { a, b, length } of segments) {
    if (remaining >= length) {
      out.push(b);
      remaining -= length;
    } else {
      const t = length ? remaining / length : 0;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      break;
    }
  }
  return out.length >= 2 ? out : [first, first];
}

export interface Timeline {
  start: number;
  end: number;
  /** Latest analysis: before it is observed, after it is forecast. */
  now: number;
  positions: TrackPosition[];
}

export function timelineOf(footprint: Footprint | null): Timeline | null {
  const positions = footprint?.track?.positions ?? [];
  const first = positions[0];
  const last = positions[positions.length - 1];
  if (!first || !last || positions.length < 2) return null;
  const start = Date.parse(first.time);
  const end = Date.parse(last.time);
  if (!(end > start)) return null;
  const analysis = footprint?.analysisTime ? Date.parse(footprint.analysisTime) : end;
  return { start, end, now: Math.min(end, Math.max(start, analysis)), positions };
}

/** Position along the track at a time, linearly between two dated positions. */
export function positionAt(timeline: Timeline, time: number): [number, number] {
  const { positions } = timeline;
  for (let i = 1; i < positions.length; i++) {
    const a = positions[i - 1];
    const b = positions[i];
    if (!a || !b) continue;
    const ta = Date.parse(a.time);
    const tb = Date.parse(b.time);
    if (time <= tb) {
      const t = tb > ta ? Math.min(1, Math.max(0, (time - ta) / (tb - ta))) : 0;
      return [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t];
    }
  }
  const last = positions[positions.length - 1];
  return last ? [last.lon, last.lat] : [0, 0];
}

export interface ExposedPlace {
  name: string;
  lon: number;
  lat: number;
  /** Text of the zone, e.g. "≥ 120 km/h" or "Intensité VI". */
  zone: string;
  color: string;
  /** Strength of the zone, to sort places. */
  level: number;
  /** For cyclones: when the track passes closest, if that is a forecast. */
  when?: string;
}

interface Place {
  name: string;
  lon: number;
  lat: number;
  rank: number;
}

/**
 * Places inside the footprint, strongest zone first.
 * Cyclones: wind zones; earthquakes: shaking ≥ IV; others: affected areas.
 */
export function exposedPlaces(
  footprint: Footprint | null,
  hazard: HazardType,
  places: Place[],
  now: number,
): ExposedPlace[] {
  if (!footprint) return [];
  type Zone = { area: Area; zone: string; color: string; level: number };
  const zones: Zone[] = [];
  for (const z of footprint.windZones ?? []) {
    zones.push({ area: z.area, zone: `≥ ${z.kmh} km/h`, color: windColor(z.kmh), level: z.kmh });
  }
  for (const i of footprint.intensity ?? []) {
    if (i.mmi < 4) continue;
    zones.push({
      area: i.area,
      zone: `Intensité ${roman(i.mmi)}`,
      color: intensityColor(i.mmi),
      level: i.mmi,
    });
  }
  for (const a of footprint.areas ?? []) {
    zones.push({ area: a.area, zone: 'Zone touchée', color: SEVERITY.moderate.color, level: 1 });
  }
  if (zones.length === 0) return [];
  zones.sort((a, b) => b.level - a.level);

  const seen = new Set<string>();
  const out: (ExposedPlace & { rank: number })[] = [];
  for (const place of places) {
    if (seen.has(place.name)) continue;
    const zone = zones.find((z) => geoContains(z.area, [place.lon, place.lat]));
    if (!zone) continue;
    seen.add(place.name);
    const when = hazard === 'tropical-cyclone' ? passage(footprint, place, now) : undefined;
    out.push({
      name: place.name,
      lon: place.lon,
      lat: place.lat,
      zone: zone.zone,
      color: zone.color,
      level: zone.level,
      rank: place.rank,
      ...(when && { when }),
    });
  }
  return out
    .sort((a, b) => b.level - a.level || a.rank - b.rank)
    .slice(0, 8)
    .map(({ rank: _, ...place }) => place);
}

/** "dans ~20 h" when the closest forecast position is still to come. */
function passage(footprint: Footprint, place: Place, now: number) {
  const positions = footprint.track?.positions ?? [];
  let best: TrackPosition | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const p of positions) {
    const d = geoDistance([p.lon, p.lat], [place.lon, place.lat]);
    if (d < bestDistance) {
      bestDistance = d;
      best = p;
    }
  }
  if (!best?.forecast) return undefined;
  const hours = Math.round((Date.parse(best.time) - now) / 3_600_000);
  return hours > 0 ? `dans ~${hours} h` : undefined;
}

/** Bounds of everything drawn, to frame the map: [[west, south], [east, north]]. */
export function footprintBounds(
  footprint: Footprint | null,
  fallback: [number, number],
): [[number, number], [number, number]] | null {
  const points: [number, number][] = [];
  const addArea = (a: Area) => {
    const polygons = a.type === 'Polygon' ? [a.coordinates] : a.coordinates;
    for (const polygon of polygons) for (const p of polygon[0] ?? []) points.push(p);
  };
  if (!footprint) return null;
  // The widest wind zone or shaking zone is enough; the cone and track complete it.
  const widestWind = footprint.windZones?.[0];
  if (widestWind) addArea(widestWind.area);
  const shaking = footprint.intensity?.find((i) => i.mmi >= 4) ?? footprint.intensity?.[0];
  if (shaking) addArea(shaking.area);
  if (footprint.cone) addArea(footprint.cone);
  for (const a of footprint.areas ?? []) addArea(a.area);
  for (const p of footprint.track?.positions ?? []) points.push([p.lon, p.lat]);
  if (points.length === 0) return null;
  points.push(fallback);
  let [west, south] = fallback;
  let [east, north] = fallback;
  for (const [lon, lat] of points) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  // Tracks crossing the antimeridian: keep the map on the event's side.
  if (east - west > 180) return null;
  return [
    [west, south],
    [east, north],
  ];
}
