import type { Metadata } from 'next';
import { SiteHeader } from '@/components/SiteHeader';

export const metadata: Metadata = {
  title: 'API — Terrapulse',
  description: 'API ouverte et sans compte : événements naturels du monde entier en GeoJSON.',
};

const PARAMS = [
  ['hazards', 'earthquake,tropical-cyclone', 'Types de danger, séparés par des virgules'],
  ['severity', 'moderate,high', 'Gravité : low, moderate, high'],
  ['status', 'ongoing', 'Statut : ongoing, ended, unknown'],
  [
    'bbox',
    '30,-30,60,0',
    'Zone : minLon,minLat,maxLon,maxLat (la ligne de changement de date est gérée)',
  ],
  ['since', '2026-12-01T00:00:00Z', 'Événements mis à jour à partir de cette date'],
  ['limit', '100', 'Nombre maximal d’événements (1 à 1000)'],
];

const HAZARD_TYPES = [
  'earthquake',
  'tropical-cyclone',
  'volcano',
  'flood',
  'wildfire',
  'drought',
  'other',
];

const EXAMPLE = `{
  "type": "FeatureCollection",
  "generatedAt": "2026-12-01T14:31:55.368Z",
  "partial": false,
  "sources": [
    { "source": "usgs", "ok": true, "count": 62, "durationMs": 75, … },
    { "source": "gdacs", "ok": true, "count": 15, "durationMs": 2410, … }
  ],
  "attribution": ["U.S. Geological Survey (USGS) Earthquake Hazards Program", …],
  "features": [
    {
      "type": "Feature",
      "id": "usgs:us6000ues2",
      "geometry": { "type": "Point", "coordinates": [125.1646, -8.8053] },
      "properties": {
        "hazard": "earthquake",
        "title": "M 4.8 - 21 km NNW of Maliana, Timor Leste",
        "status": "ended",
        "severity": { "level": "low", "basis": "magnitude", "value": 4.8, "unit": "Mw" },
        "startedAt": "2026-12-01T07:20:46.193Z",
        "updatedAt": "2026-12-01T13:17:06.611Z",
        "metrics": { "magnitude": 4.8, "depthKm": 10, "tsunami": 0 },
        "sources": [{ "source": "usgs", "url": "https://earthquake.usgs.gov/…", "attribution": "…" }]
      }
    }
  ]
}`;

export default function DevelopersPage() {
  return (
    <div className="page">
      <SiteHeader variant="page" />
      <main className="page-body">
        <h1>API</h1>
        <p className="lead">
          Une API ouverte, sans compte ni clé, qui renvoie les événements naturels en cours dans le
          monde au format GeoJSON. Elle tient une seule promesse : un format unique, quelle que soit
          la source.
        </p>

        <h2>Lister les événements</h2>
        <pre className="code">
          <code>GET /api/events</code>
        </pre>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Paramètre</th>
                <th scope="col">Exemple</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {PARAMS.map(([name, example, description]) => (
                <tr key={name}>
                  <td>
                    <code>{name}</code>
                  </td>
                  <td>
                    <code>{example}</code>
                  </td>
                  <td>{description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Types de danger :{' '}
          {HAZARD_TYPES.map((t, i) => (
            <span key={t}>
              {i ? ', ' : ''}
              <code>{t}</code>
            </span>
          ))}
          .
        </p>

        <h3>Exemple</h3>
        <pre className="code">
          <code>
            curl
            &quot;https://terrapulse-alpha.vercel.app/api/events?severity=high&amp;limit=20&quot;
          </code>
        </pre>
        <pre className="code">
          <code>{EXAMPLE}</code>
        </pre>

        <h2>Un seul événement</h2>
        <pre className="code">
          <code>GET /api/events/{'{id}'}</code>
        </pre>
        <p>
          Renvoie l’événement au format unifié, ou une erreur 404 s’il n’est plus dans les flux des
          sources.
        </p>

        <h2>Bon à savoir</h2>
        <ul className="plain">
          <li>
            <strong>Mise en cache :</strong> les réponses sont gardées 60 secondes (10 secondes
            quand une source est indisponible). Inutile d’interroger l’API plus souvent.
          </li>
          <li>
            <strong>Sources en panne :</strong> si une source ne répond pas, l’API renvoie quand
            même les autres, avec <code>partial: true</code> et l’état de chaque source dans{' '}
            <code>sources</code>.
          </li>
          <li>
            <strong>Attribution obligatoire :</strong> affichez les textes de{' '}
            <code>attribution</code> partout où vous montrez ces données.
          </li>
          <li>
            <strong>CORS ouvert :</strong> l’API peut être appelée directement depuis un navigateur.
          </li>
        </ul>

        <h2>La bibliothèque</h2>
        <p>
          Toute la logique (connecteurs, format unifié, filtres) est dans la bibliothèque TypeScript{' '}
          <code>terrapulse</code>, utilisable sans passer par cette API. Sa publication sur npm est
          prévue.
        </p>
      </main>
    </div>
  );
}
