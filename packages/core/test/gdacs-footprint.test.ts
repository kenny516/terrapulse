import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  fetchGdacsFootprint,
  gdacsGeometryUrl,
  gdacsLabelTime,
  parseGdacsEventId,
  parseGdacsGeometry,
} from '../src/index.js';
import geometry from './fixtures/gdacs-geometry.json' with { type: 'json' };

describe('gdacsLabelTime', () => {
  it('reads "dd/mm hh:mm UTC" with the year of the reference date', () => {
    expect(gdacsLabelTime('03/11 06:00 UTC', '2026-11-03T06:00:00.000Z')).toBe(
      '2026-11-03T06:00:00.000Z',
    );
  });

  it('handles a December–January crossing in both directions', () => {
    expect(gdacsLabelTime('31/12 18:00 UTC', '2026-01-01T06:00:00.000Z')).toBe(
      '2025-12-31T18:00:00.000Z',
    );
    expect(gdacsLabelTime('01/01 06:00 UTC', '2025-12-31T18:00:00.000Z')).toBe(
      '2026-01-01T06:00:00.000Z',
    );
  });

  it('returns null for other labels', () => {
    expect(gdacsLabelTime('Uncertainty Cones', '2026-11-03T06:00:00Z')).toBeNull();
  });
});

describe('parseGdacsEventId', () => {
  it('splits GDACS ids and rejects other sources', () => {
    expect(parseGdacsEventId('gdacs:TC-1001346')).toEqual({ type: 'TC', id: '1001346' });
    expect(parseGdacsEventId('usgs:us7000abcd')).toBeNull();
  });
});

describe('parseGdacsGeometry', () => {
  const footprint = parseGdacsGeometry(geometry, 'gdacs:TC-1001346', 10);

  it('keeps the latest analysis time', () => {
    expect(footprint.analysisTime).toBe('2026-01-01T06:00:00.000Z');
  });

  it('splits the observed and forecast track, in order', () => {
    expect(footprint.track?.observed).toEqual([
      [
        [85, 10],
        [84, 11],
      ],
      [
        [84, 11],
        [83, 12.5],
      ],
      [
        [83, 12.5],
        [82, 14],
      ],
    ]);
    expect(footprint.track?.forecast).toEqual([
      [
        [82, 14],
        [81, 15],
      ],
    ]);
  });

  it('dates track positions and flags those after the analysis as forecast', () => {
    const positions = footprint.track?.positions ?? [];
    expect(positions.map((p) => p.time)).toEqual([
      '2025-12-31T00:00:00.000Z',
      '2025-12-31T12:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T06:00:00.000Z',
      '2026-01-01T18:00:00.000Z',
    ]);
    expect(positions.map((p) => p.forecast)).toEqual([false, false, false, false, true]);
    expect(positions[0]).toMatchObject({ lon: 85, lat: 10 });
  });

  it('keeps the cumulative wind zones only, weakest first', () => {
    expect(footprint.windZones?.map((z) => z.kmh)).toEqual([60, 90, 120]);
  });

  it('reads the cone, the earthquake intensity and skips helper circles', () => {
    expect(footprint.cone?.type).toBe('Polygon');
    expect(footprint.intensity?.map((i) => i.mmi)).toEqual([5]);
    expect(footprint.areas).toBeUndefined();
  });

  it('rounds coordinates to three decimals', () => {
    const ring = footprint.cone?.type === 'Polygon' ? footprint.cone.coordinates[0] : [];
    for (const [lon, lat] of ring ?? []) {
      expect(Math.round(lon * 1000) / 1000).toBe(lon);
      expect(Math.round(lat * 1000) / 1000).toBe(lat);
    }
  });

  it('keeps other polygons as affected areas', () => {
    const flood = parseGdacsGeometry(
      {
        features: [
          {
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [1, 1],
                  [2, 1],
                  [2, 2],
                  [1, 1],
                ],
              ],
            },
            properties: { Class: 'Poly_Affected', polygonlabel: 'Flood extent' },
          },
        ],
      },
      'gdacs:FL-1',
      1,
    );
    expect(flood.areas).toEqual([
      { label: 'Flood extent', area: expect.objectContaining({ type: 'Polygon' }) },
    ]);
    expect(flood.track).toBeUndefined();
  });

  it('throws when the payload is not a feature list', () => {
    expect(() => parseGdacsGeometry({ nope: true }, 'gdacs:TC-1', 1)).toThrow();
  });
});

describe('fetchGdacsFootprint', () => {
  const server = setupServer(
    http.get('https://www.gdacs.org/gdacsapi/api/polygons/getgeometry', ({ request }) => {
      const url = new URL(request.url);
      if (url.searchParams.get('eventid') === '404') return new HttpResponse(null, { status: 404 });
      return HttpResponse.json(geometry);
    }),
  );
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('builds the URL from the event id and episode', () => {
    expect(gdacsGeometryUrl('TC', '1001346', 10)).toBe(
      'https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=TC&eventid=1001346&episodeid=10',
    );
  });

  it('fetches and parses a footprint', async () => {
    const footprint = await fetchGdacsFootprint('gdacs:TC-1001346', 10);
    expect(footprint.windZones).toHaveLength(3);
    expect(footprint.eventId).toBe('gdacs:TC-1001346');
  });

  it('throws on HTTP errors and on non-GDACS ids', async () => {
    await expect(fetchGdacsFootprint('gdacs:TC-404', 1)).rejects.toThrow('HTTP 404');
    await expect(fetchGdacsFootprint('usgs:abc', 1)).rejects.toThrow('Not a GDACS event');
  });
});
