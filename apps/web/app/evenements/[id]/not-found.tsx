import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';

export default function EventNotFound() {
  return (
    <div className="page">
      <SiteHeader variant="page" />
      <main className="page-body narrow">
        <h1>Événement introuvable</h1>
        <p className="muted">
          Cet événement n’est plus dans les flux des sources officielles, ou le lien est incorrect.
        </p>
        <Link href="/" className="pill as-link">
          Revenir au globe
        </Link>
      </main>
    </div>
  );
}
