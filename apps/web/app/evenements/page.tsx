import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { getEvents } from '@/lib/events-cache';
import { describeEvent, formatShortDate, HAZARD_NAME, SEVERITY, timeAgo } from '@/lib/hazards';

export const revalidate = 60;
export const maxDuration = 30;

export const metadata: Metadata = {
  title: 'Événements en cours — Terrapulse',
  description: 'Liste des événements naturels en cours dans le monde, triés par gravité.',
};

const RANK = { high: 2, moderate: 1, low: 0 } as const;

export default async function EventsPage() {
  const result = await getEvents();
  const now = Date.parse(result.generatedAt);
  const events = [...result.events].sort(
    (a, b) =>
      RANK[b.severity.level] - RANK[a.severity.level] || b.updatedAt.localeCompare(a.updatedAt),
  );

  return (
    <div className="page">
      <SiteHeader variant="page" />
      <main className="page-body">
        <h1>Événements en cours</h1>
        <p className="lead">
          {events.length} événements, des plus graves aux moins graves. Mis à jour{' '}
          {timeAgo(result.generatedAt, now)}
          {result.partial ? ' — une source est actuellement indisponible.' : '.'}
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Gravité</th>
                <th scope="col">Événement</th>
                <th scope="col">Lieu</th>
                <th scope="col">Type</th>
                <th scope="col">Début</th>
                <th scope="col">Mise à jour</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => {
                const d = describeEvent(e);
                return (
                  <tr key={e.id}>
                    <td>
                      <span className="sev" data-level={e.severity.level}>
                        <span className="dot" />
                        {SEVERITY[e.severity.level].label}
                      </span>
                    </td>
                    <td>
                      <Link href={`/evenements/${encodeURIComponent(e.id)}`}>{d.label}</Link>
                    </td>
                    <td>{d.place}</td>
                    <td className="muted">{HAZARD_NAME[e.hazard]}</td>
                    <td className="muted">{formatShortDate(e.startedAt)}</td>
                    <td className="muted">{timeAgo(e.updatedAt, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
