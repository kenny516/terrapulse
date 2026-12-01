import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { fetchEvents, gdacsUrl, usgsFeedUrl } from '../src/index.js';
import gdacs from './fixtures/gdacs-events.json' with { type: 'json' };
import usgs from './fixtures/usgs-feed.json' with { type: 'json' };

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const GDACS_API = gdacsUrl().split('?')[0] ?? '';

describe('fetchEvents', () => {
  it('merges every source, most recently updated first', async () => {
    server.use(
      http.get(usgsFeedUrl(), () => HttpResponse.json(usgs)),
      http.get(GDACS_API, () => HttpResponse.json(gdacs)),
    );
    const result = await fetchEvents();
    expect(result.partial).toBe(false);
    expect(result.events).toHaveLength(7);
    const dates = result.events.map((e) => e.updatedAt);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(result.sources).toEqual([
      expect.objectContaining({ source: 'usgs', ok: true, count: 3, skipped: 2 }),
      expect.objectContaining({ source: 'gdacs', ok: true, count: 4, skipped: 2 }),
    ]);
  });

  it('keeps working when one source fails', async () => {
    server.use(
      http.get(usgsFeedUrl(), () => HttpResponse.json(usgs)),
      http.get(GDACS_API, () => new HttpResponse(null, { status: 502 })),
    );
    const result = await fetchEvents();
    expect(result.partial).toBe(true);
    expect(result.events).toHaveLength(3);
    expect(result.sources[1]).toMatchObject({ source: 'gdacs', ok: false, count: 0 });
  });

  it('queries only the requested sources with their own options', async () => {
    let requested = '';
    server.use(
      http.get(usgsFeedUrl('week', 'significant'), ({ request }) => {
        requested = request.url;
        return HttpResponse.json(usgs);
      }),
    );
    const result = await fetchEvents({
      sources: ['usgs'],
      usgs: { period: 'week', minMagnitude: 'significant' },
    });
    expect(requested).toContain('significant_week.geojson');
    expect(result.sources.map((s) => s.source)).toEqual(['usgs']);
  });
});
