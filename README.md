# Terrapulse

Open, real-time, unified feed of natural hazard events — earthquakes, tropical cyclones,
volcanoes, floods, wildfires — built from official open sources.

Terrapulse is **headless**: it stores nothing. It fetches the sources on demand, converts every
record to one schema, and (soon) merges duplicates reported by several sources. Use the library
directly, or the web app and API built on top of it.

> Status: early development.

## Packages

| Path            | Package                                                                   | Status      |
| --------------- | ------------------------------------------------------------------------- | ----------- |
| `packages/core` | [`terrapulse`](packages/core) — connectors, unified schema, deduplication | in progress |
| `apps/web`      | Next.js app: interactive 3D map and public API (`/api/events`)            | in progress |

## Sources

| Source                                                                | Hazards                                                       | Status  |
| --------------------------------------------------------------------- | ------------------------------------------------------------- | ------- |
| [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) | Earthquakes                                                   | ✅      |
| [GDACS](https://www.gdacs.org)                                        | Cyclones, floods, volcanoes, droughts, wildfires, earthquakes | ✅      |
| [NASA EONET](https://eonet.gsfc.nasa.gov)                             | Storms, wildfires, volcanoes, …                               | planned |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov)                    | Active fires                                                  | later   |

Each source has its own terms of use. Every event carries the attribution text that must be
displayed with it (`sources[].attribution`). The map's satellite imagery comes from
[NASA GIBS](https://www.earthdata.nasa.gov/gibs).

## API

`GET /api/events` returns every event as a GeoJSON `FeatureCollection`, with the health of each
source (`sources`), a `partial` flag when a source failed, and the attribution texts to display.

| Parameter  | Example                       | Description                                     |
| ---------- | ----------------------------- | ----------------------------------------------- |
| `hazards`  | `earthquake,tropical-cyclone` | Hazard types, comma-separated                   |
| `severity` | `moderate,high`               | `low`, `moderate`, `high`                       |
| `status`   | `ongoing`                     | `ongoing`, `ended`, `unknown`                   |
| `bbox`     | `30,-30,60,0`                 | `minLon,minLat,maxLon,maxLat` (antimeridian ok) |
| `since`    | `2026-12-01T00:00:00Z`        | Events updated at or after this date            |
| `limit`    | `100`                         | 1 to 1000                                       |

No account needed. Responses are cached for 60 s (10 s when a source is down), so the official
sources are never queried once per visitor.

## Roadmap

1. Connectors: USGS ✅, GDACS ✅, NASA EONET
2. Cross-source deduplication with deterministic event IDs
3. Output formats: GeoJSON ✅, STAC (Montandon-compatible), RSS, CAP
4. Map: realistic 3D globe ✅ (first version), zoomed event view, cyclone tracks, time playback

## Development

Requirements: Node.js 22.12+ and pnpm 10.

```sh
pnpm install
pnpm dev         # web app on http://localhost:3000
pnpm test        # Vitest
pnpm typecheck   # TypeScript
pnpm lint        # Biome
pnpm build       # library (tsup) and web app (Next.js)
```

Tests never call the real sources: HTTP is mocked with MSW and fixtures follow each source's
documented format.
