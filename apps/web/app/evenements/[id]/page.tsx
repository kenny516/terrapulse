import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EventView } from '@/components/EventView';
import { SourceUnavailable } from '@/components/SourceUnavailable';
import { getEvents } from '@/lib/events-cache';
import { describeEvent, HAZARD_NAME } from '@/lib/hazards';
import { latestCompleteDay } from '@/lib/imagery';

export const revalidate = 60;
export const maxDuration = 30;

const SEVERITY_WORD = { low: 'faible', moderate: 'modérée', high: 'élevée' } as const;

type Params = { params: Promise<{ id: string }> };

async function findEvent(id: string) {
  const result = await getEvents();
  const decoded = decodeURIComponent(id);
  const event = result.events.find((e) => e.id === decoded);
  // The event's source did not answer: the event may well exist, so do not say it doesn't.
  const source = decoded.split(':')[0];
  const sourceDown = result.sources.some((s) => s.source === source && !s.ok);
  return { event, sourceDown, generatedAt: result.generatedAt };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { event, sourceDown } = await findEvent((await params).id);
  if (!event) {
    return {
      title: sourceDown
        ? 'Source momentanément indisponible — Terrapulse'
        : 'Événement introuvable — Terrapulse',
    };
  }
  const { label, place } = describeEvent(event);
  const title = place ? `${label}, ${place}` : label;
  const description = `${HAZARD_NAME[event.hazard]}, gravité ${SEVERITY_WORD[event.severity.level]} : position, chiffres clés et sources officielles.`;
  return {
    title: `${title} — Terrapulse`,
    description,
    alternates: { canonical: `/evenements/${encodeURIComponent(event.id)}` },
    openGraph: { type: 'article', title, description, siteName: 'Terrapulse', locale: 'fr_FR' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function EventPage({ params }: Params) {
  const { event, sourceDown, generatedAt } = await findEvent((await params).id);
  if (!event && sourceDown) return <SourceUnavailable />;
  if (!event) notFound();
  return (
    <EventView
      event={event}
      now={Date.parse(generatedAt)}
      imageryDate={latestCompleteDay(new Date(generatedAt))}
    />
  );
}
