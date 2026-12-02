'use client';

import type { Map as MapLibreMap } from 'maplibre-gl';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Footprint, HazardEvent } from 'terrapulse';
import {
  type ExposedPlace,
  formatDay,
  formatDayTime,
  hoursAfter,
  intensityColor,
  intensityEffect,
  roman,
  type Timeline,
  timelineOf,
  windColor,
} from '@/lib/footprint-view';
import {
  countryName,
  describeEvent,
  HAZARD_NAME,
  keyFigures,
  SEVERITY,
  SOURCE_NAME,
  severityScale,
  shortAgo,
} from '@/lib/hazards';
import { anchorOf, EventDetailMap, type LayerState } from './EventDetailMap';
import { GlobeLoader } from './GlobeLoader';

const coord = new Intl.NumberFormat('fr', { maximumFractionDigits: 2 });
const PLAY_SECONDS = 9;

function Icon({ d, size = 18, stroke = 1.6 }: { d: string; size?: number; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICON = {
  back: 'M15 18l-6-6 6-6',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  close: 'M6 6l12 12M18 6L6 18',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  recenter: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v4M12 18v4M2 12h4M18 12h4',
};

type Tab = 'summary' | 'images' | 'sources';
type FootprintState = { status: 'loading' } | { status: 'done'; footprint: Footprint | null };

interface Props {
  event: HazardEvent;
  /** Reference time from the server, so server and browser render the same text. */
  now: number;
  imageryDate: string;
}

export function EventView({ event, now, imageryDate }: Props) {
  const [footprintState, setFootprintState] = useState<FootprintState>({ status: 'loading' });
  const footprint = footprintState.status === 'done' ? footprintState.footprint : null;
  const [places, setPlaces] = useState<ExposedPlace[]>([]);
  const [tab, setTab] = useState<Tab>('summary');
  const [layersOpen, setLayersOpen] = useState(false);
  const [terrain, setTerrain] = useState(false);
  const [recenterKey, setRecenterKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [layers, setLayers] = useState<LayerState>({
    daily: false,
    overlay: true,
    track: true,
    cone: true,
    wind: true,
    intensity: true,
    areas: true,
    places: true,
    illustration: true,
  });
  const map = useRef<MapLibreMap | null>(null);
  const [playTime, setPlayTime] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const severity = SEVERITY[event.severity.level];
  const { label, place } = describeEvent(event);
  const [lon, lat] = anchorOf(event);
  const timeline = useMemo(() => timelineOf(footprint), [footprint]);

  useEffect(() => {
    let cancelled = false;
    setFootprintState({ status: 'loading' });
    const episode = event.metrics?.episode;
    const query = episode === undefined ? '' : `?episode=${episode}`;
    fetch(`/api/events/${encodeURIComponent(event.id)}/footprint${query}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ footprint: Footprint | null }>) : null))
      .then((body) => {
        if (!cancelled) setFootprintState({ status: 'done', footprint: body?.footprint ?? null });
      })
      .catch(() => {
        if (!cancelled) setFootprintState({ status: 'done', footprint: null });
      });
    return () => {
      cancelled = true;
    };
  }, [event.id, event.metrics?.episode]);

  // Player: moves the time from the first position to the last forecast in a few seconds.
  useEffect(() => {
    if (!playing || !timeline) return;
    const span = timeline.end - timeline.start;
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const step = (span * (now - previous)) / (PLAY_SECONDS * 1000);
      previous = now;
      setPlayTime((current) => Math.min(timeline.end, (current ?? timeline.start) + step));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, timeline]);

  useEffect(() => {
    if (playing && timeline && playTime !== null && playTime >= timeline.end) setPlaying(false);
  }, [playing, timeline, playTime]);

  function togglePlay() {
    if (!timeline) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (playTime === null || playTime >= timeline.end) setPlayTime(timeline.start);
    setPlaying(true);
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const scale = severityScale(event);
  const subtitle = [
    event.hazard === 'tropical-cyclone' && scale.title.startsWith('Catégorie')
      ? scale.title.replace(' sur 5', '')
      : event.hazard === 'earthquake'
        ? scale.title
        : null,
    `mis à jour il y a ${shortAgo(event.updatedAt, now)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const tiles = summaryTiles(event, footprint);
  const layerOptions = layerChoices(event, footprint, imageryDate);
  const legend = legendItems(footprint);

  const layersPanel = (
    <aside
      className="zoom-layers"
      aria-label="Couches de la carte"
      data-open={layersOpen}
      id="zoom-layers"
    >
      <div className="zoom-layers-title">Couches</div>
      {layerOptions.map((option) => {
        const on = option.key === 'terrain' ? terrain : layers[option.key];
        return (
          <button
            key={option.key}
            type="button"
            className="toggle"
            aria-pressed={on}
            onClick={() =>
              option.key === 'terrain'
                ? setTerrain((v) => !v)
                : setLayers((l) => ({ ...l, [option.key]: !l[option.key as keyof LayerState] }))
            }
          >
            {option.label}
            <span className="toggle-track" aria-hidden="true">
              <span className="toggle-knob" />
            </span>
          </button>
        );
      })}
      {legend.length > 0 && (
        <>
          <div className="zoom-layers-sep" />
          <div className="zoom-legend-title">Légende</div>
          <ul className="zoom-legend">
            {legend.map((item) => (
              <li key={item.label} className="zoom-legend-item">
                <span
                  className={`swatch ${item.kind}`}
                  style={
                    item.kind === 'fill' || item.kind === 'line'
                      ? { background: item.color }
                      : undefined
                  }
                />
                {item.label}
              </li>
            ))}
          </ul>
        </>
      )}
      {footprintState.status === 'loading' && (
        <p className="zoom-layers-note">
          <span className="loading-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          Zones et trajectoire en cours de chargement
        </p>
      )}
    </aside>
  );

  return (
    <div className="zoom-view">
      <EventDetailMap
        event={event}
        footprint={footprint}
        timeline={timeline}
        playTime={playTime}
        layers={layers}
        terrain={terrain}
        imageryDate={imageryDate}
        recenterKey={recenterKey}
        onPlaces={setPlaces}
        onMap={(m) => {
          map.current = m;
        }}
      />
      {timeline && (
        <Player
          timeline={timeline}
          color={severity.color}
          playTime={playTime}
          playing={playing}
          onToggle={togglePlay}
          onSeek={(time) => {
            setPlaying(false);
            setPlayTime(time);
          }}
        />
      )}

      <header className="zoom-top">
        <Link href="/" className="zoom-back zoom-top-item">
          <Icon d={ICON.back} stroke={1.8} />
          Globe
        </Link>
        <nav aria-label="Fil d’Ariane" className="zoom-crumbs zoom-top-item">
          <span className="muted">Monde</span>
          <span className="muted">›</span>
          <span className="muted">{HAZARD_NAME[event.hazard]}</span>
          <span className="muted">›</span>
          <span className="current">{place || label}</span>
        </nav>
        <span className="zoom-title-mobile zoom-top-item">{place || label}</span>
        <button
          type="button"
          className="round zoom-layers-button zoom-top-item"
          aria-label="Couches de la carte"
          aria-expanded={layersOpen}
          aria-controls="zoom-layers"
          onClick={() => setLayersOpen((v) => !v)}
        >
          <Icon d={ICON.layers} />
        </button>
        <div className="zoom-spacer" />
        <nav className="zoom-nav zoom-top-item" aria-label="Navigation principale">
          <Link href="/" className="zoom-nav-link" aria-current="page">
            Carte
          </Link>
          <Link href="/evenements" className="zoom-nav-link">
            Événements
          </Link>
          <Link href="/sources" className="zoom-nav-link">
            Sources
          </Link>
        </nav>
        <span className="round lang zoom-lang zoom-top-item" title="Langue : français">
          FR
        </span>
      </header>

      {layersPanel}

      <div className="zoom-controls">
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
          className="round three-d"
          aria-pressed={terrain}
          aria-label="Incliner la vue en 3D avec le relief"
          title="Relief 3D"
          onClick={() => setTerrain((v) => !v)}
        >
          3D
        </button>
        <button
          type="button"
          className="round dark"
          aria-label="Recentrer sur l’événement"
          title="Recentrer"
          onClick={() => setRecenterKey((k) => k + 1)}
        >
          <Icon d={ICON.recenter} />
        </button>
      </div>

      <Link href="/" className="zoom-minimap" aria-label="Revenir à la vue globe">
        <span className="zoom-minimap-globe">
          <GlobeLoader
            size={92}
            center={[lon, lat]}
            pings={[{ lon, lat, color: severity.color }]}
            className="minimap-globe"
          />
        </span>
        <span>Vue globe</span>
      </Link>

      <section className="zoom-panel" aria-label="Détail de l’événement">
        <span className="sheet-handle" aria-hidden="true" />
        <div className="zoom-panel-head">
          <span className="sev solid zoom-sev" data-level={event.severity.level}>
            <span className="dot" />
            {severity.label}
          </span>
          <span className="zoom-kind">
            {HAZARD_NAME[event.hazard]}
            <span className="mobile-inline">
              {event.hazard === 'tropical-cyclone' && scale.title.startsWith('Catégorie')
                ? ` · ${scale.title.replace(' sur 5', '').toLowerCase()}`
                : ''}
            </span>
          </span>
          <button
            type="button"
            className="round small outline"
            aria-label="Partager : copier le lien"
            title={copied ? 'Lien copié' : 'Partager'}
            onClick={share}
          >
            <Icon d={ICON.share} size={16} />
          </button>
          <Link href="/" className="round small outline" aria-label="Fermer et revenir au globe">
            <Icon d={ICON.close} size={16} stroke={1.8} />
          </Link>
        </div>
        <p className="copied" role="status">
          {copied ? 'Lien copié dans le presse-papiers' : ''}
        </p>
        <div>
          <h1>{place || label}</h1>
          <p className="zoom-sub">
            {place ? `${label} · ` : ''}
            {subtitle}
          </p>
        </div>

        <div className="zoom-tabs" role="tablist" aria-label="Contenu du panneau">
          {(
            [
              ['summary', 'Résumé'],
              ['images', 'Images'],
              ['sources', 'Sources'],
            ] as const
          ).map(([id, text]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => setTab(id)}
            >
              {text}
            </button>
          ))}
        </div>

        <div
          className="zoom-tab-panel"
          role="tabpanel"
          id="panel-summary"
          aria-labelledby="tab-summary"
          hidden={tab !== 'summary'}
        >
          <div className="zoom-tiles">
            {tiles.map((t) => (
              <div key={t.label} className="tile">
                <span>{t.label}</span>
                <strong className={t.value.length > 10 ? 'long' : undefined}>{t.value}</strong>
              </div>
            ))}
          </div>
          <HighlightCard event={event} footprint={footprintState} lon={lon} lat={lat} />
          {places.length > 0 && (
            <div className="zoom-places">
              <span className="zoom-places-title">Villes exposées</span>
              {places.slice(0, 5).map((p) => (
                <div key={p.name} className="zoom-place">
                  <span className="zoom-place-name">{p.name}</span>
                  {p.when && <span className="zoom-place-when">{p.when}</span>}
                  <span className="zoom-place-zone" style={{ background: p.color }}>
                    {p.zone}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="zoom-tab-panel"
          role="tabpanel"
          id="panel-images"
          aria-labelledby="tab-images"
          hidden={tab !== 'images'}
        >
          <div className="zoom-imagery">
            <button
              type="button"
              aria-pressed={!layers.daily}
              onClick={() => setLayers((l) => ({ ...l, daily: false }))}
            >
              <strong>Blue Marble</strong>
              <span className="zoom-imagery-text">
                Composition sans nuages, relief et fonds marins
              </span>
            </button>
            <button
              type="button"
              aria-pressed={layers.daily}
              onClick={() => setLayers((l) => ({ ...l, daily: true }))}
            >
              <strong>Image du {formatDay(`${imageryDate}T12:00:00Z`)}</strong>
              <span className="zoom-imagery-text">
                Vraies couleurs, avec les nuages du jour (VIIRS)
              </span>
            </button>
          </div>
          <p className="zoom-note">
            Imagerie NASA GIBS. L’image du jour montre l’état réel du ciel : utile pour voir la
            structure d’un cyclone ou la fumée d’un feu.
          </p>
        </div>

        <div
          className="zoom-tab-panel"
          role="tabpanel"
          id="panel-sources"
          aria-labelledby="tab-sources"
          hidden={tab !== 'sources'}
        >
          <ul className="zoom-sources">
            {event.sources.map((s) => (
              <li key={`${s.source}-${s.sourceEventId}`} className="zoom-source">
                <strong>{SOURCE_NAME[s.source] ?? s.source}</strong>
                <span className="zoom-source-note">{s.attribution}</span>
                {s.url && (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    Fiche officielle ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
          <dl className="zoom-facts">
            <div>
              <dt>Début</dt>
              <dd>{formatDayTime(event.startedAt)}</dd>
            </div>
            <div>
              <dt>Mise à jour</dt>
              <dd>{formatDayTime(event.updatedAt)}</dd>
            </div>
            <div>
              <dt>Position</dt>
              <dd>
                {coord.format(lat)}°, {coord.format(lon)}°
              </dd>
            </div>
            <div>
              <dt>Gravité</dt>
              <dd>
                {severity.label}
                {event.severity.basis === 'usgs-pager' && ' (alerte d’impact USGS)'}
                {event.severity.basis === 'gdacs-alert' && ' (niveau d’alerte GDACS)'}
                {event.severity.basis === 'magnitude' && ' (selon la magnitude)'}
              </dd>
            </div>
          </dl>
          <p className="zoom-note">
            Données brutes : <a href={`/api/events/${encodeURIComponent(event.id)}`}>événement</a>
            {' · '}
            <a href={`/api/events/${encodeURIComponent(event.id)}/footprint`}>
              zones et trajectoire
            </a>
          </p>
        </div>

        <p className="zoom-disclaimer">
          Sources : {event.sources.map((s) => SOURCE_NAME[s.source] ?? s.source).join(', ')}
          {footprint ? ', zones GDACS' : ''}, imagerie NASA. Données produites automatiquement :
          suivez les consignes des autorités.
        </p>
      </section>
    </div>
  );
}

/** Play button and timeline: first position, latest analysis, last forecast. */
function Player({
  timeline,
  color,
  playTime,
  playing,
  onToggle,
  onSeek,
}: {
  timeline: Timeline;
  color: string;
  playTime: number | null;
  playing: boolean;
  onToggle: () => void;
  onSeek: (time: number) => void;
}) {
  const span = timeline.end - timeline.start;
  const value = playTime ?? timeline.now;
  const percent = ((value - timeline.start) / span) * 100;
  const nowPercent = ((timeline.now - timeline.start) / span) * 100;
  const reference = new Date(timeline.now).toISOString();
  const last = timeline.positions[timeline.positions.length - 1];

  return (
    <div className="zoom-player">
      <button
        type="button"
        className="zoom-play"
        aria-label={playing ? 'Mettre en pause' : 'Lire la trajectoire'}
        onClick={onToggle}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={playing ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M7 4l13 8-13 8z'} />
        </svg>
      </button>
      <div className="zoom-timeline">
        <div className="zoom-track" style={{ ['--now' as string]: `${nowPercent}%` }}>
          <span className="zoom-track-done" />
          <span className="zoom-track-forecast" />
          <span
            className="zoom-track-knob"
            style={{ left: `${percent}%`, background: color }}
            aria-hidden="true"
          />
          <input
            type="range"
            min={timeline.start}
            max={timeline.end}
            step={600_000}
            value={value}
            aria-label="Moment affiché sur la trajectoire"
            aria-valuetext={formatDayTime(new Date(value).toISOString())}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
        </div>
        <div className="zoom-timeline-labels">
          <span>{formatDay(new Date(timeline.start).toISOString())}</span>
          <span className="current">
            {playTime === null
              ? `Analyse · ${formatDayTime(reference)}`
              : formatDayTime(new Date(value).toISOString())}
          </span>
          <span>
            {last?.forecast ? hoursAfter(last.time, reference) : formatDay(last?.time ?? reference)}
          </span>
        </div>
      </div>
    </div>
  );
}

function HighlightCard({
  event,
  footprint: state,
  lon,
  lat,
}: {
  event: HazardEvent;
  footprint: FootprintState;
  lon: number;
  lat: number;
}) {
  if (state.status === 'loading') {
    return (
      <div className="zoom-card loading" aria-hidden="true">
        <span className="sk sk-round" />
        <span className="grow">
          <span className="sk sk-line" />
          <span className="sk sk-title" />
        </span>
      </div>
    );
  }
  const footprint = state.footprint;
  const positions = footprint?.track?.positions ?? [];
  const forecast = positions.filter((p) => p.forecast);
  const lastForecast = forecast[forecast.length - 1];
  const strongest = footprint?.intensity?.[footprint.intensity.length - 1];

  let title: string;
  let main: string;
  let detail: string;
  if (lastForecast && footprint?.analysisTime) {
    title = 'Prévision de trajectoire';
    main = `Jusqu’au ${formatDayTime(lastForecast.time)}`;
    detail = `${forecast.length} position${forecast.length > 1 ? 's' : ''} prévue${forecast.length > 1 ? 's' : ''} · ${hoursAfter(lastForecast.time, footprint.analysisTime)} après l’analyse${footprint.cone ? ' · cône d’incertitude affiché' : ''}`;
  } else if (strongest) {
    title = 'Intensité maximale estimée';
    main = `${roman(strongest.mmi)} — ${intensityEffect(strongest.mmi)}`;
    detail = 'Échelle de Mercalli modifiée, estimation du GDACS';
  } else if (footprint?.areas?.length) {
    title = 'Zone touchée';
    main = footprint.areas[0]?.label ?? 'Contour publié';
    detail = 'Contour publié par le GDACS';
  } else {
    title = 'Position';
    main = `${coord.format(lat)}°, ${coord.format(lon)}°`;
    detail =
      event.hazard === 'earthquake' && !footprint
        ? 'Épicentre publié par la source · ondes illustratives'
        : 'La source ne publie pas de zone pour cet événement';
  }
  return (
    <div className="zoom-card">
      <span className="zoom-card-icon">
        <Icon d={ICON.pin} />
      </span>
      <span className="zoom-card-text">
        <span className="zoom-card-title">{title}</span>
        <span className="zoom-card-main">{main}</span>
        <span className="zoom-card-detail">{detail}</span>
      </span>
    </div>
  );
}

function summaryTiles(event: HazardEvent, footprint: Footprint | null) {
  const tiles = [...keyFigures(event.metrics)];
  const scale = severityScale(event);
  if (event.hazard === 'tropical-cyclone' && scale.title.startsWith('Catégorie')) {
    tiles.push({ label: 'Catégorie', value: scale.title.replace('Catégorie ', '') });
  }
  tiles.push({ label: 'Début', value: formatDay(event.startedAt) });
  if (footprint?.windZones?.length) {
    const strongest = footprint.windZones[footprint.windZones.length - 1];
    if (strongest) tiles.push({ label: 'Vents ≥', value: `${strongest.kmh} km/h` });
  }
  if (event.countries?.length) {
    tiles.push({ label: 'Pays', value: event.countries.slice(0, 2).map(countryName).join(', ') });
  }
  return tiles.slice(0, 4);
}

function layerChoices(event: HazardEvent, footprint: Footprint | null, imageryDate: string) {
  const options: { key: keyof LayerState | 'terrain'; label: string }[] = [
    { key: 'daily', label: `Image du ${formatDay(`${imageryDate}T12:00:00Z`)}` },
    { key: 'overlay', label: 'Frontières et noms' },
    { key: 'illustration', label: `Illustration ${HAZARD_NAME[event.hazard].toLowerCase()}` },
  ];
  if (footprint?.track) options.push({ key: 'track', label: 'Trajectoire et prévision' });
  if (footprint?.cone) options.push({ key: 'cone', label: 'Cône d’incertitude' });
  if (footprint?.windZones?.length) options.push({ key: 'wind', label: 'Zones de vent' });
  if (footprint?.intensity?.length)
    options.push({ key: 'intensity', label: 'Intensité ressentie' });
  if (footprint?.areas?.length) options.push({ key: 'areas', label: 'Zone touchée' });
  if (footprint?.windZones?.length || footprint?.intensity?.length || footprint?.areas?.length) {
    options.push({ key: 'places', label: 'Villes exposées' });
  }
  options.push({ key: 'terrain', label: 'Relief 3D' });
  return options;
}

function legendItems(footprint: Footprint | null) {
  const items: { label: string; color: string; kind: 'line' | 'dots' | 'cone' | 'fill' }[] = [];
  if (footprint?.track?.observed.length) {
    items.push({ label: 'Trajectoire observée', color: '#000000', kind: 'line' });
  }
  if (footprint?.track?.forecast.length) {
    items.push({ label: 'Prévision', color: '#000000', kind: 'dots' });
  }
  if (footprint?.cone)
    items.push({ label: 'Cône d’incertitude', color: 'transparent', kind: 'cone' });
  for (const z of footprint?.windZones ?? []) {
    items.push({ label: `Vents ≥ ${z.kmh} km/h`, color: windColor(z.kmh), kind: 'fill' });
  }
  const seen = new Set<string>();
  for (const i of [...(footprint?.intensity ?? [])].reverse()) {
    if (i.mmi < 4) continue;
    const label = `Intensité ${roman(i.mmi)}`;
    if (seen.has(label)) continue;
    seen.add(label);
    items.push({ label, color: intensityColor(i.mmi), kind: 'fill' });
  }
  if (footprint?.areas?.length) {
    items.push({ label: 'Zone touchée', color: SEVERITY.moderate.color, kind: 'fill' });
  }
  return items;
}
