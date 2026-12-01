import { delay, HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  earthquakeSeverity,
  fetchUsgs,
  HazardEvent,
  parseUsgsFeed,
  USGS_ATTRIBUTION,
  usgsFeedUrl,
} from '../src/index.js';
import feed from './fixtures/usgs-feed.json' with { type: 'json' };

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('earthquakeSeverity', () => {
  it('uses the PAGER alert when present', () => {
    expect(earthquakeSeverity(4.9, 'green').level).toBe('low');
    expect(earthquakeSeverity(4.9, 'yellow').level).toBe('moderate');
    expect(earthquakeSeverity(4.9, 'orange').level).toBe('high');
    expect(earthquakeSeverity(4.9, 'red')).toMatchObject({ level: 'high', basis: 'usgs-pager' });
  });

  it('falls back to magnitude thresholds', () => {
    expect(earthquakeSeverity(5.4)).toMatchObject({ level: 'low', basis: 'magnitude' });
    expect(earthquakeSeverity(5.5).level).toBe('moderate');
    expect(earthquakeSeverity(6.5).level).toBe('high');
    expect(earthquakeSeverity(null).level).toBe('low');
  });
});

describe('parseUsgsFeed', () => {
  const { events, skipped } = parseUsgsFeed(feed);

  it('keeps earthquakes and skips other records', () => {
    expect(events.map((e) => e.id)).toEqual(['usgs:test0001', 'usgs:test0002', 'usgs:test0003']);
    expect(skipped).toBe(2); // one quarry blast, one record without geometry
  });

  it('produces events that match the unified schema', () => {
    for (const event of events) expect(() => HazardEvent.parse(event)).not.toThrow();
  });

  it('maps coordinates, depth, magnitude and dates', () => {
    const [first] = events;
    expect(first).toMatchObject({
      hazard: 'earthquake',
      status: 'ended',
      title: 'M 6.8 - 112 km SW of Bengkulu, Indonesia',
      geometry: { type: 'Point', coordinates: [101.6, -4.6] },
      metrics: { magnitude: 6.8, depthKm: 35.2, tsunami: 1 },
      severity: { level: 'high', basis: 'usgs-pager', value: 6.8 },
      startedAt: new Date(1764590000000).toISOString(),
      updatedAt: new Date(1764593600000).toISOString(),
    });
    expect(first?.sources).toEqual([
      expect.objectContaining({
        source: 'usgs',
        sourceEventId: 'test0001',
        attribution: USGS_ATTRIBUTION,
      }),
    ]);
  });

  it('derives severity from magnitude when there is no alert', () => {
    expect(events[1]?.severity.level).toBe('moderate');
    expect(events[2]?.severity.level).toBe('low');
  });

  it('throws on a payload that is not a feed', () => {
    expect(() => parseUsgsFeed({ hello: 'world' })).toThrow();
  });
});

describe('fetchUsgs', () => {
  it('requests the chosen feed and returns events', async () => {
    let requested = '';
    server.use(
      http.get(usgsFeedUrl('week', '4.5'), ({ request }) => {
        requested = request.url;
        return HttpResponse.json(feed);
      }),
    );
    const result = await fetchUsgs({ period: 'week', minMagnitude: '4.5' });
    expect(requested).toBe(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
    );
    expect(result).toMatchObject({ source: 'usgs', ok: true, skipped: 2 });
    expect(result.events).toHaveLength(3);
  });

  it('reports an HTTP error without throwing', async () => {
    server.use(http.get(usgsFeedUrl(), () => new HttpResponse(null, { status: 503 })));
    const result = await fetchUsgs();
    expect(result.ok).toBe(false);
    expect(result.events).toEqual([]);
    expect(result.error).toContain('503');
  });

  it('reports an unexpected payload format', async () => {
    server.use(http.get(usgsFeedUrl(), () => HttpResponse.json({ unexpected: true })));
    const result = await fetchUsgs();
    expect(result).toMatchObject({ ok: false, error: 'Unexpected USGS payload format' });
  });

  it('gives up after the timeout', async () => {
    server.use(
      http.get(usgsFeedUrl(), async () => {
        await delay(500);
        return HttpResponse.json(feed);
      }),
    );
    const result = await fetchUsgs({ timeoutMs: 50 });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Timed out after 50 ms/);
  });

  it('accepts a custom fetch implementation', async () => {
    const customFetch: typeof fetch = async () => Response.json(feed);
    const result = await fetchUsgs({ fetch: customFetch });
    expect(result.ok).toBe(true);
    expect(result.events).toHaveLength(3);
  });
});
