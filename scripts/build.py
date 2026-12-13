"""Assemble the site data from the supplied Markdown and checked-in sources."""
import json
import re
from pathlib import Path

DESTS = [
    ('scotland', 'Edinburgh', 'Scotland', 8, 'Climb from the Old Town to volcanic viewpoints, then follow the Water of Leith into quieter corners of the city.'),
    ('england', 'London', 'England', 9, 'Use the Thames to link historic landmarks, galleries and Greenwich, with time for a West End evening.'),
    ('switzerland', 'Interlaken', 'Switzerland', 7, 'Base yourself between Lakes Thun and Brienz for lakeside walks, mountain villages and a high-alpine outing.'),
    ('czechia', 'Prague', 'Czechia', 9, 'Cross the Vltava between the Old Town and the castle district, then seek out gardens and hilltop walks.'),
    ('poland', 'Kraków', 'Poland', 10, 'Explore the Old Town, Kazimierz and Podgórze, and set aside time for visits outside the city.'),
    ('italy', 'Rome', 'Italy', 7, 'Pair ancient sites with neighborhood walks, art collections and green spaces across Rome.'),
]
DAY_TRIPS = {"switzerland": {1, 2, 3, 5, 7, 8, 9}, "poland": {5, 6}}
CENTERS = [(55.9533,-3.1883),(51.5074,-.1278),(46.6863,7.8632),(50.0875,14.4213),(50.0617,19.9373),(41.895,12.485)]

ROOT = Path(__file__).resolve().parents[1]

def read_json(name):
    return json.loads((ROOT / "scripts" / name).read_text(encoding="utf-8-sig"))

def build():
    guide = (ROOT / "Edinburgh-to-Rome-Travel-Guide.md").read_text(encoding="utf-8-sig")
    specs = (ROOT / "scripts/places.txt").read_text(encoding="utf-8-sig").splitlines()
    checked = read_json("coordinates.json")
    photos = read_json("photo-cache.json")
    galleries = read_json("recommendation-galleries.json")
    assert len(galleries) == 60
    haunted = read_json("haunted-history.json")
    assert set(haunted) == {dest[0] for dest in DESTS}
    sections = re.split(r"^## ", guide, flags=re.M)[1:]
    assert len(specs) == 60 and len(sections) == 6
    destinations = []
    for index, (dest, section) in enumerate(zip(DESTS, sections)):
        slug, city, country, quiet_rank, intro = dest
        heading, content = section.split("\n", 1)
        assert heading.strip() == f"{city}, {country}"
        items = []
        for line in content.splitlines():
            match = re.fullmatch(r"(\d+)\. \*\*(.*?)\*\* — (.*?) (\[Source.*)", line)
            if not match:
                continue
            num, raw_name, description, raw_links = match.groups()
            rank = int(num)
            names = [s.split("|")[0] for s in specs[10 * index + rank - 1].split(">")]
            sources = [dict(label=label, url=url) for label, url in re.findall(r"\[([^\]]+)\]\(<([^>]+)>\)", raw_links)]
            assert sources
            pins = [dict(name=name, **checked[name]) for name in names]
            assert all(-90 <= p["lat"] <= 90 and -180 <= p["lon"] <= 180 and p["source"] for p in pins)
            gallery = galleries[10 * index + rank - 1]
            assert gallery["url"].startswith("https://")
            assert len(gallery["photos"]) >= 3
            assert len({photo["credit"] for photo in gallery["photos"]}) == len(gallery["photos"])
            assert all((ROOT / "dist" / photo["src"].lstrip("/")).is_file() for photo in gallery["photos"])
            items.append(dict(rank=rank, name=raw_name.removeprefix("◇ "), description=description,
                quiet=raw_name.startswith("◇ "), dayTrip=rank in DAY_TRIPS.get(slug, set()),
                sources=sources, pins=pins, gallery=gallery))
        assert [item["rank"] for item in items] == list(range(1,11)), city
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
        destinations.append(dict(id=slug, city=city, country=country, intro=intro, center=CENTERS[index],
            hero=hero, quietPhoto=quiet_photo, quietRank=quiet_rank, plan=plan, items=items, haunted=haunted[slug]))
    assert sum(item["quiet"] for d in destinations for item in d["items"]) == 21
    assert destinations[2]["plan"]
    target = ROOT / "dist/assets/trip.json"
    target.write_text(json.dumps(destinations, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Built {len(destinations)} destinations and {sum(len(d['items']) for d in destinations)} recommendations")

if __name__ == "__main__":
    build()


