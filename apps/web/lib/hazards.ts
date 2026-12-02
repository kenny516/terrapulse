import type { HazardType, SeverityLevel } from 'terrapulse';
import { COUNTRY_NAMES } from './country-names';

export const HAZARDS: { type: HazardType; label: string; icon: string }[] = [
  { type: 'earthquake', label: 'Séismes', icon: 'M2 12h4l2-6 3 12 3-9 2 3h6' },
  {
    type: 'tropical-cyclone',
    label: 'Cyclones',
    icon: 'M20 12a8 8 0 1 1-8-8M16 12a4 4 0 1 1-4-4M12 12h.01',
  },
  { type: 'volcano', label: 'Volcans', icon: 'M3 20l6-10h6l6 10zM12 6V3M9 5L8 3M15 5l1-2' },
  {
    type: 'flood',
    label: 'Inondations',
    icon: 'M2 9c2 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2M2 15c2 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2',
  },
  {
    type: 'wildfire',
    label: 'Feux',
    icon: 'M12 21c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8 0 4 3 7 7 7z',
  },
  {
    type: 'drought',
    label: 'Sécheresses',
    icon: 'M12 3v2M12 19v2M3 12h2M19 12h2M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  },
];

export const HAZARD_NAME: Record<HazardType, string> = {
  earthquake: 'Séisme',
  'tropical-cyclone': 'Cyclone tropical',
  volcano: 'Volcan',
  flood: 'Inondation',
  wildfire: 'Feu',
  drought: 'Sécheresse',
  other: 'Autre',
};

export const SEVERITY: Record<SeverityLevel, { label: string; color: string }> = {
  low: { label: 'Faible', color: '#AFEC96' },
  moderate: { label: 'Modéré', color: '#F7A541' },
  high: { label: 'Élevé', color: '#F2552C' },
};

export const SOURCE_NAME: Record<string, string> = {
  usgs: 'USGS',
  gdacs: 'GDACS',
  eonet: 'NASA EONET',
};

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

/** "il y a 12 minutes", "il y a 3 heures"… */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return relative.format(seconds, 'second');
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), 'hour');
  return relative.format(Math.round(seconds / 86_400), 'day');
}

const number = new Intl.NumberFormat('fr', { maximumFractionDigits: 1 });

/** Human-readable key figures of an event. */
export function keyFigures(
  metrics: Record<string, number> | undefined,
): { label: string; value: string }[] {
  if (!metrics) return [];
  const figures: { label: string; value: string }[] = [];
  if (metrics.magnitude !== undefined)
    figures.push({ label: 'Magnitude', value: `M ${number.format(metrics.magnitude)}` });
  if (metrics.windKmh !== undefined)
    figures.push({ label: 'Vent max.', value: `${Math.round(metrics.windKmh)} km/h` });
  if (metrics.depthKm !== undefined)
    figures.push({ label: 'Profondeur', value: `${Math.round(metrics.depthKm)} km` });
  if (metrics.tsunami === 1) figures.push({ label: 'Tsunami', value: 'Alerte' });
  return figures;
}

type EventProps = {
  hazard: HazardType;
  title: string;
  countries?: string[];
  metrics?: Record<string, number>;
};

/** Collapses empty items that some sources leave in lists ("Aruba, , Brazil"). */
function cleanList(text: string): string {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

function shortenList(text: string, max = 3): string {
  const parts = cleanList(text).split(', ');
  return parts.length > max
    ? `${parts.slice(0, max).join(', ')} +${parts.length - max}`
    : parts.join(', ');
}

/**
 * Short French label and place of an event, from its source title:
 * "M 6.1 - Off the coast of Sumatra" → { label: "Séisme M 6,1", place: "Off the coast of Sumatra" }.
 */
/** French name of a country from its ISO 3166-1 alpha-3 code; the code if unknown. */
export function countryName(iso3: string): string {
  return COUNTRY_NAMES[iso3] ?? iso3;
}

export function describeEvent(event: EventProps): { label: string; place: string } {
  const { hazard, title, countries, metrics } = event;
  let label = HAZARD_NAME[hazard];
  if (hazard === 'earthquake' && metrics?.magnitude !== undefined) {
    label = `Séisme M ${number.format(metrics.magnitude)}`;
  }
  const cyclone = /^Tropical Cyclone\s+(.+)$/i.exec(title);
  if (hazard === 'tropical-cyclone' && cyclone?.[1]) label = `Cyclone ${cyclone[1]}`;

  let place = '';
  const usgs = / - (.+)$/.exec(title);
  const gdacs = / in (.+)$/i.exec(title);
  if (usgs?.[1]) place = usgs[1];
  else if (countries?.length) place = shortenList(countries.map(countryName).join(', '));
  else if (gdacs?.[1]) place = shortenList(gdacs[1]);
  else if (!cyclone) place = title;
  return { label, place };
}

const shortDate = new Intl.DateTimeFormat('fr', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "28 nov." */
export function formatShortDate(iso: string): string {
  return shortDate.format(new Date(iso));
}

/** Hazard types offered as filters, as in the design (droughts stay under "Tout"). */
export const FILTER_HAZARDS = HAZARDS.filter((h) => h.type !== 'drought');

export function hazardIcon(type: HazardType): string {
  return (
    HAZARDS.find((h) => h.type === type)?.icon ??
    'M12 8v5M12 16h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'
  );
}

/** "à l'instant", "12 min", "2 h", "3 j" */
export function shortAgo(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.round(hours / 24)} j`;
}

/** "Aujourd'hui" for today (UTC), otherwise "28 nov." */
export function startLabel(iso: string, now = Date.now()): string {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  return day(Date.parse(iso)) === day(now) ? 'Aujourd’hui' : formatShortDate(iso);
}

/** First part of a place, without USGS distances: "112 km SW of Bengkulu, Indonesia" → "Bengkulu". */
export function shortPlace(place: string): string {
  return (place.split(',')[0] ?? '')
    .replace(/^\d+(\.\d+)?\s*km\s+[NSEW]{1,3}\s+of\s+/i, '')
    .replace(/\s*\+\d+$/, '')
    .trim();
}

const SEV_COLORS = {
  low: SEVERITY.low.color,
  moderate: SEVERITY.moderate.color,
  high: SEVERITY.high.color,
};

export interface SeverityScale {
  title: string;
  caption: string;
  /** One color per step: filled steps have a color, empty ones are null. */
  steps: (string | null)[];
}

/**
 * Scale shown under the key figures: Saffir-Simpson for cyclones,
 * magnitude for earthquakes, otherwise the source's alert level.
 */
export function severityScale(event: {
  hazard: HazardType;
  metrics?: Record<string, number>;
  severity: { level: SeverityLevel };
}): SeverityScale {
  const five = [
    SEV_COLORS.low,
    SEV_COLORS.low,
    SEV_COLORS.moderate,
    SEV_COLORS.high,
    SEV_COLORS.high,
  ];
  const wind = event.metrics?.windKmh;
  if (event.hazard === 'tropical-cyclone' && wind !== undefined) {
    const category = [119, 154, 178, 209, 252].filter((limit) => wind >= limit).length;
    return {
      title: category ? `Catégorie ${category} sur 5` : 'Tempête tropicale',
      caption: 'Échelle de Saffir-Simpson',
      steps: five.map((color, i) => (i < category ? color : null)),
    };
  }
  const magnitude = event.metrics?.magnitude;
  if (event.hazard === 'earthquake' && magnitude !== undefined) {
    const filled = Math.min(5, Math.max(1, Math.floor(magnitude) - 3));
    return {
      title: `Magnitude ${number.format(magnitude)}`,
      caption: 'Magnitude de moment',
      steps: five.map((color, i) => (i < filled ? color : null)),
    };
  }
  const rank = { low: 1, moderate: 2, high: 3 }[event.severity.level];
  return {
    title: `Gravité : ${SEVERITY[event.severity.level].label}`,
    caption: 'Niveau d’alerte de la source',
    steps: [SEV_COLORS.low, SEV_COLORS.moderate, SEV_COLORS.high].map((c, i) =>
      i < rank ? c : null,
    ),
  };
}

/** Short text of the white labels on the globe: "Sumatra · M 6,1", "Etna". */
export function mapTag(event: EventProps): string {
  const { label, place } = describeEvent(event);
  const where = shortPlace(place);
  if (event.hazard === 'earthquake' && event.metrics?.magnitude !== undefined) {
    const m = `M ${number.format(event.metrics.magnitude)}`;
    return where ? `${where} · ${m}` : m;
  }
  return where || label;
}
