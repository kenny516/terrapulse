import type { HazardType, SeverityLevel } from 'terrapulse';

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
