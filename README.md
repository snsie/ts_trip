# Edinburgh to Rome

A static travel brochure for April–May 2027. The homepage, country guides and trip map live under dist/.

Every push to `main` rebuilds the guide and publishes `dist/` to [GitHub Pages](https://snsie.github.io/ts_trip/).

## Preview locally

From the ts_trip directory, run:

```powershell
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8765/. The map loads OpenStreetMap tiles over the internet. The guide, photographs, coordinates, fonts and Leaflet are served locally.

## Update the guide

The deployed pages all read dist/assets/trip.json. To regenerate it, edit Edinburgh-to-Rome-Travel-Guide.md in the workspace root, then run:

```powershell
python scripts/build.py
```

Each city lists at least 30 places in and around it, including day trips by public transport, ranked by how consistently tourist guides recommend them. A guide line reads:

```
4. **◇ Place name** · 9.5 mi — Description. _Getting there: Transport note._ [Source](<https://…>)
```

The distance is the straight-line distance in miles from the city centre (`CENTERS` in scripts/build.py) to the place's farthest map pin. The build checks the figure in the guide against the pins and tells you the correct value if they disagree.

scripts/places.json is keyed by place name, in guide order. Each entry lists the map pins (the first pin is the starting point), whether it is a day trip, the Wikimedia Commons categories for its photos, and the tourist guides that recommend it. scripts/coordinates.json stores the checked coordinates and their provenance. scripts/photo-cache.json stores each image’s source, license, author and alternative text. The site publishes photo credits in its footer.

The Haunted history tabs use scripts/haunted-history.json for sourced visits, local folklore and transport. Each entry lists its map pins (keys in scripts/coordinates.json; for a tour, the first pin is the meeting point), a `transport` line, and `photoCategories` for its gallery, which is stored in scripts/recommendation-galleries.json under `Haunted: <name>`. Haunted entries show the same distance, map and photo presentation as the city guide. Rebuild after editing any entry.

scripts/recommendation-galleries.json holds each place's online gallery link and image credits, keyed by place name. The WebP thumbnails live in dist/assets/galleries. To add photos for new places, run `python scripts/collect-galleries.py`. It fills every place with fewer than three photos from the categories in scripts/places.json; pass place names to refetch particular ones. A source can be a Commons category or a Commons file search written as `search:QUERY`. Then run `python scripts/collect-galleries.py --locations` to record where each photo was taken. Each photo links to that spot on OpenStreetMap, or to the place's first pin when Commons has no camera position. Review the photos, then rebuild.

Add location is available on city guides and the trip map. Added locations, visit notes, and edits are saved in the current browser’s local storage for this site. The local preview and hosted site have separate browser storage.
