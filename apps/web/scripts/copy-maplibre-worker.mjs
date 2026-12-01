// MapLibre 6 ships its web worker as a separate file that it looks for next to
// its own script. Once Next.js bundles the library, that file is not there, so
// we copy it to public/ and point MapLibre at it with setWorkerUrl (lib/maplibre.ts).
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(import.meta.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'));
const target = fileURLToPath(new URL('../public/maplibre-gl-worker.mjs', import.meta.url));
mkdirSync(fileURLToPath(new URL('../public/', import.meta.url)), { recursive: true });
copyFileSync(source, target);
console.log(`Copied MapLibre worker to ${target}`);
