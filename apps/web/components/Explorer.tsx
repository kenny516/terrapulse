'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EventFeatureCollection, HazardType, SeverityLevel } from 'terrapulse';
import {
  countryName,
  describeEvent,
  FILTER_HAZARDS,
  hazardIcon,
  keyFigures,
  SEVERITY,
  SOURCE_NAME,
  severityScale,
  shortAgo,
  shortPlace,
  startLabel,
} from '@/lib/hazards';
import { EventMap } from './EventMap';
import { SiteHeader } from './SiteHeader';

const REFRESH_MS = 60_000;
const RANK: Record<SeverityLevel, number> = { low: 0, moderate: 1, high: 2 };
const HOUR = 3_600_000;

const PERIODS = [
  { id: '7d', ms: 7 * 24 * HOUR, text: '7 derniers jours', short: '7 j' },
  { id: '24h', ms: 24 * HOUR, text: 'dernières 24 h', short: '24 h' },
  { id: 'all', ms: Number.POSITIVE_INFINITY, text: 'en cours', short: 'Tout' },
] as const;
type PeriodId = (typeof PERIODS)[number]['id'];

type Feature = EventFeatureCollection['features'][number];

function Icon({ path, size = 20, stroke = 1.5 }: { path: string; size?: number; stroke?: number }) {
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
      <path d={path} />
    </svg>
  );
}

const bySeverity = (a: Feature, b: Feature) =>
  RANK[b.properties.severity.level] - RANK[a.properties.severity.level] ||
  Number(b.properties.status === 'ongoing') - Number(a.properties.status === 'ongoing') ||
  b.properties.updatedAt.localeCompare(a.properties.updatedAt);

const detailHref = (id: string) => `/evenements/${encodeURIComponent(id)}`;

/** What the first load is waiting for, by elapsed seconds (GDACS can take ~20 s). */
function waitingMessage(seconds: number) {
  if (seconds < 4) return 'Connexion aux sources officielles';
  if (seconds < 10) return 'Réception des séismes (USGS) et des alertes (GDACS)';
  return 'Le GDACS met parfois jusqu’à 20 s à répondre, merci de patienter';
}

const LOADING_SOURCES = ['USGS', 'GDACS'];

/** Placeholder shapes of the panel while the first data arrives. */
function DetailSkeleton() {
  return (
    <div className="skeleton" aria-hidden="true">
      <div className="sk-head">
        <div className="grow">
          <span className="sk sk-title" />
          <span className="sk sk-line" />
        </div>
        <span className="sk sk-round" />
      </div>
      <div className="tiles sk-tiles">
        <span className="sk sk-tile" />
        <span className="sk sk-tile" />
        <span className="sk sk-tile" />
      </div>
      <span className="sk sk-line short" />
      <div className="sk-scale">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="sk sk-step" />
        ))}
      </div>
    </div>
  );
}

export function Explorer() {
  const router = useRouter();
  const [data, setData] = useState<EventFeatureCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hazard, setHazard] = useState<HazardType | null>(null);
  const [period, setPeriod] = useState<PeriodId>('7d');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyKey, setFlyKey] = useState(0);
  const [overlay, setOverlay] = useState(true);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [waited, setWaited] = useState(0);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/events');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setData((await response.json()) as EventFeatureCollection);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur inconnue');
    } finally {
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Seconds spent on the first load, to explain the wait.
  const loading = !data && !error;
  useEffect(() => {
    if (!loading) return;
    const started = Date.now();
    const timer = setInterval(() => setWaited(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  async function retry() {
    setRetrying(true);
    await load();
    setRetrying(false);
  }

  const periodInfo = PERIODS.find((p) => p.id === period) ?? PERIODS[0];

  // Period and search apply first; the counts on the filter buttons come from this.
  const inPeriod = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.features ?? []).filter(
      (f) =>
        now - Date.parse(f.properties.updatedAt) <= periodInfo.ms &&
        (!q ||
          f.properties.title.toLowerCase().includes(q) ||
          f.properties.countries?.some((c) => c.toLowerCase().includes(q))),
    );
  }, [data, query, periodInfo, now]);

  const counts = useMemo(() => {
    const result: Partial<Record<HazardType, number>> = {};
    for (const f of inPeriod) result[f.properties.hazard] = (result[f.properties.hazard] ?? 0) + 1;
    return result;
  }, [inPeriod]);

  const features = useMemo(
    () => (hazard ? inPeriod.filter((f) => f.properties.hazard === hazard) : inPeriod),
    [inPeriod, hazard],
  );

  const visible = useMemo<EventFeatureCollection | null>(
    () => (data ? { ...data, features } : null),
    [data, features],
  );

  const ranked = useMemo(() => [...features].sort(bySeverity), [features]);
  const highlighted =
    features.find((f) => f.id === selectedId) ?? (selectedId ? undefined : ranked[0]);
  const others = ranked.filter((f) => f.id !== highlighted?.id).slice(0, 2);

  function pick(id: string) {
    setSelectedId(id);
    setFlyKey((k) => k + 1);
  }

  function nextPeriod() {
    const index = PERIODS.findIndex((p) => p.id === period);
    setPeriod(PERIODS[(index + 1) % PERIODS.length]?.id ?? '7d');
    setSelectedId(null);
  }

  async function share(id: string) {
    try {
      await navigator.clipboard.writeText(new URL(detailHref(id), window.location.href).href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const info = highlighted ? describeEvent(highlighted.properties) : null;
  const figures = highlighted ? keyFigures(highlighted.properties.metrics) : [];
  const countries = highlighted?.properties.countries?.filter(Boolean) ?? [];
  const desktopTiles = [
    ...figures,
    ...(countries.length
      ? [
          {
            label: 'Pays exposés',
            value: `${countryName(countries[0] ?? '')}${countries.length > 1 ? ` +${countries.length - 1}` : ''}`,
          },
        ]
      : []),
  ].slice(0, 3);
  const mobileTiles = highlighted
    ? [
        ...figures.slice(0, 2),
        { label: 'Gravité', value: SEVERITY[highlighted.properties.severity.level].label },
      ]
    : [];
  const scale = highlighted ? severityScale(highlighted.properties) : null;

  return (
    <div className="home-screen">
      <SiteHeader variant="home" />

      <section className="stage">
        <div className="stage-intro">
          <div className="stage-title">
            <h1>
              Événements
              <br />
              naturels en cours
            </h1>
            {data ? (
              <p>{`${features.length} événements · ${periodInfo.text}`}</p>
            ) : error ? (
              <p>Données indisponibles pour le moment</p>
            ) : (
              <p className="loading-line" role="status">
                <span className="loading-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                {waitingMessage(waited)}
              </p>
            )}
          </div>
          <label className="search">
            <span className="sr-only">Rechercher un lieu ou un événement</span>
            <input
              type="search"
              placeholder="Rechercher un lieu ou un événement"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="filters" role="toolbar" aria-label="Filtrer par type">
            <button
              type="button"
              className="pill"
              aria-pressed={hazard === null}
              onClick={() => setHazard(null)}
            >
              Tout
            </button>
            {FILTER_HAZARDS.map((h) => (
              <button
                key={h.type}
                type="button"
                className="round lg"
                aria-pressed={hazard === h.type}
                aria-label={`${h.label} (${counts[h.type] ?? 0})`}
                title={h.label}
                onClick={() => {
                  setHazard(hazard === h.type ? null : h.type);
                  setSelectedId(null);
                }}
              >
                <Icon path={h.icon} size={22} />
                {data ? (
                  <span className="badge" aria-hidden="true">
                    {counts[h.type] ?? 0}
                  </span>
                ) : loading ? (
                  <span className="badge pending" aria-hidden="true" />
                ) : null}
              </button>
            ))}
          </div>
          {!data && (
            <div className="sources">
              <span className="sources-title">Sources</span>
              {LOADING_SOURCES.map((name) => (
                <span key={name} className="source-pill">
                  <span className={error ? 'dot ko' : 'dot pending'} />
                  {name} · {error ? 'sans réponse' : 'connexion…'}
                </span>
              ))}
            </div>
          )}
          {data && (
            <div className="sources">
              <span className="sources-title">Sources</span>
              {data.sources.map((s) => (
                <span key={s.source} className="source-pill">
                  <span className={s.ok ? 'dot ok' : 'dot ko'} />
                  {SOURCE_NAME[s.source] ?? s.source} ·{' '}
                  {s.ok ? shortAgo(s.fetchedAt, now) : 'indisponible'}
                </span>
              ))}
            </div>
          )}
        </div>

        <EventMap
          data={visible}
          highlightId={highlighted?.id ?? null}
          flyKey={flyKey}
          showOverlay={overlay}
          onSelect={pick}
          onOpen={(id) => router.push(detailHref(id))}
          extraControl={
            <button
              type="button"
              className="round lg"
              aria-label={`Période : ${periodInfo.text}. Changer de période`}
              title={`Période : ${periodInfo.text}`}
              onClick={nextPeriod}
            >
              <Icon
                path="M3 10h18M8 3v4M16 3v4M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z"
                size={22}
              />
              <span className="badge" aria-hidden="true">
                {periodInfo.short}
              </span>
            </button>
          }
        />
      </section>

      <section className="panel" aria-label="Événement sélectionné et liste">
        <span className="sheet-handle" aria-hidden="true" />
        <div className="detail">
          {highlighted && info && scale ? (
            <>
              <div className="detail-head">
                <div className="grow">
                  <h2>{info.label}</h2>
                  <p>
                    {info.place ? `${info.place} · ` : ''}mis à jour il y a{' '}
                    {shortAgo(highlighted.properties.updatedAt, now)}
                  </p>
                </div>
                <button
                  type="button"
                  className="round md outline desktop-only"
                  aria-pressed={overlay}
                  aria-label="Couches : frontières et noms de lieux"
                  title="Couches : frontières et noms de lieux"
                  onClick={() => setOverlay((v) => !v)}
                >
                  <Icon path="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" size={18} stroke={1.6} />
                </button>
                <button
                  type="button"
                  className="round md outline desktop-only"
                  aria-label="Partager : copier le lien de l’événement"
                  title={copied ? 'Lien copié' : 'Partager'}
                  onClick={() => share(highlighted.id)}
                >
                  <Icon
                    path="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"
                    size={18}
                    stroke={1.6}
                  />
                </button>
                <Link
                  href={detailHref(highlighted.id)}
                  className="round md dark"
                  aria-label="Ouvrir la vue détaillée"
                  title="Vue détaillée"
                >
                  <Icon path="M7 17L17 7M8 7h9v9" size={18} stroke={1.8} />
                </Link>
              </div>
              <p className="copied" role="status">
                {copied ? 'Lien copié dans le presse-papiers' : ''}
              </p>
              {desktopTiles.length > 0 && (
                <div className="tiles desktop-only">
                  {desktopTiles.map((t) => (
                    <div key={t.label} className="tile">
                      <span>{t.label}</span>
                      <strong className={t.value.length > 8 ? 'long' : undefined}>{t.value}</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="tiles mobile-only">
                {mobileTiles.map((t) => (
                  <div key={t.label} className="tile">
                    <span>{t.label}</span>
                    <strong>{t.value}</strong>
                  </div>
                ))}
              </div>
              <div className="scale">
                <div className="scale-head">
                  <span>{scale.title}</span>
                  <span className="scale-caption">{scale.caption}</span>
                </div>
                <div
                  className="scale-bar"
                  style={{ gridTemplateColumns: `repeat(${scale.steps.length}, minmax(0, 1fr))` }}
                  aria-hidden="true"
                >
                  {scale.steps.map((color, i) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length scale
                      key={i}
                      className={color ? 'scale-step' : 'scale-step empty'}
                      style={color ? { background: color } : undefined}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : data ? (
            <p className="empty-state">Aucun événement pour ces filtres.</p>
          ) : error ? (
            <div className="error-state" role="alert">
              <strong>Les sources ne répondent pas</strong>
              <p>
                L’USGS et le GDACS n’ont pas pu être joints. Un nouvel essai est fait
                automatiquement chaque minute.
              </p>
              <button type="button" className="pill dark" onClick={retry} disabled={retrying}>
                {retrying ? 'Nouvel essai…' : 'Réessayer maintenant'}
              </button>
            </div>
          ) : (
            <DetailSkeleton />
          )}
        </div>

        <div className="list desktop-only">
          <div className="row head" aria-hidden="true">
            <span>Gravité</span>
            <span>Événement</span>
            <span>Lieu</span>
            <span>Début</span>
            <span className="right">Mise à jour</span>
          </div>
          <ul aria-busy={loading}>
            {loading &&
              [0, 1, 2, 3, 4].map((i) => (
                <li key={`sk-${i}`} aria-hidden="true">
                  <div className="row sk-row" style={{ animationDelay: `${i * 0.08}s` }}>
                    <span className="sk sk-pill" />
                    <span className="sk sk-text" />
                    <span className="sk sk-text" />
                    <span className="sk sk-text short" />
                    <span className="sk sk-text short right" />
                  </div>
                </li>
              ))}
            {features.map((f) => {
              const d = describeEvent(f.properties);
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    className="row"
                    aria-current={f.id === highlighted?.id}
                    onClick={() => pick(f.id)}
                  >
                    <span className="sev">
                      <span
                        className="dot"
                        style={{ background: SEVERITY[f.properties.severity.level].color }}
                      />
                      {SEVERITY[f.properties.severity.level].label}
                    </span>
                    <span className="title">
                      <Icon path={hazardIcon(f.properties.hazard)} size={18} />
                      {d.label}
                    </span>
                    <span className="place">{d.place}</span>
                    <span>{startLabel(f.properties.startedAt, now)}</span>
                    <span className="right">{shortAgo(f.properties.updatedAt, now)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {others.length > 0 && (
          <div className="others mobile-only">
            <span className="others-title">Autres événements</span>
            {others.map((f) => {
              const d = describeEvent(f.properties);
              const where = shortPlace(d.place);
              return (
                <button key={f.id} type="button" className="other" onClick={() => pick(f.id)}>
                  <span
                    className="dot"
                    style={{ background: SEVERITY[f.properties.severity.level].color }}
                  />
                  <span className="grow">{where ? `${d.label} · ${where}` : d.label}</span>
                  <span className="other-ago">{shortAgo(f.properties.updatedAt, now)}</span>
                </button>
              );
            })}
            <Link href="/evenements" className="others-all">
              Tous les événements →
            </Link>
          </div>
        )}

        <p className="disclaimer">
          Données produites automatiquement par les sources officielles (
          {data?.sources.map((s) => SOURCE_NAME[s.source] ?? s.source).join(', ') || 'GDACS, USGS'})
          et pouvant contenir des erreurs : suivez les consignes des autorités locales.
        </p>
      </section>
    </div>
  );
}
