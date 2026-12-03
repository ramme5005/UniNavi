// Copies MapLibre's web-worker into /public so it's served untouched.
// (Vite's dev server injects code into node_modules files, which breaks workers.)
import { copyFile } from 'node:fs/promises'
await copyFile('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/maplibre-gl-worker.mjs')
