import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  fetchGdacs,
  GDACS_ATTRIBUTION,
  gdacsDate,
  gdacsSeverity,
  gdacsUrl,
  HazardEvent,
  parseGdacsEvents,
} from '../src/index.js';
import payload from './fixtures/gdacs-events.json' with { type: 'json' };

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const API = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH';

describe('gdacsUrl', () => {
  it('requests every event type by default', () => {
    expect(gdacsUrl()).toBe(`${API}?eventlist=EQ;TC;FL;VO;DR;WF`);
  });

  it('adds alert levels and dates', () => {
    expect(
      gdacsUrl({
        eventTypes: ['TC'],
        alertLevels: ['Orange', 'Red'],
        fromDate: '2026-11-01',
        toDate: '2026-12-01',
      }),
    ).toBe(`${API}?eventlist=TC&alertlevel=Orange;Red&fromDate=2026-11-01&toDate=2026-12-01`);
  });
});

describe('gdacsDate and gdacsSeverity', () => {
  it('treats dates without a time zone as UTC', () => {
    expect(gdacsDate('2026-11-28T00:00:00')).toBe('2026-11-28T00:00:00.000Z');
    expect(gdacsDate('2026-11-28T03:00:00+03:00')).toBe('2026-11-28T00:00:00.000Z');
  });

  it('maps alert levels to the common scale', () => {
    expect(gdacsSeverity('Green').level).toBe('low');
    expect(gdacsSeverity('Orange').level).toBe('moderate');
    expect(gdacsSeverity('Red')).toEqual({ level: 'high', basis: 'gdacs-alert' });
  });
});

describe('parseGdacsEvents', () => {
  const { events, skipped } = parseGdacsEvents(payload);
  const byId = Object.fromEntries(events.map((e) => [e.id, e]));

  it('keeps known event types and skips the rest', () => {
    expect(events.map((e) => e.id)).toEqual([
      'gdacs:TC-1009001',
      'gdacs:EQ-1509002',
      'gdacs:FL-1109003',
      'gdacs:VO-1009004',
    ]);
    expect(skipped).toBe(2); // unknown type, missing geometry
  });

  it('produces events that match the unified schema', () => {
    for (const event of events) expect(() => HazardEvent.parse(event)).not.toThrow();
  });

  it('maps an ongoing tropical cyclone', () => {
    expect(byId['gdacs:TC-1009001']).toMatchObject({
      hazard: 'tropical-cyclone',
      title: 'Tropical Cyclone TESTA-26',
      status: 'ongoing',
      geometry: { type: 'Point', coordinates: [41, -18] },
      severity: { level: 'high', basis: 'gdacs-alert', value: 185.2, unit: 'km/h' },
      startedAt: '2026-11-28T00:00:00.000Z',
      updatedAt: '2026-12-01T12:05:00.000Z',
      countries: ['MOZ', 'MDG'],
      metrics: { windKmh: 185.2, alertScore: 3, episode: 12 },
    });
    expect(byId['gdacs:TC-1009001']?.endedAt).toBeUndefined();
    expect(byId['gdacs:TC-1009001']?.sources[0]).toMatchObject({
      source: 'gdacs',
      sourceEventId: 'TC-1009001',
      attribution: GDACS_ATTRIBUTION,
      url: 'https://www.gdacs.org/report.aspx?eventid=1009001&episodeid=12&eventtype=TC',
    });
  });

  it('maps an ended earthquake with its magnitude', () => {
    expect(byId['gdacs:EQ-1509002']).toMatchObject({
      hazard: 'earthquake',
      status: 'ended',
      endedAt: '2026-12-01T11:53:20.000Z',
      severity: { level: 'moderate' },
      metrics: { magnitude: 6.8 },
    });
  });

  it('falls back to iso3 when affected countries are missing', () => {
    expect(byId['gdacs:FL-1109003']?.countries).toEqual(['NER']);
    expect(byId['gdacs:VO-1009004']).toMatchObject({ status: 'ongoing', countries: ['ITA'] });
  });

  it('throws on a payload that is not an event list', () => {
    expect(() => parseGdacsEvents([])).toThrow();
  });
});

describe('fetchGdacs', () => {
  it('returns events from the API', async () => {
    server.use(http.get(API, () => HttpResponse.json(payload)));
    const result = await fetchGdacs();
    expect(result).toMatchObject({ source: 'gdacs', ok: true, skipped: 2 });
    expect(result.events).toHaveLength(4);
  });

  it('reports failures without throwing', async () => {
    server.use(http.get(API, () => new HttpResponse(null, { status: 500 })));
    const failed = await fetchGdacs();
    expect(failed).toMatchObject({ ok: false, events: [] });
    expect(failed.error).toContain('500');

    server.use(http.get(API, () => HttpResponse.json({ nope: true })));
    expect(await fetchGdacs()).toMatchObject({
      ok: false,
      error: 'Unexpected GDACS payload format',
    });
  });
});
