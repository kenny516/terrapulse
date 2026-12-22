import type { MetadataRoute } from 'next';
import { getEvents } from '@/lib/events-cache';
import { SITE_URL } from '@/lib/site-url';

export const revalidate = 3600;

/** Events updated within this window get a sitemap entry; older ones are no longer listed on the site. */
const RECENT_MS = 30 * 24 * 3_600_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: 'always', priority: 1 },
    { url: `${SITE_URL}/evenements`, changeFrequency: 'always', priority: 0.9 },
    { url: `${SITE_URL}/sources`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/developpeurs`, changeFrequency: 'monthly', priority: 0.4 },
  ];
  const result = await getEvents();
  const now = Date.parse(result.generatedAt);
  const events: MetadataRoute.Sitemap = result.events
    .filter((e) => now - Date.parse(e.updatedAt) <= RECENT_MS)
    .map((e) => ({
      url: `${SITE_URL}/evenements/${encodeURIComponent(e.id)}`,
      lastModified: e.updatedAt,
      changeFrequency: 'hourly',
      priority: 0.6,
    }));
  return [...pages, ...events];
}
