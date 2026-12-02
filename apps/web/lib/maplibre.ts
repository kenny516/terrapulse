/** Path of the worker file copied to public/ by scripts/copy-maplibre-worker.mjs. */
const WORKER_PATH = '/maplibre-gl-worker.mjs';

/**
 * Loads MapLibre in the browser and tells it where its web worker lives.
 * Without this, MapLibre 6 looks for the worker next to the bundled chunk,
 * gets a 404, and renders nothing.
 */
export async function loadMapLibre() {
  const maplibre = await import('maplibre-gl');
  maplibre.setWorkerUrl(`${WORKER_PATH}?v=${maplibre.getVersion()}`);
  return maplibre;
}
