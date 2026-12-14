"""Assemble the site data from the supplied Markdown and checked-in sources."""
import json
import math
import re
from pathlib import Path

DESTS = [
    ('scotland', 'Edinburgh', 'Scotland', 'Climb from the Old Town to volcanic viewpoints, follow the Water of Leith into quieter corners, then take the train to castles and coast nearby.'),
    ('england', 'London', 'England', 'Use the Thames to link historic landmarks, galleries and Greenwich, with time for a West End evening and a day out by train.'),
    ('switzerland', 'Interlaken', 'Switzerland', 'Base yourself between Lakes Thun and Brienz for lakeside walks, mountain villages and a high-alpine outing.'),
    ('czechia', 'Prague', 'Czechia', 'Cross the Vltava between the Old Town and the castle district, seek out gardens and hilltop walks, then head out to Bohemian castles.'),
    ('poland', 'Kraków', 'Poland', 'Explore the Old Town, Kazimierz and Podgórze, and set aside time for visits outside the city.'),
    ('italy', 'Rome', 'Italy', 'Pair ancient sites with neighborhood walks, art collections and green spaces, then take the train to the hill towns and ruins nearby.'),
]
# Distances are measured in a straight line from these city-centre points to the farthest pin of each place.
CENTERS = [(55.9533,-3.1883),(51.5074,-.1278),(46.6863,7.8632),(50.0875,14.4213),(50.0617,19.9373),(41.895,12.485)]
MIN_PLACES = 30
LINE = re.compile(r"(\d+)\. \*\*(.*?)\*\* · ([\d.]+) mi — (.*?)(?: _Getting there: (.*?)_)? (\[Source.*)")

ROOT = Path(__file__).resolve().parents[1]

def read_json(name):
    return json.loads((ROOT / "scripts" / name).read_text(encoding="utf-8-sig"))

def miles(a, b):
    """Great-circle distance in miles."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))

def label(distance):
    return f"{distance:.1f}" if distance < 10 else str(int(distance + 0.5))  # half up, like Math.round in app.js

HAUNTED_PREFIX = "Haunted: "  # haunted entries' galleries share recommendation-galleries.json under this prefix

def checked_gallery(galleries, key):
    gallery = galleries.get(key)
    assert gallery, f"{key}: no photo gallery"
    assert gallery["url"].startswith("https://")
    assert len(gallery["photos"]) >= 3, key
    assert len({photo["credit"] for photo in gallery["photos"]}) == len(gallery["photos"]), key
    assert all((ROOT / "dist" / photo["src"].lstrip("/")).is_file() for photo in gallery["photos"]), key
    assert all("lat" in photo for photo in gallery["photos"]), f"{key}: run collect-galleries.py --locations"
    return gallery

def build():
    guide = (ROOT / "Edinburgh-to-Rome-Travel-Guide.md").read_text(encoding="utf-8-sig")
    places = read_json("places.json")
    checked = read_json("coordinates.json")
    photos = read_json("photo-cache.json")
    galleries = read_json("recommendation-galleries.json")
    haunted = read_json("haunted-history.json")
    assert set(haunted) == {dest[0] for dest in DESTS}
    sections = re.split(r"^## ", guide, flags=re.M)[1:]
    assert len(sections) == 6
    destinations, used = [], set()
    for index, (dest, section) in enumerate(zip(DESTS, sections)):
        slug, city, country, intro = dest
        heading, content = section.split("\n", 1)
        assert heading.strip() == f"{city}, {country}"
        items = []
        for line in content.splitlines():
            match = LINE.fullmatch(line)
            if not match:
                assert not re.match(r"\d+\. ", line), f"Unparsed guide line: {line}"
                continue
            num, raw_name, stated, description, transport, raw_links = match.groups()
            name = raw_name.removeprefix("◇ ")
            assert name in places, f"{name}: missing from scripts/places.json"
            assert name not in used, f"{name}: listed twice"
            used.add(name)
            place = places[name]
            sources = [dict(label=label_, url=url) for label_, url in re.findall(r"\[([^\]]+)\]\(<([^>]+)>\)", raw_links)]
            assert sources, name
            pins = [dict(name=pin, **checked[pin]) for pin in place["pins"]]
            assert all(-90 <= p["lat"] <= 90 and -180 <= p["lon"] <= 180 and p["source"] for p in pins), name
            distance = round(max(miles(CENTERS[index], (p["lat"], p["lon"])) for p in pins), 1)
            assert stated == label(distance), f"{name}: the guide says {stated} mi, its farthest pin is {label(distance)} mi from the centre"
            gallery = checked_gallery(galleries, name)
            items.append(dict(rank=int(num), name=name, description=description, quiet=raw_name.startswith("◇ "),
                dayTrip=place["dayTrip"], distance=distance, transport=transport, guides=place.get("guides", []),
                sources=sources, pins=pins, gallery=gallery))
        assert [item["rank"] for item in items] == list(range(1, len(items) + 1)), city
        assert len(items) >= MIN_PLACES, f"{city}: {len(items)} places"
        plan = next((line for line in content.splitlines() if line.startswith("For your **three days")), None)
        hero = photos[slug]
        quiet_photo = photos.get(f"{slug}-quiet")
        assert hero and quiet_photo, city
        for photo in (hero, quiet_photo):
            for key in ("src", "small"):
                if photo.get(key):
                    assert (ROOT / "dist" / photo[key].lstrip("/")).is_file(), photo[key]
        assert any(entry["excursion"] for entry in haunted[slug]), city
        assert any(not entry["excursion"] for entry in haunted[slug]), city
        # Haunted entries are numbered as shown: places in and around the city first, then excursions.
        spooky = []
        for rank, entry in enumerate(sorted(haunted[slug], key=lambda e: e["excursion"]), 1):
            pins = [dict(name=pin, **checked[pin]) for pin in entry["pins"]]
            assert pins and entry["transport"], entry["name"]
            distance = round(max(miles(CENTERS[index], (p["lat"], p["lon"])) for p in pins), 1)
            spooky.append(dict(entry, rank=rank, quiet=False, dayTrip=entry["excursion"], distance=distance,
                               sources=entry["links"], pins=pins, gallery=checked_gallery(galleries, HAUNTED_PREFIX + entry["name"])))
        destinations.append(dict(id=slug, city=city, country=country, intro=intro, center=CENTERS[index],
            hero=hero, quietPhoto=quiet_photo, plan=plan, items=items, haunted=spooky))
    assert used == set(places), f"In places.json but not the guide: {sorted(set(places) - used)}"
    stray = {key for key in galleries if not key.startswith(HAUNTED_PREFIX)} - used
    assert not stray, f"Galleries with no place: {sorted(stray)}"
    assert destinations[2]["plan"]
    target = ROOT / "dist/assets/trip.json"
    target.write_text(json.dumps(destinations, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total = sum(len(d["items"]) for d in destinations)
    for page in [ROOT / "dist/index.html", *(ROOT / "dist").glob("*/index.html")]:
        text = page.read_bytes().decode("utf-8")
        page.write_bytes(re.sub(r"Explore \d+ trip ideas", f"Explore {total} trip ideas", text).encode("utf-8"))
    print(f"Built {len(destinations)} destinations and {total} recommendations")

if __name__ == "__main__":
    build()
