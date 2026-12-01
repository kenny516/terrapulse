import { z } from 'zod';
import { errorMessage, getJson, type RequestOptions } from '../http.js';
import type { ConnectorResult, HazardEvent, HazardType, Severity } from '../schema.js';

export const GDACS_ATTRIBUTION =
  'GDACS — Global Disaster Alert and Coordination System (United Nations and European Commission)';
const API_URL = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH';

/** GDACS event type codes. */
export type GdacsEventType = 'EQ' | 'TC' | 'FL' | 'VO' | 'DR' | 'WF';
export type GdacsAlertLevel = 'Green' | 'Orange' | 'Red';

const HAZARD_BY_TYPE: Record<GdacsEventType, HazardType> = {
  EQ: 'earthquake',
  TC: 'tropical-cyclone',
  FL: 'flood',
  VO: 'volcano',
  DR: 'drought',
  WF: 'wildfire',
};
const ALL_TYPES = Object.keys(HAZARD_BY_TYPE) as GdacsEventType[];

export interface GdacsOptions extends RequestOptions {
  /** Event types to request. Defaults to all six. */
  eventTypes?: GdacsEventType[];
  /** Only keep these alert levels. Defaults to all. */
  alertLevels?: GdacsAlertLevel[];
  /** Start of the period, `YYYY-MM-DD`. Without dates, GDACS returns its recent events. */
  fromDate?: string;
  /** End of the period, `YYYY-MM-DD`. */
  toDate?: string;
}

export function gdacsUrl(options: GdacsOptions = {}): string {
  const params = new URLSearchParams({ eventlist: (options.eventTypes ?? ALL_TYPES).join(';') });
  if (options.alertLevels?.length) params.set('alertlevel', options.alertLevels.join(';'));
  if (options.fromDate) params.set('fromDate', options.fromDate);
  if (options.toDate) params.set('toDate', options.toDate);
  return `${API_URL}?${params.toString().replaceAll('%3B', ';')}`;
}

const GdacsFeature = z.object({
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number()]).rest(z.number()),
  }),
  properties: z.object({
    eventtype: z.string(),
    eventid: z.union([z.number(), z.string()]),
    episodeid: z.union([z.number(), z.string()]).optional(),
    name: z.string(),
    alertlevel: z.string(),
    alertscore: z.number().optional(),
    iscurrent: z.union([z.string(), z.boolean()]).optional(),
    fromdate: z.string(),
    todate: z.string().optional(),
    datemodified: z.string().optional(),
    iso3: z.string().optional(),
    affectedcountries: z.array(z.object({ iso3: z.string().optional() })).nullish(),
    severitydata: z
      .object({
        severity: z.number(),
        severitytext: z.string().optional(),
        severityunit: z.string().optional(),
      })
      .nullish(),
    url: z.object({ report: z.string().optional() }).nullish(),
  }),
});
type GdacsFeature = z.infer<typeof GdacsFeature>;

const GdacsCollection = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(z.unknown()),
});

/** GDACS dates have no time zone; they are UTC. */
export function gdacsDate(value: string): string {
  const hasZone = /(Z|[+-]\d\d:?\d\d)$/.test(value);
  return new Date(hasZone ? value : `${value}Z`).toISOString();
}

/** GDACS alert level → common severity: Green → low, Orange → moderate, Red → high. */
export function gdacsSeverity(
  alertLevel: string,
  data?: GdacsFeature['properties']['severitydata'],
): Severity {
  const level = alertLevel === 'Red' ? 'high' : alertLevel === 'Orange' ? 'moderate' : 'low';
  return {
    level,
    basis: 'gdacs-alert',
    ...(data && { value: data.severity }),
    ...(data?.severityunit && { unit: data.severityunit }),
  };
}

function isGdacsType(value: string): value is GdacsEventType {
  return value in HAZARD_BY_TYPE;
}

function toEvent(feature: GdacsFeature): HazardEvent | null {
  const p = feature.properties;
  if (!isGdacsType(p.eventtype)) return null;
  const hazard = HAZARD_BY_TYPE[p.eventtype];
  const [lon, lat] = feature.geometry.coordinates;
  const sourceEventId = `${p.eventtype}-${p.eventid}`;
  const current = p.iscurrent === true || p.iscurrent === 'true';
  const updatedAt = gdacsDate(p.datemodified ?? p.todate ?? p.fromdate);

  const countries = new Set<string>();
  for (const c of p.affectedcountries ?? []) if (c.iso3?.length === 3) countries.add(c.iso3);
  if (countries.size === 0 && p.iso3?.length === 3) countries.add(p.iso3);

  const metrics: Record<string, number> = {};
  if (p.alertscore !== undefined) metrics.alertScore = p.alertscore;
  if (p.episodeid !== undefined && Number.isFinite(Number(p.episodeid))) {
    metrics.episode = Number(p.episodeid);
  }
  if (p.severitydata) {
    const key =
      hazard === 'earthquake'
        ? 'magnitude'
        : p.severitydata.severityunit === 'km/h'
          ? 'windKmh'
          : 'gdacsSeverity';
    metrics[key] = p.severitydata.severity;
  }

  return {
    id: `gdacs:${sourceEventId}`,
    hazard,
    title: p.name,
    status: current ? 'ongoing' : 'ended',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    severity: gdacsSeverity(p.alertlevel, p.severitydata),
    startedAt: gdacsDate(p.fromdate),
    ...(!current && p.todate && { endedAt: gdacsDate(p.todate) }),
    updatedAt,
    ...(countries.size > 0 && { countries: [...countries] }),
    metrics,
    sources: [
      {
        source: 'gdacs',
        sourceEventId,
        ...(p.url?.report && { url: p.url.report }),
        attribution: GDACS_ATTRIBUTION,
        updatedAt,
      },
    ],
  };
}

/**
 * Converts a GDACS event list into Terrapulse events. Unknown event types and
 * invalid records are skipped and counted. Throws if the payload is not a list.
 */
export function parseGdacsEvents(payload: unknown): { events: HazardEvent[]; skipped: number } {
  const collection = GdacsCollection.parse(payload);
  const events: HazardEvent[] = [];
  let skipped = 0;
  for (const raw of collection.features) {
    const parsed = GdacsFeature.safeParse(raw);
    const event = parsed.success ? toEvent(parsed.data) : null;
    if (event) events.push(event);
    else skipped++;
  }
  return { events, skipped };
}

/** Fetches current and recent alerts from GDACS. Never throws. */
export async function fetchGdacs(options: GdacsOptions = {}): Promise<ConnectorResult> {
  const started = Date.now();
  const fetchedAt = new Date(started).toISOString();
  try {
    const payload = await getJson(gdacsUrl(options), options);
    const { events, skipped } = parseGdacsEvents(payload);
    return {
      source: 'gdacs',
      ok: true,
      events,
      skipped,
      fetchedAt,
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      source: 'gdacs',
      ok: false,
      events: [],
      skipped: 0,
      fetchedAt,
      durationMs: Date.now() - started,
      error: error instanceof z.ZodError ? 'Unexpected GDACS payload format' : errorMessage(error),
    };
  }
}
