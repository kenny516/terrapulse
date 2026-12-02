import { getEvents } from '@/lib/events-cache';
import { getFootprint } from '@/lib/footprint-cache';

export const maxDuration = 30;

/**
 * GET /api/events/:id/footprint — what the source publishes around the event:
 * cyclone track and forecast, uncertainty cone, wind zones, earthquake intensity,
 * affected areas. `{ "footprint": null }` when there is none.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = { 'Access-Control-Allow-Origin': '*' };
  const result = await getEvents();
  const event = result.events.find((e) => e.id === decodeURIComponent(id));
  if (!event) return Response.json({ error: 'Event not found' }, { status: 404, headers });
  const footprint = await getFootprint(event);
  return Response.json(
    { footprint },
    {
      headers: {
        ...headers,
        'Cache-Control': footprint
          ? 'public, s-maxage=600, stale-while-revalidate=1800'
          : 'public, s-maxage=60, stale-while-revalidate=300',
      },
    },
  );
}
