import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EventView } from '@/components/EventView';
import { SourceUnavailable } from '@/components/SourceUnavailable';
import { getEvents } from '@/lib/events-cache';
import { HAZARD_NAME } from '@/lib/hazards';
import { latestCompleteDay } from '@/lib/imagery';

export const revalidate = 60;
export const maxDuration = 30;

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
  return {
    title: `${event.title} — Terrapulse`,
    description: `${HAZARD_NAME[event.hazard]} : position, gravité et sources officielles.`,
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
