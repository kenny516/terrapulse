import { fetchGdacs, type GdacsOptions } from './connectors/gdacs.js';
import { fetchUsgs, type UsgsOptions } from './connectors/usgs.js';
import type { RequestOptions } from './http.js';
import type { ConnectorResult, HazardEvent } from './schema.js';

export type SupportedSource = 'usgs' | 'gdacs';
export const SUPPORTED_SOURCES: readonly SupportedSource[] = ['usgs', 'gdacs'];

export interface FetchEventsOptions extends RequestOptions {
  /** Sources to query. Defaults to every supported source. */
  sources?: SupportedSource[];
  /** Options for the USGS connector only. */
  usgs?: UsgsOptions;
  /** Options for the GDACS connector only. */
  gdacs?: GdacsOptions;
}

/** Health of one source for a given request. */
export type SourceStatus = Omit<ConnectorResult, 'events'> & { count: number };

export interface EventsResult {
  generatedAt: string;
  /** True when at least one requested source failed. */
  partial: boolean;
  /** Events from every source, most recently updated first. Not deduplicated yet. */
  events: HazardEvent[];
  sources: SourceStatus[];
}

/** Queries several sources in parallel. Never throws: failed sources are reported in `sources`. */
export async function fetchEvents(options: FetchEventsOptions = {}): Promise<EventsResult> {
  const { sources = SUPPORTED_SOURCES, usgs, gdacs, fetch, timeoutMs, signal } = options;
  const shared: RequestOptions = { fetch, timeoutMs, signal };
  const results = await Promise.all(
    sources.map((source) =>
      source === 'usgs' ? fetchUsgs({ ...shared, ...usgs }) : fetchGdacs({ ...shared, ...gdacs }),
    ),
  );
  const events = results
    .flatMap((r) => r.events)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    generatedAt: new Date().toISOString(),
    partial: results.some((r) => !r.ok),
    events,
    sources: results.map(({ events: list, ...status }) => ({ ...status, count: list.length })),
  };
}
