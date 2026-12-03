import { getEvents } from '@/lib/events-cache';
import { getFootprint, getFootprintById } from '@/lib/footprint-cache';

export const maxDuration = 30;

/**
 * GET /api/events/:id/footprint — what the source publishes around the event:
 * cyclone track and forecast, uncertainty cone, wind zones, earthquake intensity,
 * affected areas. `{ "footprint": null }` when there is none.
 *
 * `?episode=12` (GDACS episode) skips loading the event list: faster, and it still
 * works when the list is momentarily unavailable.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const headers = { 'Access-Control-Allow-Origin': '*' };
  const episodeParam = new URL(request.url).searchParams.get('episode');

  let footprint: Awaited<ReturnType<typeof getFootprint>>;
  if (episodeParam !== null && /^\d+$/.test(episodeParam)) {
    footprint = await getFootprintById(id, Number(episodeParam));
  } else {
    const result = await getEvents();
    const event = result.events.find((e) => e.id === id);
    if (!event) return Response.json({ error: 'Event not found' }, { status: 404, headers });
    footprint = await getFootprint(event);
  }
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
