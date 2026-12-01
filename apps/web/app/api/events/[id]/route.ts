import { getEvents } from '@/lib/events-cache';

export const maxDuration = 30;

/** GET /api/events/:id — one event in the unified format, or 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getEvents();
  const event = result.events.find((e) => e.id === decodeURIComponent(id));
  const headers = { 'Access-Control-Allow-Origin': '*' };
  if (!event) return Response.json({ error: 'Event not found' }, { status: 404, headers });
  return Response.json(event, {
    headers: { ...headers, 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  });
}
