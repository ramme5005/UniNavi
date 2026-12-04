# UniNav — Roadmap

A free, open-source campus navigator for the University of Memphis (main campus).
Portfolio project · solo developer · web + mobile · no login · React.

## Key decisions

| Decision | Choice | Why |
|---|---|---|
| Platform | **React PWA** (installable web app) | One codebase runs on desktop and phones, has GPS access, and can be installed to the home screen. Wrap with Capacitor later if you want app-store builds. |
| Language | TypeScript + React + Vite | Catches mistakes early, looks good on a portfolio, fast dev server. |
| Map | **MapLibre GL JS** + **OpenFreeMap** tiles | 100% free, no API key, open source. |
| Building shapes | OpenStreetMap (Overpass API) → `public/data/buildings.geojson` | Free, accurate footprints for UofM. |
| Building details | Scraped from **public** memphis.edu pages → `public/data/building-info.json` | Hours, departments, phone numbers. |
| Routing | Custom walking-path graph + A* in the browser | Campus is small; uses footpaths Google ignores. No server needed. |
| Street view | **Mapillary** (free, existing imagery) | Free API with a token; coverage may be patchy, so the button only shows where imagery exists. |
| Parking | Lots and permit zones from the public UofM Parking pages, drawn as map polygons | Live space counts aren't public, so it's static data. |
| Hosting | GitHub Pages / Netlify / Vercel (free) | A static site, so there's no backend to pay for. |

> **TigerZone note:** TigerZone needs a UofM login. Scraping pages behind a login usually breaks the
> university's terms of use, and the app couldn't do it without your password. UniNav will use only
> **public** pages (memphis.edu building directory, Parking & Transportation Services, campus map).

## Phase 1 — Campus map (MVP)
- [x] Project setup (React + Vite + TypeScript + MapLibre)
- [x] Map centered on main campus, limited to the campus area
- [x] Building footprints from OpenStreetMap
- [x] Hover card (desktop) / tap card (mobile) with the building name
- [x] Building detail panel: photo, abbreviation, address, floor-plans link, departments with rooms & phones (scraped from the public UofM campus map, 61/81 buildings linked to map shapes)
- [ ] Link the remaining 20 UofM buildings (CERI houses, Honors Hall, Wellness Center, Clock Tower, Information Hub…) via `data/manual-matches.json` or by drawing their outlines
- [ ] Building hours (not on the campus map pages — needs another public source)
- [x] Search: building names, abbreviations ("FIT"), departments, room codes ("DH 214"), typo-tolerant; flies to and outlines the building
- [x] Category tiles: Library, Academic, Dining, Housing, Parking (dims other buildings, frames the category) — Athletics still to do
- [x] "My location" button + blue dot with accuracy halo

## Phase 2 — Parking (your priority feature)
- [x] 43 lots scraped from UofM Parking & Transportation (permit types, spaces, gated, evening access, visitor rates)
- [x] Lots as numbered dots coloured by permit type (General / Priority / Resident / Visitor)
- [x] "My permit" picker (remembered in the browser) — other lots fade out; "After 4:30 pm" and "Accessible" filters
- [x] Lot details panel with a "you can / can't park here" verdict
- [x] "Parking nearby" in each building panel: 3 closest valid lots + walking time
- [ ] Place the 17 lots without a location (resident halls, unnamed priority lots, Conlee, Statesman, Info Center…) in `data/parking-locations.json` — Alt+click the map in dev to get coordinates
- [ ] Verify "likely"/"approximate" lot positions on campus
- [ ] Draw lot outlines (polygons) instead of dots
- [ ] Game-day / event closure notices (editable JSON file)

## Phase 3 — Navigation tracker
- [x] Walking path network from OSM footways, sidewalks and crossings (`npm run fetch:paths`) — hand-drawn shortcuts still to do
- [x] A* routing in the browser between your location, any building or lot
- [x] Route line + turn-by-turn steps panel
- [x] Accessible route option (avoid steps)
- [x] Live tracking: follows GPS, ETA, re-routes when 35 m off-path; "Preview walk" simulation
- [ ] "Arrived — entrance on your right" alert
- [ ] Drive → park → walk combined route

## Phase 4 — Street view
- [ ] Mapillary viewer in a panel / full screen
- [ ] "Street view" button on building cards where imagery exists
- [ ] Drag the person icon onto the map to open the nearest image
- [ ] Mini-map showing where you are and which way you're facing

## Phase 5 — Polish & portfolio
- [x] Modern redesign: navy header, category tiles, bottom tabs (Map / Explore / Saved / Profile), bottom sheet on phones
- [x] 3D campus map: extruded buildings, softer basemap colours, category colour-coding, 2D/3D toggle, compass
- [x] Login, sign-up, password reset (Supabase Auth); permit synced to the profile
- [ ] PWA: install prompt, offline caching of map + data
- [ ] Dark mode, high contrast, keyboard + screen-reader support
- [ ] Shareable links (`?building=dunn-hall`)
- [x] Saved places + recent destinations (Supabase account; app still works without login)
- [ ] Deploy to a free host, write the README with screenshots and a demo GIF

## Stretch ideas
- Campus shuttle (Tiger Ride) routes and stops
- Emergency call boxes and a night "well-lit" route
- Today's events by building
- Indoor floor plans for a few major buildings
