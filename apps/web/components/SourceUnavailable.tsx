'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SiteHeader } from './SiteHeader';

/** Shown when the event's source did not answer: the event may exist, try again. */
export function SourceUnavailable() {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  return (
    <div className="page">
      <SiteHeader variant="page" />
      <main className="page-body narrow">
        <h1>Source momentanément indisponible</h1>
        <p className="muted">
          La source officielle de cet événement n’a pas répondu à temps. Le GDACS met parfois plus
          de 20 secondes à répondre : un nouvel essai fonctionne en général.
        </p>
        <div className="actions">
          <button
            type="button"
            className="pill dark"
            disabled={retrying}
            onClick={() => {
              setRetrying(true);
              router.refresh();
              setTimeout(() => setRetrying(false), 4000);
            }}
          >
            {retrying ? 'Nouvel essai…' : 'Réessayer'}
          </button>
          <Link href="/" className="pill as-link">
            Revenir au globe
          </Link>
        </div>
      </main>
    </div>
  );
}
