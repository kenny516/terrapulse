import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { getEvents } from '@/lib/events-cache';
import { describeEvent, formatShortDate, HAZARD_NAME, SEVERITY, timeAgo } from '@/lib/hazards';

export const maxDuration = 30;

export const metadata: Metadata = {
  title: 'Événements en cours — Terrapulse',
  description:
    'Les événements naturels signalés ces derniers jours dans le monde, triés par gravité.',
  alternates: { canonical: '/evenements' },
};

const HOUR = 3_600_000;

/** The map's periods, plus a month for a wider look back. */
const PERIODS = [
  { id: '24h', ms: 24 * HOUR, tab: '24 h', text: 'dans les dernières 24 h', more: '' },
  {
    id: '7j',
    ms: 7 * 24 * HOUR,
    tab: '7 jours',
    text: 'ces 7 derniers jours',
    more: 'Voir les 7 derniers jours',
  },
  {
    id: '30j',
    ms: 30 * 24 * HOUR,
    tab: '30 jours',
    text: 'ces 30 derniers jours',
    more: 'Voir les 30 derniers jours',
  },
] as const;
type Period = (typeof PERIODS)[number];
const DEFAULT_PERIOD: Period = PERIODS[1];

const periodHref = (p: Period) =>
  p.id === DEFAULT_PERIOD.id ? '/evenements' : `/evenements?periode=${p.id}`;

const RANK = { high: 2, moderate: 1, low: 0 } as const;

type Props = { searchParams: Promise<{ periode?: string | string[] }> };

export default async function EventsPage({ searchParams }: Props) {
  const requested = (await searchParams).periode;
  const index = PERIODS.findIndex((p) => p.id === requested);
  const period = PERIODS[index] ?? DEFAULT_PERIOD;
  const wider = index >= 0 ? PERIODS[index + 1] : PERIODS[2];

  const result = await getEvents();
  const now = Date.parse(result.generatedAt);
  // Sources keep events listed for months after they end: show only what was reported recently.
  const events = result.events
    .filter((e) => now - Date.parse(e.updatedAt) <= period.ms)
    .sort(
      (a, b) =>
        RANK[b.severity.level] - RANK[a.severity.level] ||
        Number(b.status === 'ongoing') - Number(a.status === 'ongoing') ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  const plural = events.length > 1 ? 's' : '';

  return (
    <div className="page">
      <SiteHeader variant="page" />
      <main className="page-body">
        <h1>Événements en cours</h1>
        <p className="lead">
          {events.length === 0
            ? `Aucun événement signalé ${period.text}.`
            : `${events.length} événement${plural} signalé${plural} ${period.text}, des plus graves aux moins graves.`}{' '}
          Mis à jour {timeAgo(result.generatedAt, now)}
          {result.partial ? ', une source est actuellement indisponible.' : '.'}
        </p>

        <nav className="period-tabs" aria-label="Période">
          {PERIODS.map((p) => (
            <Link
              key={p.id}
              className="period-tab"
              href={periodHref(p)}
              aria-current={p.id === period.id ? 'page' : undefined}
              scroll={false}
            >
              {p.tab}
            </Link>
          ))}
        </nav>

        {events.length === 0 ? (
          <div className="empty-state">
            <p>
              {result.partial
                ? 'Les sources officielles ne répondent pas pour le moment : la liste revient dès qu’elles répondent.'
                : 'Les sources officielles n’ont rien signalé sur cette période.'}
            </p>
            {wider && !result.partial && (
              <Link className="pill small as-link" href={periodHref(wider)}>
                {wider.more}
              </Link>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="events-table">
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
                      <td className="cell-sev">
                        <span className="sev" data-level={e.severity.level}>
                          <span className="dot" />
                          {SEVERITY[e.severity.level].label}
                        </span>
                      </td>
                      <td className="cell-title">
                        <Link href={`/evenements/${encodeURIComponent(e.id)}`}>{d.label}</Link>
                        {/* An earthquake is over as soon as it happens: the tag only helps for lasting events. */}
                        {e.status === 'ended' && e.hazard !== 'earthquake' && (
                          <span className="ended">Terminé</span>
                        )}
                      </td>
                      <td className="cell-place">{d.place}</td>
                      <td className="cell-type muted">{HAZARD_NAME[e.hazard]}</td>
                      <td className="cell-start muted">
                        <span className="cell-label">Début : </span>
                        {formatShortDate(e.startedAt)}
                      </td>
                      <td className="cell-updated muted">
                        <span className="cell-label">Mis à jour </span>
                        {timeAgo(e.updatedAt, now)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
