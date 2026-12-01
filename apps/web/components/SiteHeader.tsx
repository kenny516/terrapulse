'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Carte' },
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
          const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
          return (
            <Link key={link.href} href={link.href} aria-current={active ? 'page' : undefined}>
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
