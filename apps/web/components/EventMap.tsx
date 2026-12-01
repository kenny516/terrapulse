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
import { useEffect, useRef, useState } from 'react';
import type { EventFeatureCollection } from 'terrapulse';
import { addBasemapOverlay, SKY } from '@/lib/basemap';
import { describeEvent, SEVERITY } from '@/lib/hazards';
import { BLUE_MARBLE } from '@/lib/imagery';
import { loadMapLibre } from '@/lib/maplibre';

/** Whole globe in view: smaller zoom on narrow screens. */
function home() {
  const narrow = typeof window !== 'undefined' && window.innerWidth <= 760;
  return { center: [40, 8] as [number, number], zoom: narrow ? 0.9 : 1.9 };
}

const STYLE: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sky: SKY,
  sources: { imagery: { type: 'raster', ...BLUE_MARBLE } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#0B1E3A' } },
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
        rank: { high: 2, moderate: 1, low: 0 }[f.properties.severity.level],
      },
    })),
  };
}

/** Keep the globe centered in the space left above the bottom panel. */
function mapPadding() {
  const mobile = typeof window !== 'undefined' && window.innerWidth <= 760;
  return { top: mobile ? 120 : 60, bottom: mobile ? 360 : 260, left: 0, right: 0 };
}

interface Props {
  data: EventFeatureCollection | null;
  /** Event shown with the black label: the selected one, or the default one. */
  highlightId: string | null;
  /** Increments each time the user picks an event: the map then flies to it. */
  flyKey: number;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
}

export function EventMap({ data, highlightId, flyKey, onSelect, onOpen }: Props) {
  const container = useRef<HTMLElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const label = useRef<MapLibreMarker | null>(null);
  const [ready, setReady] = useState(false);
  const [projection, setProjection] = useState<'globe' | 'mercator'>('globe');
  const callbacks = useRef({ onSelect, onOpen });
  callbacks.current = { onSelect, onOpen };
  const latest = useRef({ data, highlightId });
  latest.current = { data, highlightId };

  useEffect(() => {
    let cancelled = false;
    loadMapLibre().then(({ Map: MapLibre, Marker }) => {
      if (cancelled || !container.current) return;
      const instance = new MapLibre({
        container: container.current,
        style: STYLE,
        ...home(),
        minZoom: 0.5,
        maxZoom: 10,
        renderWorldCopies: false,
        attributionControl: { compact: true },
      });
      instance.setPadding(mapPadding());
      map.current = instance;

      // Black label of the highlighted event; a click opens its detail view.
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'map-label';
      element.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = latest.current.highlightId;
        if (id) callbacks.current.onOpen(id);
      });
      label.current = new Marker({ element, anchor: 'left', offset: [16, 0] });

      instance.on('load', () => {
        instance.addSource('events', { type: 'geojson', data: toMapData(latest.current.data) });
        // Soft halo, larger for the most severe events.
        instance.addLayer({
          id: 'events-halo',
          type: 'circle',
          source: 'events',
          paint: {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              1,
              ['match', ['get', 'severity'], 'high', 16, 'moderate', 11, 0],
              6,
              ['match', ['get', 'severity'], 'high', 30, 'moderate', 20, 0],
            ],
            'circle-color': SEVERITY_COLOR,
            'circle-opacity': 0.28,
            'circle-blur': 0.6,
            'circle-pitch-alignment': 'map',
          },
        });
        // Ring around the highlighted event.
        instance.addLayer({
          id: 'events-selected',
          type: 'circle',
          source: 'events',
          filter: ['==', ['get', 'id'], latest.current.highlightId ?? ''],
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 13, 6, 17],
            'circle-color': 'rgba(0, 0, 0, 0)',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#000000',
          },
        });
        instance.addLayer({
          id: 'events',
          type: 'circle',
          source: 'events',
          layout: { 'circle-sort-key': ['get', 'rank'] },
          paint: {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              1,
              ['match', ['get', 'severity'], 'high', 6.5, 'moderate', 5, 3.5],
              6,
              ['match', ['get', 'severity'], 'high', 10, 'moderate', 8, 6],
            ],
            'circle-color': SEVERITY_COLOR,
            'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 1, 1.5, 6, 2.5],
            'circle-stroke-color': '#FFFFFF',
          },
        });
        // Borders and names go under the events.
        addBasemapOverlay(instance, 'events-halo');
        instance.on('click', 'events', (e) => {
          const id = e.features?.[0]?.properties?.id;
          if (typeof id === 'string') callbacks.current.onSelect(id);
        });
        instance.on('mouseenter', 'events', () => {
          instance.getCanvas().style.cursor = 'pointer';
        });
        instance.on('mouseleave', 'events', () => {
          instance.getCanvas().style.cursor = '';
        });
        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      label.current?.remove();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // New data from the API.
  useEffect(() => {
    if (!ready || !map.current) return;
    (map.current.getSource('events') as GeoJSONSource | undefined)?.setData(toMapData(data));
  }, [ready, data]);

  // Black label next to the highlighted event.
  useEffect(() => {
    const instance = map.current;
    const marker = label.current;
    if (!ready || !instance || !marker) return;
    const feature = data?.features.find((f) => f.id === highlightId);
    if (feature?.geometry.type !== 'Point') {
      marker.remove();
      return;
    }
    const { label: title, place } = describeEvent(feature.properties);
    const element = marker.getElement();
    element.replaceChildren();
    const text = document.createElement('span');
    text.className = 'map-label-text';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const small = document.createElement('small');
    small.textContent = place;
    text.append(strong, small);
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('viewBox', '0 0 24 24');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = '<path d="M7 17L17 7M8 7h9v9"/>';
    element.append(text, arrow);
    element.setAttribute('aria-label', `Ouvrir la vue détaillée : ${title}`);
    marker.setLngLat(feature.geometry.coordinates).addTo(instance);
  }, [ready, data, highlightId]);

  // Ring around the highlighted event.
  useEffect(() => {
    if (!ready || !map.current?.getLayer('events-selected')) return;
    map.current.setFilter('events-selected', ['==', ['get', 'id'], highlightId ?? '']);
  }, [ready, highlightId]);

  // On first load, turn the globe toward the highlighted event, without zooming.
  const centered = useRef(false);
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || centered.current) return;
    const feature = data?.features.find((f) => f.id === highlightId);
    if (feature?.geometry.type !== 'Point') return;
    centered.current = true;
    const [lon, lat] = feature.geometry.coordinates;
    instance.easeTo({ center: [lon, Math.max(-35, Math.min(35, lat))], duration: 1800 });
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

  function toggleProjection() {
    const next = projection === 'globe' ? 'mercator' : 'globe';
    map.current?.setProjection({ type: next });
    setProjection(next);
  }

  return (
    <>
      <section ref={container} className="map" aria-label="Carte des événements" />
      <div className="map-controls">
        <div className="map-controls-row">
          <button
            type="button"
            className="round"
            aria-pressed={projection === 'globe'}
            aria-label="Vue globe"
            title="Vue globe"
            onClick={() => projection !== 'globe' && toggleProjection()}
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
            className="round"
            aria-pressed={projection === 'mercator'}
            aria-label="Vue carte plate"
            title="Vue carte plate"
            onClick={() => projection !== 'mercator' && toggleProjection()}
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
        </div>
        <div className="map-controls-col">
          <button
            type="button"
            className="round light"
            aria-label="Zoomer"
            onClick={() => map.current?.zoomIn()}
          >
            +
          </button>
          <button
            type="button"
            className="round light"
            aria-label="Dézoomer"
            onClick={() => map.current?.zoomOut()}
          >
            −
          </button>
          <button
            type="button"
            className="round"
            aria-label="Revenir à la vue d’ensemble"
            title="Vue d’ensemble"
            onClick={() => map.current?.flyTo({ ...home(), pitch: 0, bearing: 0, duration: 1400 })}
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
