import { describe, expect, it } from 'vitest';
import {
  filterEvents,
  inBBox,
  parseGdacsEvents,
  parseUsgsFeed,
  toFeatureCollection,
} from '../src/index.js';
import gdacs from './fixtures/gdacs-events.json' with { type: 'json' };
import usgs from './fixtures/usgs-feed.json' with { type: 'json' };

const events = [...parseUsgsFeed(usgs).events, ...parseGdacsEvents(gdacs).events];

describe('inBBox', () => {
  it('handles regular boxes and boxes crossing the antimeridian', () => {
    expect(inBBox([41, -18], [30, -30, 60, 0])).toBe(true);
    expect(inBBox([41, -18], [30, -10, 60, 0])).toBe(false);
    expect(inBBox([179, 0], [170, -10, -170, 10])).toBe(true);
    expect(inBBox([-175, 0], [170, -10, -170, 10])).toBe(true);
    expect(inBBox([0, 0], [170, -10, -170, 10])).toBe(false);
  });
});

describe('filterEvents', () => {
  it('returns everything without a filter', () => {
    expect(filterEvents(events)).toHaveLength(7);
  });

  it('filters by hazard, severity, status and zone', () => {
    expect(filterEvents(events, { hazards: ['tropical-cyclone'] }).map((e) => e.id)).toEqual([
      'gdacs:TC-1009001',
    ]);
    expect(filterEvents(events, { severities: ['high'] })).toHaveLength(2);
    expect(filterEvents(events, { status: ['ongoing'] })).toHaveLength(3);
    expect(filterEvents(events, { bbox: [30, -30, 60, 0] }).map((e) => e.id)).toEqual([
      'gdacs:TC-1009001',
    ]);
  });

  it('filters by update date and limits the count', () => {
    const recent = filterEvents(events, { since: '2026-12-01T12:00:00.000Z' });
    expect(recent.every((e) => e.updatedAt >= '2026-12-01T12:00:00.000Z')).toBe(true);
    expect(filterEvents(events, { limit: 2 })).toHaveLength(2);
  });
});

describe('toFeatureCollection', () => {
  it('builds GeoJSON with health and deduplicated attribution', () => {
    const fc = toFeatureCollection(
      { generatedAt: '2026-12-01T14:00:00.000Z', partial: false, sources: [] },
      events,
    );
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(7);
    expect(fc.features[0]).toMatchObject({ type: 'Feature', id: 'usgs:test0001' });
    expect(fc.features[0]?.properties).not.toHaveProperty('geometry');
    expect(fc.attribution).toHaveLength(2);
  });
});
