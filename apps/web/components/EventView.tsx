'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { HazardEvent } from 'terrapulse';
import { HAZARD_NAME, keyFigures, SEVERITY, SOURCE_NAME, timeAgo } from '@/lib/hazards';
import { type BaseLayer, EventDetailMap } from './EventDetailMap';
import { SiteHeader } from './SiteHeader';

const dateTime = new Intl.DateTimeFormat('fr', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});
const formatDate = (iso: string) => `${dateTime.format(new Date(iso))} UTC`;
const coord = new Intl.NumberFormat('fr', { maximumFractionDigits: 2 });

interface Props {
  event: HazardEvent;
  /** Reference time from the server, so server and browser render the same text. */
  now: number;
  imageryDate: string;
}

export function EventView({ event, now, imageryDate }: Props) {
  const [layer, setLayer] = useState<BaseLayer>('blue-marble');
  const [copied, setCopied] = useState(false);
  const severity = SEVERITY[event.severity.level];
  const anchor =
    event.geometry.type === 'Point'
      ? event.geometry.coordinates
      : event.geometry.type === 'LineString'
        ? (event.geometry.coordinates[0] ?? [0, 0])
        : (event.geometry.coordinates[0]?.[0] ?? [0, 0]);
  const [lon, lat] = anchor;

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="app">
      <EventDetailMap
        center={[lon, lat]}
        color={severity.color}
        baseLayer={layer}
        imageryDate={imageryDate}
        label={event.title}
      />

      <SiteHeader variant="floating" />

      <nav className="crumbs" aria-label="Fil d'Ariane">
        <Link href="/" className="back">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Globe
        </Link>
        <span className="trail">
          <span className="muted">{HAZARD_NAME[event.hazard]}</span>
          <span className="muted">›</span>
          <span className="current">{event.title}</span>
        </span>
      </nav>

      <fieldset className="layers">
        <legend>Fond de carte</legend>
        <label>
          <input
            type="radio"
            name="layer"
            checked={layer === 'blue-marble'}
            onChange={() => setLayer('blue-marble')}
          />
          Blue Marble (sans nuages)
        </label>
        <label>
          <input
            type="radio"
            name="layer"
            checked={layer === 'daily'}
            onChange={() => setLayer('daily')}
          />
          Image satellite du {imageryDate.split('-').reverse().join('/')}
        </label>
        <p className="muted">Source : NASA GIBS</p>
      </fieldset>

      <section className="sheet" aria-label="Détail de l'événement">
        <div className="sheet-head">
          <span className="sev solid" data-level={event.severity.level}>
            <span className="dot" />
            {severity.label}
          </span>
          <span className="muted grow">{HAZARD_NAME[event.hazard]}</span>
          <button type="button" className="round small" onClick={share} aria-label="Copier le lien">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
            </svg>
          </button>
          <Link href="/" className="round small" aria-label="Fermer et revenir au globe">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Link>
        </div>
        <p className="copied" role="status">
          {copied ? 'Lien copié' : ''}
        </p>

        <div>
          <h1>{event.title}</h1>
          <p className="muted">
            {event.status === 'ongoing'
              ? 'En cours'
              : event.status === 'ended'
                ? 'Terminé'
                : 'Statut inconnu'}{' '}
            · mis à jour {timeAgo(event.updatedAt, now)}
          </p>
        </div>

        <div className="figures">
          {keyFigures(event.metrics).map((f) => (
            <div key={f.label} className="figure">
              <span className="muted">{f.label}</span>
              <strong>{f.value}</strong>
            </div>
          ))}
          {event.countries?.length ? (
            <div className="figure">
              <span className="muted">Pays</span>
              <strong>{event.countries.join(' · ')}</strong>
            </div>
          ) : null}
        </div>

        <dl className="facts">
          <div>
            <dt>Début</dt>
            <dd>{formatDate(event.startedAt)}</dd>
          </div>
          {event.endedAt && event.endedAt !== event.startedAt ? (
            <div>
              <dt>Fin</dt>
              <dd>{formatDate(event.endedAt)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Mise à jour</dt>
            <dd>{formatDate(event.updatedAt)}</dd>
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

        <div className="source-list">
          <h2>Sources</h2>
          <ul>
            {event.sources.map((s) => (
              <li key={`${s.source}-${s.sourceEventId}`}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {SOURCE_NAME[s.source] ?? s.source} — fiche officielle
                  </a>
                ) : (
                  (SOURCE_NAME[s.source] ?? s.source)
                )}
                <span className="muted">{s.attribution}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="disclaimer">
          Données produites automatiquement par les sources officielles. Elles peuvent contenir des
          erreurs : suivez les consignes des autorités locales.
        </p>
      </section>
    </div>
  );
}
