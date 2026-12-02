import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EventView } from '@/components/EventView';
import { getEvents } from '@/lib/events-cache';
import { HAZARD_NAME } from '@/lib/hazards';
import { latestCompleteDay } from '@/lib/imagery';

export const revalidate = 60;
export const maxDuration = 30;

type Params = { params: Promise<{ id: string }> };

async function findEvent(id: string) {
  const result = await getEvents();
  const event = result.events.find((e) => e.id === decodeURIComponent(id));
  return { event, generatedAt: result.generatedAt };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { event } = await findEvent((await params).id);
  if (!event) return { title: 'Événement introuvable — Terrapulse' };
  return {
    title: `${event.title} — Terrapulse`,
    description: `${HAZARD_NAME[event.hazard]} : position, gravité et sources officielles.`,
  };
}

export default async function EventPage({ params }: Params) {
  const { event, generatedAt } = await findEvent((await params).id);
  if (!event) notFound();
  return (
    <EventView
      event={event}
      now={Date.parse(generatedAt)}
      imageryDate={latestCompleteDay(new Date(generatedAt))}
    />
  );
}
