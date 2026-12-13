# Edinburgh to Rome

A static travel brochure for April–May 2027. The homepage, country guides and trip map live under dist/.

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

The place names in scripts/places.txt match the guide’s rankings in trip order. In a multi-stop entry, the first pin is the starting point. scripts/coordinates.json stores the checked coordinates and their provenance. scripts/photo-cache.json stores each image’s source, license, author and alternative text. The site publishes photo credits in its footer.

The Haunted history tabs use scripts/haunted-history.json for sourced visits, local folklore, and transport information. Rebuild after editing any entry.

The original recommendations use scripts/recommendation-galleries.json for the online gallery links and image credits. The WebP thumbnails live in dist/assets/galleries. Rebuild after updating a gallery.
