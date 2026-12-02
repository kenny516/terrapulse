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
import type { Footprint, HazardEvent } from 'terrapulse';
import { addBasemapOverlay, OVERLAY_LAYERS } from '@/lib/basemap';
import {
  EMPTY,
  type ExposedPlace,
  exposedPlaces,
  footprintBounds,
  footprintSources,
  observedLine,
  partOfLine,
  positionAt,
  type Timeline,
} from '@/lib/footprint-view';
import { SEVERITY } from '@/lib/hazards';
import { ILLUSTRATION_ANCHOR, illustrationMarkup } from '@/lib/illustrations';
import { BLUE_MARBLE, dailyImagery } from '@/lib/imagery';
import { loadMapLibre } from '@/lib/maplibre';

/** Layers the user can turn on and off in the "Couches" panel. */
export interface LayerState {
  daily: boolean;
  overlay: boolean;
  track: boolean;
  cone: boolean;
  wind: boolean;
  intensity: boolean;
  areas: boolean;
  places: boolean;
  illustration: boolean;
}

/** Relief tiles: Terrain Tiles on AWS Open Data (Mapzen / Linux Foundation), no key. */
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const NARROW = 760;
const isNarrow = () => typeof window !== 'undefined' && window.innerWidth <= NARROW;

/** Room taken by the panels around the map, so framing keeps the event visible. */
function framePadding() {
  if (isNarrow()) return { top: 80, bottom: 390, left: 24, right: 70 };
  return { top: 110, bottom: 130, left: 300, right: 500 };
}

const LAYER_GROUPS: Record<keyof LayerState, string[]> = {
  daily: ['daily'],
  overlay: OVERLAY_LAYERS,
  track: ['fp-observed', 'fp-progress', 'fp-forecast', 'fp-positions', 'fp-position-labels'],
  cone: ['fp-cone-fill', 'fp-cone-line'],
  wind: ['fp-wind-fill', 'fp-wind-line'],
  intensity: ['fp-intensity-fill', 'fp-intensity-line'],
  areas: ['fp-areas-fill', 'fp-areas-line'],
  places: ['fp-places-ring'],
  illustration: [],
};

interface Props {
  event: HazardEvent;
  footprint: Footprint | null;
  timeline: Timeline | null;
  /** Time shown by the player (ms); null shows the latest analysis. */
  playTime: number | null;
  layers: LayerState;
  terrain: boolean;
  imageryDate: string;
  /** Increments when the user asks to recenter. */
  recenterKey: number;
  onPlaces: (places: ExposedPlace[]) => void;
  onMap: (map: MapLibreMap | null) => void;
}

/** Zoomed map around one event, with what the source publishes around it. */
export function EventDetailMap({
  event,
  footprint,
  timeline,
  playTime,
  layers,
  terrain,
  imageryDate,
  recenterKey,
  onPlaces,
  onMap,
}: Props) {
  const container = useRef<HTMLElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const illustration = useRef<MapLibreMarker | null>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef({ layers, onPlaces, onMap, footprint });
  latest.current = { layers, onPlaces, onMap, footprint };
  const anchor = anchorOf(event);
  const [lon, lat] = anchor;
  const color = SEVERITY[event.severity.level].color;

  // Map, once per event.
  useEffect(() => {
    let cancelled = false;
    loadMapLibre().then(({ Map: MapLibre, Marker, ScaleControl }) => {
      if (cancelled || !container.current) return;
      const style: StyleSpecification = {
        version: 8,
        projection: { type: 'globe' },
        sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.3, 4, 0] },
        sources: {
          'blue-marble': { type: 'raster', ...BLUE_MARBLE },
          daily: { type: 'raster', ...dailyImagery(imageryDate) },
          'fp-cone': { type: 'geojson', data: EMPTY },
          'fp-wind': { type: 'geojson', data: EMPTY },
          'fp-intensity': { type: 'geojson', data: EMPTY },
          'fp-areas': { type: 'geojson', data: EMPTY },
          'fp-observed': { type: 'geojson', data: EMPTY },
          'fp-progress': { type: 'geojson', data: EMPTY },
          'fp-forecast': { type: 'geojson', data: EMPTY },
          'fp-positions': { type: 'geojson', data: EMPTY },
          'fp-places': { type: 'geojson', data: EMPTY },
        },
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#0B2545' } },
          { id: 'blue-marble', type: 'raster', source: 'blue-marble' },
          {
            id: 'daily',
            type: 'raster',
            source: 'daily',
            layout: { visibility: latest.current.layers.daily ? 'visible' : 'none' },
          },
          {
            id: 'fp-areas-fill',
            type: 'fill',
            source: 'fp-areas',
            paint: { 'fill-color': color, 'fill-opacity': 0 },
          },
          {
            id: 'fp-areas-line',
            type: 'line',
            source: 'fp-areas',
            paint: { 'line-color': color, 'line-width': 2, 'line-opacity': 0.9 },
          },
          {
            id: 'fp-intensity-fill',
            type: 'fill',
            source: 'fp-intensity',
            paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0 },
          },
          {
            id: 'fp-intensity-line',
            type: 'line',
            source: 'fp-intensity',
            paint: { 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-opacity': 0 },
          },
          {
            id: 'fp-wind-fill',
            type: 'fill',
            source: 'fp-wind',
            paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0 },
          },
          {
            id: 'fp-wind-line',
            type: 'line',
            source: 'fp-wind',
            paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-opacity': 0 },
          },
          {
            id: 'fp-cone-fill',
            type: 'fill',
            source: 'fp-cone',
            paint: { 'fill-color': '#FFFFFF', 'fill-opacity': 0.14 },
          },
          {
            id: 'fp-cone-line',
            type: 'line',
            source: 'fp-cone',
            paint: {
              'line-color': '#FFFFFF',
              'line-opacity': 0.7,
              'line-width': 2,
              'line-dasharray': [3, 4],
            },
          },
          {
            id: 'fp-observed',
            type: 'line',
            source: 'fp-observed',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#FFFFFF', 'line-width': 4 },
          },
          {
            id: 'fp-forecast',
            type: 'line',
            source: 'fp-forecast',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#FFFFFF', 'line-width': 4, 'line-dasharray': [0.1, 3.5] },
          },
          {
            id: 'fp-progress',
            type: 'line',
            source: 'fp-progress',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': color, 'line-width': 5 },
          },
          {
            id: 'fp-positions',
            type: 'circle',
            source: 'fp-positions',
            paint: {
              'circle-radius': 5,
              'circle-color': ['case', ['get', 'forecast'], '#000000', '#FFFFFF'],
              'circle-stroke-color': ['case', ['get', 'forecast'], '#FFFFFF', 'rgba(0, 0, 0, 0.3)'],
              'circle-stroke-width': ['case', ['get', 'forecast'], 2.5, 1.5],
            },
          },
          {
            id: 'fp-places-ring',
            type: 'circle',
            source: 'fp-places',
            paint: {
              'circle-radius': 11,
              'circle-color': 'rgba(0, 0, 0, 0)',
              'circle-stroke-color': ['get', 'color'],
              'circle-stroke-width': 3,
            },
          },
        ],
      };

      const narrow = isNarrow();
      const instance = new MapLibre({
        container: container.current,
        style,
        center: [lon, lat],
        zoom: narrow ? 1.2 : 2,
        maxZoom: 11,
        attributionControl: { compact: true },
      });
      instance.addControl(new ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');
      map.current = instance;
      latest.current.onMap(instance);

      // Animated illustration of the hazard, at the event (or the cyclone's position).
      const element = document.createElement('div');
      element.className = `illu illu-${event.hazard}`;
      element.style.setProperty('--c', color);
      element.setAttribute('aria-hidden', 'true');
      element.innerHTML = illustrationMarkup(event.hazard, lat);
      illustration.current = new Marker({
        element,
        anchor: ILLUSTRATION_ANCHOR[event.hazard],
        opacityWhenCovered: '0',
      })
        .setLngLat([lon, lat])
        .addTo(instance);

      instance.once('style.load', () => {
        // Names and borders under the event layers; then the position labels, which need fonts.
        addBasemapOverlay(instance, 'fp-areas-fill').then((added) => {
          if (!added || !map.current) return;
          instance.addLayer({
            id: 'fp-position-labels',
            type: 'symbol',
            source: 'fp-positions',
            filter: ['!=', ['get', 'label'], ''],
            layout: {
              'text-field': ['get', 'label'],
              'text-font': ['Noto Sans Regular'],
              'text-size': 13,
              'text-offset': [0.9, 0],
              'text-anchor': 'left',
              'text-optional': true,
            },
            paint: {
              'text-color': '#FFFFFF',
              'text-halo-color': 'rgba(0, 0, 0, 0.6)',
              'text-halo-width': 1.4,
            },
          });
          applyLayers(instance, latest.current.layers);
        });
        applyLayers(instance, latest.current.layers);
        setReady(true);
        // Fly in from the globe to the event; the footprint refines the framing when it arrives.
        instance.flyTo({
          center: [lon, lat],
          zoom: narrow ? 4.2 : 5,
          duration: 2400,
          essential: true,
        });
      });
    });
    return () => {
      cancelled = true;
      illustration.current?.remove();
      map.current?.remove();
      map.current = null;
      latest.current.onMap(null);
      setReady(false);
    };
  }, [event.hazard, lon, lat, color, imageryDate]);

  // Footprint: draw it, reveal the zones from the strongest outward, frame the map.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    const sources = footprintSources(footprint);
    const set = (id: string, data: FeatureCollection) =>
      (instance.getSource(id) as GeoJSONSource | undefined)?.setData(data);
    set('fp-cone', sources.cone);
    set('fp-wind', withOrder(sources.wind));
    set('fp-intensity', withOrder(sources.intensity));
    set('fp-areas', sources.areas);
    set('fp-forecast', sources.forecast);
    set('fp-positions', sources.positions);
    if (!footprint) return;

    const bounds = footprintBounds(footprint, [lon, lat]);
    if (bounds) {
      instance.fitBounds(bounds, {
        padding: framePadding(),
        maxZoom: 7,
        duration: 2000,
        essential: true,
      });
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const line = observedLine(footprint);
    const zones = Math.max(sources.wind.features.length, sources.intensity.features.length);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = still ? Number.POSITIVE_INFINITY : Math.max(0, (now - start) / 1000);
      // Track: drawn from its first position in 1.6 s.
      const drawn = partOfLine(line, t / 1.6);
      set('fp-observed', {
        type: 'FeatureCollection',
        features:
          line.length >= 2
            ? [
                {
                  type: 'Feature',
                  geometry: { type: 'LineString', coordinates: drawn },
                  properties: {},
                },
              ]
            : [],
      });
      // Zones: one more every 0.35 s, strongest first, like a wave spreading.
      const shown = Math.min(zones, Math.floor(t / 0.35) + 1);
      const visible: ExpressionSpecification = ['<', ['get', 'order'], shown];
      instance.setPaintProperty('fp-wind-fill', 'fill-opacity', ['case', visible, 0.16, 0]);
      instance.setPaintProperty('fp-wind-line', 'line-opacity', ['case', visible, 0.95, 0]);
      instance.setPaintProperty('fp-intensity-fill', 'fill-opacity', ['case', visible, 0.22, 0]);
      instance.setPaintProperty('fp-intensity-line', 'line-opacity', ['case', visible, 0.8, 0]);
      instance.setPaintProperty('fp-areas-fill', 'fill-opacity', Math.min(0.28, t * 0.2));
      if (t < 1.6 || shown < zones) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [ready, footprint, lon, lat]);

  // Exposed places: places of the base map inside the zones, once the tiles are there.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || !footprint) return;
    let last = 0;
    const compute = () => {
      if (Date.now() - last < 2500 || !instance.getSource('basemap')) return;
      last = Date.now();
      const raw = instance.querySourceFeatures('basemap', { sourceLayer: 'place' });
      const places = raw.flatMap((f) => {
        const p = f.properties ?? {};
        if (!['city', 'town'].includes(p.class) || f.geometry.type !== 'Point') return [];
        const [plon = 0, plat = 0] = f.geometry.coordinates;
        const name = p['name:fr'] ?? p.name_en ?? p.name;
        return typeof name === 'string'
          ? [{ name, lon: plon, lat: plat, rank: Number(p.rank ?? 99) }]
          : [];
      });
      const exposed = exposedPlaces(footprint, event.hazard, places, Date.now());
      (instance.getSource('fp-places') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: exposed.map((p) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
          properties: { color: p.color },
        })),
      });
      latest.current.onPlaces(exposed);
    };
    instance.on('idle', compute);
    return () => {
      instance.off('idle', compute);
    };
  }, [ready, footprint, event.hazard]);

  // Player: the cyclone moves along its track; the path covered so far is highlighted.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || !illustration.current) return;
    if (!timeline) {
      illustration.current.setLngLat([lon, lat]);
      return;
    }
    const time = playTime ?? timeline.now;
    illustration.current.setLngLat(positionAt(timeline, time));
    const covered = timeline.positions
      .filter((p) => Date.parse(p.time) <= time)
      .map((p) => [p.lon, p.lat] as [number, number]);
    covered.push(positionAt(timeline, time));
    (instance.getSource('fp-progress') as GeoJSONSource | undefined)?.setData(
      playTime === null || covered.length < 2
        ? EMPTY
        : {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'LineString', coordinates: covered },
                properties: {},
              },
            ],
          },
    );
  }, [ready, timeline, playTime, lon, lat]);

  // "Couches" panel.
  useEffect(() => {
    if (ready && map.current) applyLayers(map.current, layers);
    const element = illustration.current?.getElement();
    if (element) element.style.visibility = layers.illustration ? 'visible' : 'hidden';
  }, [ready, layers]);

  // 3D relief.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    if (terrain) {
      if (!instance.getSource('terrain')) {
        instance.addSource('terrain', {
          type: 'raster-dem',
          tiles: [TERRAIN_TILES],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 12,
          attribution: 'Relief : Terrain Tiles (AWS Open Data)',
        });
      }
      instance.setProjection({ type: 'mercator' });
      instance.setTerrain({ source: 'terrain', exaggeration: 1.6 });
      instance.easeTo({ pitch: 60, duration: 1200 });
    } else if (instance.getTerrain()) {
      instance.setTerrain(null);
      instance.setProjection({ type: 'globe' });
      instance.easeTo({ pitch: 0, duration: 1000 });
    }
  }, [ready, terrain]);

  // Recenter on the event and its footprint.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || recenterKey === 0) return;
    const bounds = footprintBounds(latest.current.footprint, [lon, lat]);
    if (bounds) {
      instance.fitBounds(bounds, {
        padding: framePadding(),
        maxZoom: 7,
        bearing: 0,
        duration: 1400,
      });
    } else {
      instance.flyTo({ center: [lon, lat], zoom: 5.5, bearing: 0, duration: 1400 });
    }
  }, [ready, recenterKey, lon, lat]);

  return <section ref={container} className="map" aria-label="Carte de l’événement" />;
}

/** Position of an event on the map. */
export function anchorOf(event: HazardEvent): [number, number] {
  const g = event.geometry;
  const point =
    g.type === 'Point'
      ? g.coordinates
      : g.type === 'LineString'
        ? g.coordinates[0]
        : g.coordinates[0]?.[0];
  return [point?.[0] ?? 0, point?.[1] ?? 0];
}

/** Adds an `order` property: 0 for the strongest zone, so it is revealed first. */
function withOrder(data: FeatureCollection): FeatureCollection {
  const count = data.features.length;
  return {
    ...data,
    features: data.features.map((f, i) => ({
      ...f,
      properties: { ...f.properties, order: count - 1 - i },
    })),
  };
}

function applyLayers(map: MapLibreMap, layers: LayerState) {
  for (const [key, ids] of Object.entries(LAYER_GROUPS) as [keyof LayerState, string[]][]) {
    for (const id of ids) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', layers[key] ? 'visible' : 'none');
      }
    }
  }
}
