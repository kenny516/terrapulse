'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Carte' },
  { href: '/evenements', label: 'Événements' },
  { href: '/sources', label: 'Sources' },
  { href: '/developpeurs', label: 'API' },
];

export function SiteHeader({ floating = false }: { floating?: boolean }) {
  const pathname = usePathname();
  return (
    <header className={floating ? 'topbar' : 'topbar static'}>
      <Link href="/" className="brand">
        <span className="brand-mark" aria-hidden="true">
          <span />
        </span>
        Terrapulse
      </Link>
      <nav className="nav" aria-label="Navigation principale">
        {LINKS.map((link) => {
          const active =
            link.href === '/'
              ? pathname === '/'
              : link.href === '/evenements'
                ? pathname === '/evenements'
                : pathname.startsWith(link.href);
          return (
            <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined}>
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="top-actions">
        <button
          type="button"
          className="round"
          aria-label="Alertes par zone (bientôt disponible)"
          title="Alertes par zone : bientôt disponible"
          disabled
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" />
          </svg>
        </button>
        <span className="round lang" title="Langue : français">
          FR
        </span>
      </div>
    </header>
  );
}
