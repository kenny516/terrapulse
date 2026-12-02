import { filterEvents, HazardType, SeverityLevel, toFeatureCollection } from 'terrapulse';
import { z } from 'zod';
import { getEvents } from '@/lib/events-cache';

const csv = <T extends z.ZodType<unknown, string>>(item: T) =>
  z
    .string()
    .optional()
    .transform((value) => (value ? value.split(',').filter(Boolean) : undefined))
    .pipe(z.array(item).optional());

const BBoxParam = z
  .string()
  .optional()
  .transform((value) => value?.split(',').map(Number))
  .pipe(
    z
      .tuple([
        z.number().min(-180).max(180),
        z.number().min(-90).max(90),
        z.number().min(-180).max(180),
        z.number().min(-90).max(90),
      ])
      .optional(),
  );

const Query = z.object({
  hazards: csv(HazardType),
  severity: csv(SeverityLevel),
  status: csv(z.enum(['ongoing', 'ended', 'unknown'])),
  bbox: BBoxParam,
  since: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
});

/**
 * GET /api/events — natural hazard events from every source, as GeoJSON.
 * Query: hazards, severity, status (comma-separated), bbox=minLon,minLat,maxLon,maxLat,
 * since (ISO date), limit.
 */
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = Query.safeParse(params);
  if (!query.success) {
    return Response.json(
      { error: 'Invalid query', details: z.prettifyError(query.error) },
      { status: 400, headers: { 'Access-Control-Allow-Origin': '*' } },
    );
  }

  const { severity, ...filter } = query.data;
  const result = await getEvents();
  const events = filterEvents(result.events, { ...filter, severities: severity });

  return Response.json(toFeatureCollection(result, events), {
    headers: {
      'Cache-Control': result.partial
        ? 'public, s-maxage=10, stale-while-revalidate=30'
        : 'public, s-maxage=60, stale-while-revalidate=300',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
