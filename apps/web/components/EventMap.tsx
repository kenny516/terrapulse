'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import type { EventFeatureCollection } from 'terrapulse';
import { SEVERITY } from '@/lib/hazards';

/** NASA GIBS Blue Marble imagery: free, no key, served as standard web map tiles. */
const STYLE: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sources: {
    imagery: {
      type: 'raster',
      tiles: [
        'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
      ],
      tileSize: 256,
      maxzoom: 8,
      attribution: 'Imagerie NASA GIBS — Blue Marble',
    },
  },
  layers: [{ id: 'imagery', type: 'raster', source: 'imagery' }],
};

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

function toMapData(data: EventFeatureCollection | null): FeatureCollection {
  if (!data) return EMPTY;
  return {
    type: 'FeatureCollection',
    features: data.features.map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: { id: f.id, severity: f.properties.severity.level, title: f.properties.title },
    })),
  };
}

interface Props {
  data: EventFeatureCollection | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function EventMap({ data, selectedId, onSelect }: Props) {
  const container = useRef<HTMLElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const ready = useRef(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const latest = useRef({ data, selectedId });
  latest.current = { data, selectedId };

  useEffect(() => {
    let cancelled = false;
    import('maplibre-gl').then(({ Map: MapLibre }) => {
      if (cancelled || !container.current) return;
      const instance = new MapLibre({
        container: container.current,
        style: STYLE,
        center: [40, 5],
        zoom: 1.6,
        attributionControl: { compact: true },
      });
      map.current = instance;

      instance.on('load', () => {
        instance.addSource('events', { type: 'geojson', data: toMapData(latest.current.data) });
        instance.addLayer({
          id: 'selected-ring',
          type: 'circle',
          source: 'events',
          filter: ['==', ['get', 'id'], latest.current.selectedId ?? ''],
          paint: {
            'circle-radius': 18,
            'circle-color': 'rgba(0,0,0,0)',
            'circle-stroke-width': 3,
            'circle-stroke-color': '#000000',
          },
        });
        instance.addLayer({
          id: 'events',
          type: 'circle',
          source: 'events',
          paint: {
            'circle-radius': ['match', ['get', 'severity'], 'high', 9, 'moderate', 7, 5],
            'circle-color': [
              'match',
              ['get', 'severity'],
              'high',
              SEVERITY.high.color,
              'moderate',
              SEVERITY.moderate.color,
              SEVERITY.low.color,
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#FFFFFF',
          },
        });
        instance.on('click', 'events', (e) => {
          const id = e.features?.[0]?.properties?.id;
          if (typeof id === 'string') onSelectRef.current(id);
        });
        instance.on('mouseenter', 'events', () => {
          instance.getCanvas().style.cursor = 'pointer';
        });
        instance.on('mouseleave', 'events', () => {
          instance.getCanvas().style.cursor = '';
        });
        ready.current = true;
      });
    });
    return () => {
      cancelled = true;
      ready.current = false;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready.current || !map.current) return;
    (map.current.getSource('events') as GeoJSONSource | undefined)?.setData(toMapData(data));
  }, [data]);

  useEffect(() => {
    const instance = map.current;
    if (!ready.current || !instance) return;
    instance.setFilter('selected-ring', ['==', ['get', 'id'], selectedId ?? '']);
    // Fly only when the selection changes, not when the data refreshes.
    const feature = latest.current.data?.features.find((f) => f.id === selectedId);
    if (feature?.geometry.type === 'Point') {
      instance.flyTo({
        center: feature.geometry.coordinates,
        zoom: 4.5,
        pitch: 30,
        duration: 1800,
      });
    } else if (!selectedId) {
      instance.flyTo({ center: [40, 5], zoom: 1.6, pitch: 0, duration: 1500 });
    }
  }, [selectedId]);

  return <section ref={container} className="map" aria-label="Carte des événements" />;
}
