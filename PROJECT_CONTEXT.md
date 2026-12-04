# UniNav — Project Context

A single place for the decisions, architecture and progress behind UniNav, so anyone (or any AI assistant)
picking the project up can get oriented quickly. Feature checklist lives in [ROADMAP.md](ROADMAP.md).

## What it is

UniNav is a campus navigator for the **University of Memphis (main campus)** — a Google-Maps-style web app
with building details, search, parking, and walking directions. It's a solo **portfolio project**, free and
open source, built for everyone (students, staff, visitors) on both desktop and phones.

## Key decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Framework | React 19 + Vite + TypeScript | Popular, fast dev loop, good for a portfolio |
| Map engine | MapLibre GL JS v6 | Free/open source, vector tiles, 3D extrusions |
| Basemap | OpenFreeMap "liberty" style | Free, no API key; restyled in code for a softer look |
| Building shapes & walking paths | OpenStreetMap (Overpass API) | Free, detailed for campus |
| Building details | Scraped from the public UofM campus map | Official names, abbreviations, photos, departments, rooms |
| Parking | Scraped from UofM Parking & Transportation pages | Parking is the priority feature |
| TigerZone | Not scraped | Requires login |
| Routing | Our own A* in the browser over the OSM walking graph | No paid routing API; works offline once loaded |
| Accounts & storage | Supabase (Auth + Postgres with RLS) | Free tier; email/password login |
| Login required? | No — accounts are optional | Map, search, parking, directions all work logged out |
| Hosting | Vercel (static Vite build) | Free, deploys from GitHub |
| Scope | Main campus only | Keep data quality high |
| Git author | Ramesh `<ramme5005@gmail.com>` | Owner's choice |

## Architecture

```
scripts/ (Node, run by hand: `npm run data`)      public/data/ (static JSON the app loads)
  fetch-buildings.mjs  OSM buildings ───────────▶  buildings.geojson
  fetch-paths.mjs      OSM footways/sidewalks ──▶  paths.json  (compact walking graph)
  scrape-uofm.mjs      UofM campus map ─────────▶  uofm-buildings.json (+ data/uofm-special.json)
  match-buildings.mjs  OSM ⇄ UofM matching ─────▶  campus.geojson, search-index.json
  scrape-parking.mjs   UofM parking pages ──────▶  data/parking-lots.scraped.json
  build-parking.mjs    + data/parking-locations ▶  parking.json

src/ (React app)
  main.tsx               AuthProvider → App
  App.tsx                state: tab, selection, directions, parking, permit, camera
  Shell.tsx              Header (search + avatar), category tiles, bottom TabBar
  CampusMap.tsx          MapLibre map: 3D buildings, basemap restyle, hover/click, camera moves
  MapControls.tsx        2D/3D toggle, compass, zoom, "my location"
  ParkingLayer.tsx       lot markers filtered by permit / evening / accessible
  RouteLayer.tsx         route line + "you are here" dot
  Directions.tsx         origin/destination, steps, live navigation, "Preview walk"
  routing.ts             graph loading, A*, turn-by-turn steps, progress on route
  useGeolocation.ts      watchPosition wrapper
  BuildingPanel / LotPanel   detail sheets with Directions + Save
  pages/                 ExplorePage, SavedPage, ProfilePage (login / sign-up / reset)
  auth/                  AuthProvider (Supabase session + profile), useUserPlaces (saved + recents)
  lib/supabase.ts        Supabase client (null when env vars are missing)

supabase/migrations/     database schema (profiles, saved_places, recent_destinations + RLS)
```

**Data flow.** The app is fully static: it fetches the JSON in `public/data/` at runtime. Re-running the
scripts and committing the output is how data gets updated. Only accounts talk to a backend (Supabase).

**Layout.** Desktop: 400 px sidebar (header, categories, content, tab bar) beside the map. Phones (≤ 760 px):
full-screen map, header and category chips on top, a bottom sheet for details/directions, a fixed tab bar.
State classes on `.app`: `tab-*`, `has-detail`, `home-open`, `navigating` (don't reuse sheet class names here).

**Map camera.** Never pass `padding` to `easeTo`/`flyTo` (MapLibre keeps it and adds it to later fits); use
`offset` for moves and `padding` only in `fitBounds`. `visiblePadding()` measures the real header/sheet.

## Supabase

- Project: `uninav` (Ramesh Org, us-east-1, free tier). Schema in `supabase/migrations/`.
- Tables: `profiles` (display name, parking permit), `saved_places`, `recent_destinations` — all with
  row-level security so each user only sees their own rows. A trigger creates the profile on sign-up.
- Env vars (in `.env.local`, never committed; template in `.env.example`):
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key — safe in the browser).
- Auth → URL Configuration: Site URL and redirect URLs must include `http://localhost:5173` and the
  deployed Vercel URL, or email confirmation/reset links land in the wrong place.
- Email confirmation is on; Supabase's built-in email sender is rate-limited (a few emails per hour).

## Running it

```
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + production build into dist/
npm run data         # re-fetch/scrape all data (slow, polite delays)
```

## Progress

- **Done:** campus map with OSM buildings; UofM details (61/81 buildings linked); search (names,
  abbreviations, departments, room codes, typo-tolerant); parking (43 lots, permit filter, evening and
  accessible filters, nearby parking); walking directions with turn-by-turn, re-routing, avoid-stairs and
  preview walk; modern redesign (navy header, category tiles, bottom tabs, bottom sheet on phones);
  3D map with category colour-coding; login/sign-up/password reset; saved places and recents.
- **Deployed:** https://uninavi-tan.vercel.app (Vercel project `uninavi`, team GuessMe). Every push to
  `main` deploys to production automatically; Supabase env vars are set in the Vercel project.
- **Next:** link the remaining 20 UofM buildings; place 17 parking lots without locations; street view
  (Mapillary); PWA/offline; shareable links; building hours; code-split the large JS bundle.

## Known limitations

- Building heights are estimates (OSM floors × 4 m, otherwise ~16 m for university buildings).
- Parking lot positions were georeferenced from the official map; some are "approximate".
- Walking directions only cover the campus area; off-campus users can pick a starting building.
