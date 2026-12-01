import type { Metadata } from 'next';
import { SiteHeader } from '@/components/SiteHeader';
import { getEvents } from '@/lib/events-cache';
import { timeAgo } from '@/lib/hazards';

export const revalidate = 60;
export const maxDuration = 30;

export const metadata: Metadata = {
  title: 'Sources des données — Terrapulse',
  description:
    'D’où viennent les données de Terrapulse, leur fréquence de mise à jour et leur état.',
};

const SOURCES = [
  {
    id: 'usgs',
    name: 'USGS',
    full: 'U.S. Geological Survey — Earthquake Hazards Program',
    hazards: 'Séismes du monde entier',
    cadence: 'Mis à jour chaque minute',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php',
    note: 'La gravité suit l’alerte d’impact PAGER de l’USGS quand elle existe, sinon la magnitude.',
  },
  {
    id: 'gdacs',
    name: 'GDACS',
    full: 'Global Disaster Alert and Coordination System (ONU et Commission européenne)',
    hazards: 'Cyclones, inondations, volcans, sécheresses, feux, séismes',
    cadence: 'Alertes en quasi-temps réel',
    url: 'https://www.gdacs.org',
    note: 'Les alertes sont calculées automatiquement par des modèles, sans relecture humaine.',
  },
];

const UPCOMING = [
  { name: 'NASA EONET', hazards: 'Tempêtes, feux, volcans, glaces…' },
  { name: 'NASA FIRMS', hazards: 'Feux actifs détectés par satellite' },
];

export default async function SourcesPage() {
  const result = await getEvents();
  const now = Date.parse(result.generatedAt);
  const status = new Map(result.sources.map((s) => [s.source, s]));

  return (
    <div className="page">
      <SiteHeader variant="page" />
      <main className="page-body">
        <h1>Sources des données</h1>
        <p className="lead">
          Terrapulse ne stocke rien : chaque minute, il interroge les sources officielles, convertit
          leurs données dans un format commun et les affiche telles quelles, avec leur attribution.
        </p>

        <div className="cards">
          {SOURCES.map((source) => {
            const s = status.get(source.id as 'usgs' | 'gdacs');
            return (
              <article key={source.id} className="card">
                <header className="card-head">
                  <h2>{source.name}</h2>
                  {s ? (
                    <span className={s.ok ? 'state ok' : 'state ko'}>
                      <span className={s.ok ? 'dot ok' : 'dot ko'} />
                      {s.ok ? 'Opérationnelle' : 'Indisponible'}
                    </span>
                  ) : null}
                </header>
                <p className="muted">{source.full}</p>
                <dl className="facts">
                  <div>
                    <dt>Couvre</dt>
                    <dd>{source.hazards}</dd>
                  </div>
                  <div>
                    <dt>Fréquence</dt>
                    <dd>{source.cadence}</dd>
                  </div>
                  {s ? (
                    <>
                      <div>
                        <dt>Dernier appel</dt>
                        <dd>
                          {timeAgo(s.fetchedAt, now)} · {s.durationMs} ms
                        </dd>
                      </div>
                      <div>
                        <dt>Événements</dt>
                        <dd>
                          {s.count}
                          {s.skipped ? ` (${s.skipped} enregistrements ignorés)` : ''}
                        </dd>
                      </div>
                    </>
                  ) : null}
                </dl>
                {s && !s.ok && s.error ? <p className="error">{s.error}</p> : null}
                <p className="muted small">{source.note}</p>
                <a href={source.url} target="_blank" rel="noreferrer">
                  Site de la source
                </a>
              </article>
            );
          })}
        </div>

        <h2>Imagerie satellite</h2>
        <p>
          Les fonds de carte viennent de{' '}
          <a href="https://www.earthdata.nasa.gov/gibs" target="_blank" rel="noreferrer">
            NASA GIBS
          </a>{' '}
          : la mosaïque Blue Marble (sans nuages) et l’image en couleurs naturelles de la veille
          (instrument VIIRS).
        </p>

        <h2>Bientôt</h2>
        <ul className="plain">
          {UPCOMING.map((u) => (
            <li key={u.name}>
              <strong>{u.name}</strong> <span className="muted">— {u.hazards}</span>
            </li>
          ))}
        </ul>

        <p className="disclaimer">
          Les données sont produites automatiquement par les sources et peuvent contenir des
          erreurs. Elles ne remplacent pas les alertes officielles : suivez toujours les consignes
          des autorités locales.
        </p>
      </main>
    </div>
  );
}
