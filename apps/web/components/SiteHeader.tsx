'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

const LINKS = [
  { href: '/', label: 'Carte', hint: 'Le globe des événements' },
  { href: '/evenements', label: 'Événements', hint: 'La liste, des plus graves aux moins graves' },
  { href: '/sources', label: 'Sources', hint: 'D’où viennent les données' },
  { href: '/developpeurs', label: 'API', hint: 'Les données en GeoJSON, sans compte' },
];

function isActive(href: string, pathname: string) {
  if (href === '/') return pathname === '/';
  if (href === '/evenements') return pathname === '/evenements';
  return pathname.startsWith(href);
}

/**
 * Menu of the home screen on a phone, where the navigation links have no room.
 * Closes on a link, on Escape and on a tap outside.
 */
function MobileMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div className="mobile-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="round menu-toggle"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
        onClick={() => setOpen((value) => !value)}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 8h16M4 16h16" />}
        </svg>
      </button>
      <nav id={menuId} className="mobile-menu-panel" aria-label="Menu" hidden={!open}>
        {LINKS.map((link) => (
          <Link
            key={link.href}
            className="mobile-menu-link"
            href={link.href}
            aria-current={isActive(link.href, pathname) ? 'page' : undefined}
            onClick={() => setOpen(false)}
          >
            <span className="mobile-menu-label">{link.label}</span>
            <span className="mobile-menu-hint">{link.hint}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

/**
 * - `home`: in the page flow, as in the design of the main screen.
 * - `floating`: over a full-screen map (event detail view).
 * - `page`: content pages.
 */
export function SiteHeader({ variant = 'page' }: { variant?: 'home' | 'floating' | 'page' }) {
  const pathname = usePathname();
  return (
    <header className={`topbar ${variant}`}>
      <Link href="/" className="brand">
        <span className="brand-mark" aria-hidden="true">
          <span />
        </span>
        Terrapulse
      </Link>
      <nav className="nav" aria-label="Navigation principale">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive(link.href, pathname) ? 'page' : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="top-actions">
        <button
          type="button"
          className="round alerts"
          aria-label="Alertes par zone : bientôt disponible"
          aria-disabled="true"
          title="Alertes par zone : bientôt disponible"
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
        {variant === 'home' && <MobileMenu pathname={pathname} />}
      </div>
    </header>
  );
}
