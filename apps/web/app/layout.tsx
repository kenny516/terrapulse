import { Analytics } from '@vercel/analytics/next';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE_URL } from '@/lib/site-url';
import './globals.css';

const DESCRIPTION =
  'Séismes, cyclones, volcans, inondations : carte mondiale en temps réel à partir des sources officielles (USGS, GDACS).';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Terrapulse — événements naturels en cours',
  description: DESCRIPTION,
  applicationName: 'Terrapulse',
  openGraph: {
    type: 'website',
    siteName: 'Terrapulse',
    locale: 'fr_FR',
    title: 'Terrapulse — événements naturels en cours',
    description: DESCRIPTION,
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#C0D5FF' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap"
        />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
