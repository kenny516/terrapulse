# terrapulse

Fetch natural hazard events from official open sources and get them in **one unified format**.
No database, no API key for the default sources. Works in Node.js 22+, browsers and edge runtimes
(anything with `fetch`).

```sh
npm install terrapulse
```

## Usage

```ts
import { fetchUsgs } from 'terrapulse';

const result = await fetchUsgs({ period: 'day', minMagnitude: '4.5' });

if (result.ok) {
  for (const event of result.events) {
    console.log(event.title, event.severity.level, event.geometry.coordinates);
  }
} else {
  console.warn(`USGS unavailable: ${result.error}`);
}
```

Connectors **never throw**. A failing source returns `ok: false` with an `error` message, so one
source being down never breaks the others.

### Options

| Option         | Default        | Description                                           |
| -------------- | -------------- | ----------------------------------------------------- |
| `period`       | `'day'`        | `'hour'`, `'day'`, `'week'` or `'month'`              |
| `minMagnitude` | `'2.5'`        | `'significant'`, `'4.5'`, `'2.5'`, `'1.0'` or `'all'` |
| `timeoutMs`    | `10000`        | Abort the request after this delay                    |
| `signal`       | —              | `AbortSignal` to cancel the request                   |
| `fetch`        | global `fetch` | Custom implementation (cache, proxy, tests)           |

## The unified event

```ts
{
  id: 'usgs:us7000abcd',
  hazard: 'earthquake',          // earthquake | tropical-cyclone | volcano | flood | wildfire | drought | other
  title: 'M 6.8 - 112 km SW of Bengkulu, Indonesia',
  status: 'ended',               // ongoing | ended | unknown
  geometry: { type: 'Point', coordinates: [101.6, -4.6] },   // [lon, lat]
  severity: { level: 'high', basis: 'usgs-pager', value: 6.8, unit: 'Mw' },
  startedAt: '2026-12-01T11:53:20.000Z',
  updatedAt: '2026-12-01T12:53:20.000Z',
  metrics: { magnitude: 6.8, depthKm: 35.2, tsunami: 1 },
  sources: [{ source: 'usgs', sourceEventId: 'us7000abcd', url: '…', attribution: '…', updatedAt: '…' }],
}
```

Every schema is exported as a [Zod](https://zod.dev) schema and a TypeScript type
(`HazardEvent`, `Severity`, `SourceRef`, `Geometry`, …), so you can validate data yourself.

## Severity

Every event gets a common level — `low`, `moderate` or `high` — plus the raw value it was derived
from and the rule used (`basis`). Rules are public and provisional:

**Earthquakes (USGS)**

- If the USGS PAGER impact alert is present, it wins: green → `low`, yellow → `moderate`,
  orange or red → `high` (`basis: 'usgs-pager'`).
- Otherwise, magnitude: below 5.5 → `low`, 5.5 to 6.4 → `moderate`, 6.5 and above → `high`
  (`basis: 'magnitude'`).

Records that are not earthquakes (quarry blasts, explosions) or fail validation are skipped and
counted in `result.skipped`.

## Data sources and attribution

Data comes from the U.S. Geological Survey Earthquake Hazards Program. Display
`event.sources[].attribution` wherever you show the data. Values are produced automatically by
the sources and may contain errors: they are not a substitute for official warnings.
