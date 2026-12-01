# Terrapulse

Open, real-time, unified feed of natural hazard events — earthquakes, tropical cyclones,
volcanoes, floods, wildfires — built from official open sources.

Terrapulse is **headless**: it stores nothing. It fetches the sources on demand, converts every
record to one schema, and (soon) merges duplicates reported by several sources. Use the library
directly, or the hosted API and map built on top of it.

> Status: early development. The USGS connector is the first one available.

## Packages

| Path            | Package                                                                   | Status      |
| --------------- | ------------------------------------------------------------------------- | ----------- |
| `packages/core` | [`terrapulse`](packages/core) — connectors, unified schema, deduplication | in progress |
| `apps/api`      | Public HTTP API (Hono)                                                    | planned     |
| `apps/map`      | Interactive 3D map (SvelteKit + MapLibre)                                 | planned     |

## Sources

| Source                                                                | Hazards                                                       | Status  |
| --------------------------------------------------------------------- | ------------------------------------------------------------- | ------- |
| [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) | Earthquakes                                                   | ✅      |
| [GDACS](https://www.gdacs.org)                                        | Cyclones, floods, volcanoes, droughts, wildfires, earthquakes | planned |
| [NASA EONET](https://eonet.gsfc.nasa.gov)                             | Storms, wildfires, volcanoes, …                               | planned |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov)                    | Active fires                                                  | later   |

Each source has its own terms of use. Every event carries the attribution text that must be
displayed with it (`sources[].attribution`).

## Roadmap

1. Connectors: USGS ✅, GDACS, NASA EONET
2. Cross-source deduplication with deterministic event IDs
3. Output formats: GeoJSON, STAC (Montandon-compatible), RSS, CAP
4. Public API with per-source caching and rate limiting
5. Interactive map: realistic 3D globe, zoomed event view, time playback

## Development

Requirements: Node.js 22.12+ and pnpm 10.

```sh
pnpm install
pnpm test        # Vitest
pnpm typecheck   # TypeScript
pnpm lint        # Biome
pnpm build       # tsup (ESM + CJS + types)
```

Tests never call the real sources: HTTP is mocked with MSW and fixtures follow each source's
documented format.
