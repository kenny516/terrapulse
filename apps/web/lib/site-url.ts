/**
 * Absolute address of the site, for share images, the sitemap and canonical links.
 * Production uses its own domain; a preview uses its own address so its share images can be checked.
 */
function siteUrl(): string {
  const host =
    process.env.VERCEL_ENV === 'production'
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : (process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL);
  return host ? `https://${host}` : 'http://localhost:3000';
}

export const SITE_URL = siteUrl();
