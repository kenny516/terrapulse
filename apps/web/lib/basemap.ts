import type {
  ExpressionSpecification,
  LayerSpecification,
  Map as MapLibreMap,
  SkySpecification,
} from 'maplibre-gl';

/**
 * Borders and place names drawn over the satellite imagery.
 * Vector tiles from OpenFreeMap (OpenStreetMap data, no API key, no cookie).
 * The tile and font URLs are read from OpenFreeMap's own published style,
 * so a change on their side doesn't break the map.
 */
const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

/** French name first, then English, then the local name. */
const NAME: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:fr'],
  ['get', 'name_en'],
  ['get', 'name'],
];

/** Atmosphere around the globe, in the Terrapulse palette; fades out when zoomed in. */
export const SKY: SkySpecification = {
  'sky-color': '#C0D5FF',
  'horizon-color': '#C0D5FF',
  'fog-color': '#C0D5FF',
  'sky-horizon-blend': 0.5,
  'horizon-fog-blend': 0.5,
  'fog-ground-blend': 1,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.2, 4, 0.15, 7, 0],
};

const HALO = 'rgba(0, 0, 0, 0.55)';

/** Ids of the layers the "Couches" button shows or hides. */
export const OVERLAY_LAYERS = [
  'boundary-country',
  'boundary-disputed',
  'boundary-region',
  'label-city',
  'label-country',
];

function overlayLayers(): LayerSpecification[] {
  return [
    {
      id: 'boundary-country',
      type: 'line',
      source: 'basemap',
      'source-layer': 'boundary',
      filter: [
        'all',
        ['==', ['get', 'admin_level'], 2],
        ['!=', ['get', 'maritime'], 1],
        ['!=', ['get', 'disputed'], 1],
      ],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#FFFFFF',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.25, 5, 0.6],
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 1.4],
      },
    },
    {
      id: 'boundary-disputed',
      type: 'line',
      source: 'basemap',
      'source-layer': 'boundary',
      filter: ['all', ['!=', ['get', 'maritime'], 1], ['==', ['get', 'disputed'], 1]],
      paint: {
        'line-color': '#FFFFFF',
        'line-opacity': 0.45,
        'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 1.2],
        'line-dasharray': [2, 2],
      },
    },
    {
      id: 'boundary-region',
      type: 'line',
      source: 'basemap',
      'source-layer': 'boundary',
      minzoom: 4.5,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: {
        'line-color': '#FFFFFF',
        'line-opacity': 0.3,
        'line-width': 0.8,
        'line-dasharray': [2, 2],
      },
    },
    {
      id: 'label-city',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'place',
      minzoom: 4,
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
      layout: {
        'text-field': NAME,
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 9, 14],
        'text-max-width': 8,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': HALO,
        'text-halo-width': 1.2,
        'text-halo-blur': 0.5,
      },
    },
    {
      id: 'label-country',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'place',
      minzoom: 2.6,
      maxzoom: 7,
      filter: ['==', ['get', 'class'], 'country'],
      layout: {
        'text-field': NAME,
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 2.6, 10, 4, 13, 6, 15],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.08,
        'text-max-width': 7,
        'symbol-sort-key': ['get', 'rank'],
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-opacity': ['interpolate', ['linear'], ['zoom'], 2.6, 0.7, 3.5, 0.95],
        'text-halo-color': HALO,
        'text-halo-width': 1.2,
        'text-halo-blur': 0.5,
      },
    },
  ];
}

interface PublishedStyle {
  glyphs?: string;
  sources?: Record<string, { type?: string; url?: string }>;
}

/**
 * Adds borders and labels under the layer `beforeId`.
 * If OpenFreeMap can't be reached, the map stays as it is: imagery and events only.
 */
export async function addBasemapOverlay(map: MapLibreMap, beforeId?: string): Promise<boolean> {
  try {
    const response = await fetch(OPENFREEMAP_STYLE, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) return false;
    const style = (await response.json()) as PublishedStyle;
    const vector = Object.values(style.sources ?? {}).find((s) => s.type === 'vector' && s.url);
    if (!vector?.url || !style.glyphs || map.getSource('basemap')) return false;

    map.setGlyphs(style.glyphs);
    map.addSource('basemap', { type: 'vector', url: vector.url, attribution: ATTRIBUTION });
    for (const layer of overlayLayers()) map.addLayer(layer, beforeId);
    return true;
  } catch {
    return false;
  }
}
