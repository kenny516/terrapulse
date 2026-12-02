'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { BLUE_MARBLE, dailyImagery } from '@/lib/imagery';
import { loadMapLibre } from '@/lib/maplibre';

export type BaseLayer = 'blue-marble' | 'daily';

interface Props {
  center: [number, number];
  color: string;
  baseLayer: BaseLayer;
  /** Day of the true-color image, `YYYY-MM-DD`. */
  imageryDate: string;
  label: string;
}

/** Zoomed map around one event, with a pulsing marker. */
export function EventDetailMap({ center, color, baseLayer, imageryDate, label }: Props) {
  const container = useRef<HTMLElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const layerRef = useRef(baseLayer);
  layerRef.current = baseLayer;
  // Depend on the numbers, not on the array: a new array each render must not rebuild the map.
  const [lon, lat] = center;

  useEffect(() => {
    let cancelled = false;
    loadMapLibre().then(({ Map: MapLibre, Marker, NavigationControl }) => {
      if (cancelled || !container.current) return;
      const style: StyleSpecification = {
        version: 8,
        projection: { type: 'globe' },
        sources: {
          'blue-marble': { type: 'raster', ...BLUE_MARBLE },
          daily: { type: 'raster', ...dailyImagery(imageryDate) },
        },
        layers: [
          { id: 'blue-marble', type: 'raster', source: 'blue-marble' },
          {
            id: 'daily',
            type: 'raster',
            source: 'daily',
            layout: { visibility: layerRef.current === 'daily' ? 'visible' : 'none' },
          },
        ],
      };
      const instance = new MapLibre({
        container: container.current,
        style,
        center: [lon, lat],
        zoom: 2,
        attributionControl: { compact: true },
      });
      instance.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');

      const element = document.createElement('div');
      element.className = 'pulse-marker';
      element.style.setProperty('--marker', color);
      element.setAttribute('role', 'img');
      element.setAttribute('aria-label', label);
      new Marker({ element }).setLngLat([lon, lat]).addTo(instance);

      instance.on('load', () => {
        instance.flyTo({
          center: [lon, lat],
          zoom: 5.5,
          pitch: 35,
          duration: 2200,
          essential: false,
        });
      });
      map.current = instance;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, [lon, lat, color, imageryDate, label]);

  useEffect(() => {
    const instance = map.current;
    if (!instance?.getLayer('daily')) return;
    instance.setLayoutProperty('daily', 'visibility', baseLayer === 'daily' ? 'visible' : 'none');
  }, [baseLayer]);

  return <section ref={container} className="map" aria-label="Carte de l'événement" />;
}
