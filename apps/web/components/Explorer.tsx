'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EventFeatureCollection, HazardType } from 'terrapulse';
import { HAZARD_NAME, HAZARDS, keyFigures, SEVERITY, SOURCE_NAME, timeAgo } from '@/lib/hazards';
import { EventMap } from './EventMap';

const REFRESH_MS = 60_000;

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

export function Explorer() {
  const [data, setData] = useState<EventFeatureCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hazard, setHazard] = useState<HazardType | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
    if (!data || !hazard) return data;
    return { ...data, features: data.features.filter((f) => f.properties.hazard === hazard) };
  }, [data, hazard]);

  const counts = useMemo(() => {
    const result: Partial<Record<HazardType, number>> = {};
    for (const f of data?.features ?? []) {
      result[f.properties.hazard] = (result[f.properties.hazard] ?? 0) + 1;
    }
    return result;
  }, [data]);

  const selected = data?.features.find((f) => f.id === selectedId) ?? null;

  return (
    <div className="app">
      <EventMap data={visible} selectedId={selectedId} onSelect={setSelectedId} />

      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          Terrapulse
        </div>
        <nav className="nav" aria-label="Navigation principale">
          <a href="/" aria-current="page">
            Carte
          </a>
          <a href="/api/events">API</a>
        </nav>
      </header>

      <section className="intro">
        <h1>
          Événements
          <br />
          naturels en cours
        </h1>
        <p className="muted">
          {data
            ? `${data.features.length} événements`
            : error
              ? 'Données indisponibles'
              : 'Chargement…'}
        </p>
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
          {selected ? (
            <>
              <div className="detail-head">
                <div>
                  <span className="sev" data-level={selected.properties.severity.level}>
                    <span className="dot" />
                    {SEVERITY[selected.properties.severity.level].label}
                  </span>
                  <h2>{selected.properties.title}</h2>
                  <p className="muted">
                    {HAZARD_NAME[selected.properties.hazard]} · mis à jour{' '}
                    {timeAgo(selected.properties.updatedAt, now)}
                  </p>
                </div>
                <button
                  type="button"
                  className="round small"
                  aria-label="Revenir à la vue globe"
                  onClick={() => setSelectedId(null)}
                >
                  <Icon path="M6 6l12 12M18 6L6 18" size={16} />
                </button>
              </div>
              <div className="figures">
                {keyFigures(selected.properties.metrics).map((f) => (
                  <div key={f.label} className="figure">
                    <span className="muted">{f.label}</span>
                    <strong>{f.value}</strong>
                  </div>
                ))}
                {selected.properties.countries?.length ? (
                  <div className="figure">
                    <span className="muted">Pays</span>
                    <strong>{selected.properties.countries.join(' · ')}</strong>
                  </div>
                ) : null}
              </div>
              <ul className="links">
                {selected.properties.sources.map((s) => (
                  <li key={s.sourceEventId}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noreferrer">
                        Voir sur {SOURCE_NAME[s.source] ?? s.source}
                      </a>
                    ) : (
                      SOURCE_NAME[s.source]
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted">Sélectionnez un événement sur la carte ou dans la liste.</p>
          )}
        </div>

        <div className="list">
          <div className="row head" aria-hidden="true">
            <span>Gravité</span>
            <span>Événement</span>
            <span>Mise à jour</span>
          </div>
          <ul>
            {(visible?.features ?? []).slice(0, 40).map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="row"
                  aria-current={f.id === selectedId}
                  onClick={() => setSelectedId(f.id)}
                >
                  <span className="sev" data-level={f.properties.severity.level}>
                    <span className="dot" />
                    {SEVERITY[f.properties.severity.level].label}
                  </span>
                  <span className="title">{f.properties.title}</span>
                  <span className="muted">{timeAgo(f.properties.updatedAt, now)}</span>
                </button>
              </li>
            ))}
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
