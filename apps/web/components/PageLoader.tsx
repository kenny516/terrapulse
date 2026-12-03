import { GlobeLoader } from './GlobeLoader';

/** Full-screen wait for pages rendered on the server. */
export function PageLoader({ message }: { message: string }) {
  return (
    <div className="page-loader" role="status">
      <GlobeLoader size={220} />
      <p className="page-loader-text">
        <span className="loading-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        {message}
      </p>
    </div>
  );
}
