'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection } from 'geojson';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  StyleSpecification,
} from 'maplibre-gl';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { EventFeatureCollection } from 'terrapulse';
import { addBasemapOverlay, OVERLAY_LAYERS, SKY } from '@/lib/basemap';
import { describeEvent, hazardIcon, mapTag, SEVERITY } from '@/lib/hazards';
import { BLUE_MARBLE } from '@/lib/imagery';
import { loadMapLibre } from '@/lib/maplibre';
import { GlobeLoader, type Ping } from './GlobeLoader';

type Feature = EventFeatureCollection['features'][number];
const RANK = { low: 0, moderate: 1, high: 2 } as const;
const NARROW = 760;

const STYLE: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sky: SKY,
  sources: { imagery: { type: 'raster', ...BLUE_MARBLE } },
  layers: [
    {
      id: 'imagery',
      type: 'raster',
      source: 'imagery',
      paint: { 'raster-fade-duration': 200, 'raster-saturation': 0.1, 'raster-contrast': 0.05 },
    },
  ],
};

const SEVERITY_COLOR: ExpressionSpecification = [
  'match',
  ['get', 'severity'],
  'high',
  SEVERITY.high.color,
  'moderate',
  SEVERITY.moderate.color,
  SEVERITY.low.color,
];

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

function toMapData(data: EventFeatureCollection | null): FeatureCollection {
  if (!data) return EMPTY;
  return {
    type: 'FeatureCollection',
    features: data.features.map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        id: f.id,
        severity: f.properties.severity.level,
        rank: RANK[f.properties.severity.level],
      },
    })),
  };
}

const isNarrow = () => typeof window !== 'undefined' && window.innerWidth <= NARROW;

/**
 * Globe size from the design: 560 px wide on a computer, 340 px on a phone.
 * Measured in MapLibre: the globe's diameter in pixels is 128 × 2^zoom.
 */
function globeDiameter(width: number) {
  return isNarrow() ? Math.min(340, width - 50) : Math.min(560, width - 40);
}

function homeView(width: number) {
  return {
    center: [40, 5] as [number, number],
    zoom: Math.log2(globeDiameter(width) / 128),
  };
}

/** On a phone the globe sits higher, above the bottom sheet. */
const padding = () => ({ top: 0, left: 0, right: 0, bottom: isNarrow() ? 120 : 0 });

/** Marker sizes from the design, in pixels: diameter including the white border. */
function dotSizes() {
  return isNarrow()
    ? { low: 8, other: 11, selected: 14, border: 2 }
    : { low: 11, other: 14, selected: 18, border: 2.5 };
}

function svgIcon(path: string, size: number, strokeWidth: number) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', String(strokeWidth));
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

/** Most notable events after the highlighted one: they get a white tag on the globe. */
function taggedEvents(features: Feature[], highlightId: string | null, count: number) {
  return features
    .filter(
      (f) =>
        f.id !== highlightId &&
        f.geometry.type === 'Point' &&
        f.properties.severity.level !== 'low',
    )
    .sort(
      (a, b) =>
        RANK[b.properties.severity.level] - RANK[a.properties.severity.level] ||
        b.properties.updatedAt.localeCompare(a.properties.updatedAt),
    )
    .slice(0, count);
}

interface Props {
  data: EventFeatureCollection | null;
  /** Event shown with the black label: the selected one, or the default one. */
  highlightId: string | null;
  /** Increments each time the user picks an event: the map then flies to it. */
  flyKey: number;
  /** Borders and place names over the imagery ("Couches" button). */
  showOverlay: boolean;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  /** Extra round button placed after the globe / flat map buttons. */
  extraControl?: ReactNode;
}

export function EventMap({
  data,
  highlightId,
  flyKey,
  showOverlay,
  onSelect,
  onOpen,
  extraControl,
}: Props) {
  const container = useRef<HTMLElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markerClass = useRef<typeof MapLibreMarker | null>(null);
  const label = useRef<MapLibreMarker | null>(null);
  const ring = useRef<MapLibreMarker | null>(null);
  const tags = useRef<MapLibreMarker[]>([]);
  const [ready, setReady] = useState(false);
  /** True once the first satellite tiles are drawn: the drawn globe then fades out. */
  const [imagery, setImagery] = useState(false);
  const [diameter, setDiameter] = useState(560);
  const [projection, setProjection] = useState<'globe' | 'mercator'>('globe');
  const callbacks = useRef({ onSelect, onOpen });
  callbacks.current = { onSelect, onOpen };
  const latest = useRef({ data, highlightId, showOverlay });
  latest.current = { data, highlightId, showOverlay };

  useEffect(() => {
    let cancelled = false;
    loadMapLibre().then(({ Map: MapLibre, Marker }) => {
      const element = container.current;
      if (cancelled || !element) return;
      markerClass.current = Marker;
      const width = element.clientWidth;
      setDiameter(globeDiameter(width));
      const instance = new MapLibre({
        container: element,
        style: STYLE,
        ...homeView(width),
        minZoom: 0.5,
        maxZoom: 10,
        renderWorldCopies: false,
        attributionControl: { compact: true },
      });
      instance.setPadding(padding());
      map.current = instance;
      // Hide the drawn globe once the imagery is on screen (or after 15 s at worst).
      const fallback = setTimeout(() => setImagery(true), 15_000);
      instance.once('idle', () => {
        clearTimeout(fallback);
        setImagery(true);
      });

      // Black label of the highlighted event; a click opens its detail view.
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-label';
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = latest.current.highlightId;
        if (id) callbacks.current.onOpen(id);
      });
      label.current = new Marker({
        element: button,
        anchor: 'left',
        offset: [isNarrow() ? 14 : 22, 0],
        opacityWhenCovered: '0',
      });

      // Pulsing ring around the highlighted event.
      const pulse = document.createElement('span');
      pulse.className = 'map-ring';
      pulse.setAttribute('aria-hidden', 'true');
      ring.current = new Marker({ element: pulse, opacityWhenCovered: '0' });

      // 'style.load' comes as soon as the style is parsed, whereas 'load' waits for
      // every satellite tile: the globe size and the events must not wait for the imagery.
      instance.once('style.load', () => {
        calibrate(instance);
        const size = dotSizes();
        const radius = (d: number) => d / 2 - size.border;
        const id = latest.current.highlightId ?? '';
        instance.addSource('events', { type: 'geojson', data: toMapData(latest.current.data) });
        // Soft drop shadow under each dot.
        instance.addLayer({
          id: 'events-shadow',
          type: 'circle',
          source: 'events',
          paint: {
            'circle-radius': [
              'match',
              ['get', 'severity'],
              'low',
              size.low / 2 + 1,
              size.other / 2 + 1,
            ],
            'circle-color': 'rgba(0, 0, 0, 0.35)',
            'circle-blur': 0.7,
            'circle-translate': [0, 2],
          },
        });
        instance.addLayer({
          id: 'events',
          type: 'circle',
          source: 'events',
          filter: ['!=', ['get', 'id'], id],
          layout: { 'circle-sort-key': ['get', 'rank'] },
          paint: {
            'circle-radius': [
              'match',
              ['get', 'severity'],
              'low',
              radius(size.low),
              radius(size.other),
            ],
            'circle-color': SEVERITY_COLOR,
            'circle-stroke-width': size.border,
            'circle-stroke-color': '#FFFFFF',
          },
        });
        instance.addLayer({
          id: 'events-selected',
          type: 'circle',
          source: 'events',
          filter: ['==', ['get', 'id'], id],
          paint: {
            'circle-radius': radius(size.selected),
            'circle-color': SEVERITY_COLOR,
            'circle-stroke-width': size.border,
            'circle-stroke-color': '#FFFFFF',
          },
        });
        for (const layer of ['events', 'events-selected']) {
          instance.on('click', layer, (e) => {
            const picked = e.features?.[0]?.properties?.id;
            if (typeof picked === 'string') callbacks.current.onSelect(picked);
          });
          instance.on('mouseenter', layer, () => {
            instance.getCanvas().style.cursor = 'pointer';
          });
          instance.on('mouseleave', layer, () => {
            instance.getCanvas().style.cursor = '';
          });
        }
        // Borders and names go under the events.
        addBasemapOverlay(instance, 'events-shadow').then((added) => {
          if (added && !latest.current.showOverlay) setOverlay(instance, false);
        });
        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      label.current?.remove();
      ring.current?.remove();
      for (const tag of tags.current) tag.remove();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // New data from the API.
  useEffect(() => {
    if (!ready || !map.current) return;
    (map.current.getSource('events') as GeoJSONSource | undefined)?.setData(toMapData(data));
  }, [ready, data]);

  // Highlighted event: bigger dot, pulsing ring, black label; white tags on the next ones.
  useEffect(() => {
    const instance = map.current;
    const Marker = markerClass.current;
    if (!ready || !instance || !Marker || !label.current || !ring.current) return;
    const id = highlightId ?? '';
    instance.setFilter('events', ['!=', ['get', 'id'], id]);
    instance.setFilter('events-selected', ['==', ['get', 'id'], id]);

    const feature = data?.features.find((f) => f.id === highlightId);
    if (feature?.geometry.type === 'Point') {
      const { label: title, place } = describeEvent(feature.properties);
      const button = label.current.getElement();
      const icon = document.createElement('span');
      icon.className = 'map-label-icon';
      icon.append(svgIcon(hazardIcon(feature.properties.hazard), 20, 1.6));
      const text = document.createElement('span');
      text.className = 'map-label-text';
      const strong = document.createElement('strong');
      strong.textContent = title;
      const small = document.createElement('small');
      small.textContent = place;
      text.append(strong, small);
      button.replaceChildren(icon, text, svgIcon('M7 17L17 7M8 7h9v9', 16, 1.8));
      button.setAttribute('aria-label', `Ouvrir la vue détaillée : ${title}`);
      label.current.setLngLat(feature.geometry.coordinates).addTo(instance);

      ring.current.getElement().style.borderColor =
        SEVERITY[feature.properties.severity.level].color;
      ring.current.setLngLat(feature.geometry.coordinates).addTo(instance);
    } else {
      label.current.remove();
      ring.current.remove();
    }

    for (const tag of tags.current) tag.remove();
    tags.current = taggedEvents(data?.features ?? [], highlightId, isNarrow() ? 0 : 3).map((f) => {
      const tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'map-tag';
      tag.textContent = mapTag(f.properties);
      tag.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.current.onSelect(f.id);
      });
      const position = f.geometry.type === 'Point' ? f.geometry.coordinates : [0, 0];
      return new Marker({
        element: tag,
        anchor: 'top-left',
        offset: [12, -14],
        opacityWhenCovered: '0',
      })
        .setLngLat([position[0] ?? 0, position[1] ?? 0])
        .addTo(instance);
    });
  }, [ready, data, highlightId]);

  // "Couches" button.
  useEffect(() => {
    if (ready && map.current) setOverlay(map.current, showOverlay);
  }, [ready, showOverlay]);

  // On first load, turn the globe toward the highlighted event, without zooming.
  const centered = useRef(false);
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || centered.current) return;
    const feature = data?.features.find((f) => f.id === highlightId);
    if (feature?.geometry.type !== 'Point') return;
    centered.current = true;
    const [lon = 0, lat = 0] = feature.geometry.coordinates;
    instance.easeTo({
      center: [lon + 3, Math.max(-30, Math.min(30, lat + 12))],
      duration: 1800,
    });
  }, [ready, data, highlightId]);

  // Fly to an event only when the user picks it, not on data refresh.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || flyKey === 0) return;
    const feature = latest.current.data?.features.find((f) => f.id === latest.current.highlightId);
    if (feature?.geometry.type === 'Point') {
      instance.flyTo({ center: feature.geometry.coordinates, zoom: 3.6, duration: 1600 });
    }
  }, [ready, flyKey]);

  function changeProjection(next: 'globe' | 'mercator') {
    map.current?.setProjection({ type: next });
    setProjection(next);
  }

  function recenter() {
    const instance = map.current;
    if (!instance) return;
    const view = homeView(instance.getContainer().clientWidth);
    instance.flyTo({
      ...view,
      zoom: view.zoom + zoomCorrection,
      pitch: 0,
      bearing: 0,
      duration: 1400,
    });
  }

  return (
    <>
      <div className="stage-map">
        {projection === 'globe' && (
          <span
            className="globe-shadow"
            style={{ width: diameter * 0.84, height: diameter * 0.84 }}
            aria-hidden="true"
          />
        )}
        <section ref={container} className="map" aria-label="Carte des événements" />
        <GlobeLoader className="stage-loader" done={imagery} pings={pingsOf(data)} />
      </div>
      <div className="stage-controls">
        <div className="stage-controls-row">
          <button
            type="button"
            className="round lg"
            aria-pressed={projection === 'globe'}
            aria-label="Vue globe"
            title="Vue globe"
            onClick={() => changeProjection('globe')}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
            </svg>
          </button>
          <button
            type="button"
            className="round lg"
            aria-pressed={projection === 'mercator'}
            aria-label="Vue carte plate"
            title="Vue carte plate"
            onClick={() => changeProjection('mercator')}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />
            </svg>
          </button>
          {extraControl}
        </div>
        <div className="stage-controls-col">
          <button
            type="button"
            className="round zoom"
            aria-label="Zoomer"
            onClick={() => map.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            className="round zoom"
            aria-label="Dézoomer"
            onClick={() => map.current?.zoomOut()}
          >
            −
          </button>
          <button
            type="button"
            className="round"
            aria-label="Recentrer"
            title="Recentrer"
            onClick={recenter}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
            </svg>
          </button>
        </div>
      </div>
    </>
  );
}

/** Real events pulsing on the loading globe, most severe first. */
function pingsOf(data: EventFeatureCollection | null): Ping[] {
  return (data?.features ?? [])
    .filter((f) => f.geometry.type === 'Point')
    .sort((a, b) => RANK[b.properties.severity.level] - RANK[a.properties.severity.level])
    .slice(0, 14)
    .map((f) => {
      const [lon = 0, lat = 0] = f.geometry.type === 'Point' ? f.geometry.coordinates : [];
      return { lon, lat, color: SEVERITY[f.properties.severity.level].color };
    });
}

/** Difference between the theoretical zoom and the one giving the design's globe size. */
let zoomCorrection = 0;

/**
 * Measures the globe actually drawn (center to edge along the equator)
 * and adjusts the zoom so its diameter matches the design.
 */
function calibrate(map: MapLibreMap) {
  const { center, zoom } = homeView(map.getContainer().clientWidth);
  map.jumpTo({ center: [center[0], 0], zoom });
  const middle = map.project([center[0], 0]);
  const edge = map.project([center[0] + 89.9, 0]);
  const radius = Math.abs(edge.x - middle.x);
  if (radius > 0) {
    zoomCorrection = Math.log2(globeDiameter(map.getContainer().clientWidth) / 2 / radius);
  }
  map.jumpTo({ center, zoom: zoom + zoomCorrection });
}

function setOverlay(map: MapLibreMap, visible: boolean) {
  for (const id of OVERLAY_LAYERS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
}
