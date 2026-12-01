'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EventFeatureCollection, HazardType, SeverityLevel } from 'terrapulse';
import {
  describeEvent,
  formatShortDate,
  HAZARDS,
  keyFigures,
  SEVERITY,
  SOURCE_NAME,
  timeAgo,
} from '@/lib/hazards';
import { EventMap } from './EventMap';
import { SiteHeader } from './SiteHeader';

const REFRESH_MS = 60_000;
const LEVELS: SeverityLevel[] = ['low', 'moderate', 'high'];
const RANK: Record<SeverityLevel, number> = { low: 0, moderate: 1, high: 2 };

type Feature = EventFeatureCollection['features'][number];

function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

/** The event shown when nothing is selected: the most severe, ongoing first. */
function defaultEvent(features: Feature[]): Feature | undefined {
  return [...features].sort((a, b) => {
    const severity = RANK[b.properties.severity.level] - RANK[a.properties.severity.level];
    if (severity) return severity;
    const ongoing =
      Number(b.properties.status === 'ongoing') - Number(a.properties.status === 'ongoing');
    if (ongoing) return ongoing;
    return b.properties.updatedAt.localeCompare(a.properties.updatedAt);
  })[0];
}

const detailHref = (id: string) => `/evenements/${encodeURIComponent(id)}`;

export function Explorer() {
  const router = useRouter();
  const [data, setData] = useState<EventFeatureCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hazard, setHazard] = useState<HazardType | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyKey, setFlyKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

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

  const visible = useMemo<EventFeatureCollection | null>(() => {
    if (!data) return null;
    const q = query.trim().toLowerCase();
    if (!hazard && !q) return data;
    return {
      ...data,
      features: data.features.filter(
        (f) =>
          (!hazard || f.properties.hazard === hazard) &&
          (!q ||
            f.properties.title.toLowerCase().includes(q) ||
            f.properties.countries?.some((c) => c.toLowerCase().includes(q))),
      ),
    };
  }, [data, hazard, query]);

  const counts = useMemo(() => {
    const result: Partial<Record<HazardType, number>> = {};
    for (const f of data?.features ?? []) {
      result[f.properties.hazard] = (result[f.properties.hazard] ?? 0) + 1;
    }
    return result;
  }, [data]);

  const features = visible?.features ?? [];
  const highlighted =
    features.find((f) => f.id === selectedId) ?? (selectedId ? undefined : defaultEvent(features));

  function pick(id: string) {
    setSelectedId(id);
    setFlyKey((k) => k + 1);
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
  const level = highlighted?.properties.severity.level ?? 'low';
  const figures = highlighted
    ? [
        ...keyFigures(highlighted.properties.metrics),
        ...(highlighted.properties.countries?.length
          ? [{ label: 'Pays', value: highlighted.properties.countries.slice(0, 3).join(' · ') }]
          : []),
      ].slice(0, 3)
    : [];

  return (
    <div className="app">
      <EventMap
        data={visible}
        highlightId={highlighted?.id ?? null}
        flyKey={flyKey}
        onSelect={pick}
        onOpen={(id) => router.push(detailHref(id))}
      />

      <SiteHeader floating />

      <section className="intro">
        <div>
          <h1>
            Événements
            <br />
            naturels en cours
          </h1>
          <p className="muted">
            {data
              ? `${data.features.length} événements · en direct`
              : error
                ? 'Données indisponibles'
                : 'Chargement…'}
          </p>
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
          {HAZARDS.map((h) => (
            <button
              key={h.type}
              type="button"
              className="round"
              aria-pressed={hazard === h.type}
              aria-label={`${h.label} (${counts[h.type] ?? 0})`}
              title={h.label}
              onClick={() => setHazard(hazard === h.type ? null : h.type)}
            >
              <Icon path={h.icon} size={22} />
              {counts[h.type] ? <span className="badge">{counts[h.type]}</span> : null}
            </button>
          ))}
        </div>
        {data && (
          <ul className="sources" aria-label="État des sources">
            <li className="sources-title muted">Sources</li>
            {data.sources.map((s) => (
              <li key={s.source}>
                <span className={s.ok ? 'dot ok' : 'dot ko'} />
                {SOURCE_NAME[s.source] ?? s.source} ·{' '}
                {s.ok ? timeAgo(s.fetchedAt, now) : 'indisponible'}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-label="Événements">
        <div className="detail">
          {highlighted && info ? (
            <>
              <div className="detail-head">
                <div className="grow">
                  <h2>{info.label}</h2>
                  <p className="muted">
                    {info.place ? `${info.place} · ` : ''}mis à jour{' '}
                    {timeAgo(highlighted.properties.updatedAt, now)}
                  </p>
                </div>
                <button
                  type="button"
                  className="round small outline"
                  aria-label="Copier le lien de l’événement"
                  title="Copier le lien"
                  onClick={() => share(highlighted.id)}
                >
                  <Icon
                    path="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"
                    size={16}
                  />
                </button>
                <Link
                  href={detailHref(highlighted.id)}
                  className="round small dark"
                  aria-label="Ouvrir la vue détaillée"
                  title="Vue détaillée"
                >
                  <Icon path="M7 17L17 7M8 7h9v9" size={16} />
                </Link>
              </div>
              <p className="copied" role="status">
                {copied ? 'Lien copié' : ''}
              </p>
              {figures.length > 0 && (
                <div className="figures">
                  {figures.map((f) => (
                    <div key={f.label} className="figure">
                      <span className="muted">{f.label}</span>
                      <strong>{f.value}</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="gauge">
                <div className="gauge-head">
                  <span>Gravité : {SEVERITY[level].label}</span>
                  <span className="muted">Échelle commune Terrapulse</span>
                </div>
                <div className="gauge-bar" aria-hidden="true">
                  {LEVELS.map((step) => (
                    <span
                      key={step}
                      className="gauge-step"
                      style={
                        RANK[step] <= RANK[level] ? { background: SEVERITY[step].color } : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="muted">
              {data ? 'Aucun événement pour ce filtre.' : 'Chargement des événements…'}
            </p>
          )}
        </div>

        <div className="list">
          <div className="row head" aria-hidden="true">
            <span>Gravité</span>
            <span>Événement</span>
            <span>Lieu</span>
            <span>Début</span>
            <span className="right">Mise à jour</span>
          </div>
          <ul>
            {features.slice(0, 50).map((f) => {
              const d = describeEvent(f.properties);
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    className="row"
                    aria-current={f.id === highlighted?.id}
                    onClick={() => pick(f.id)}
                  >
                    <span className="sev" data-level={f.properties.severity.level}>
                      <span className="dot" />
                      {SEVERITY[f.properties.severity.level].label}
                    </span>
                    <span className="title">{d.label}</span>
                    <span className="place">{d.place}</span>
                    <span className="muted">{formatShortDate(f.properties.startedAt)}</span>
                    <span className="muted right">{timeAgo(f.properties.updatedAt, now)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="disclaimer">
          Données produites automatiquement par les sources officielles
          {data?.attribution.length ? ` (${data.attribution.join(' ; ')})` : ''}. Elles peuvent
          contenir des erreurs : suivez les consignes des autorités locales.
        </p>
      </section>
    </div>
  );
}
