"""Prepare licensed Commons photo sets for scripts/places.json. Review selections before publishing.

python scripts/collect-galleries.py             fill every place with fewer than three photos
python scripts/collect-galleries.py "Name" ...   refetch the named places
python scripts/collect-galleries.py --locations   record where each saved photo was taken
"""
import concurrent.futures
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import threading
import time
import unicodedata
from pathlib import Path
from urllib.parse import quote, unquote, urlencode

from bs4 import BeautifulSoup
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ["TEMP"]) / "trip-commons-cache"
CACHE.mkdir(exist_ok=True)
BASE = "https://commons.wikimedia.org"
TARGET = ROOT / "dist/assets/galleries"
TARGET.mkdir(exist_ok=True)
STAGE = CACHE / "webp-staging"
STAGE.mkdir(exist_ok=True)
SPECS = ROOT / "scripts/places.json"
OUTPUT = ROOT / "scripts/recommendation-galleries.json"

REQUEST_LOCK = threading.Lock()
LAST_REQUEST = {}

def get(url):
    cache = CACHE / hashlib.sha256(url.encode()).hexdigest()
    if cache.exists():
        return cache.read_bytes()
    host = url.split("/")[2]
    with REQUEST_LOCK:
        delay = (0.7 if host == "commons.wikimedia.org" else 0.22) - (time.monotonic() - LAST_REQUEST.get(host, 0))
        if delay > 0:
            time.sleep(delay)
        LAST_REQUEST[host] = time.monotonic()
    response = subprocess.run(["curl.exe", "-fsSL", "--retry", "2", "--retry-max-time", "30", "-A",
                               "EdinburghToRomeBrochure/1.0 (travel brochure; photo attribution research)",
                               "--max-time", "16", url], capture_output=True)
    if response.returncode or not response.stdout:  # never cache a failed or empty (throttled) reply
        return b""
    cache.write_bytes(response.stdout)
    return response.stdout

def category_url(category):
    return BASE + "/wiki/Category:" + quote(category.replace(" ", "_"), safe="'(),")

def search_info(query):
    """A "search:" entry ranks Commons photos by relevance instead of reading a category page."""
    params = dict(action="query", format="json", formatversion=2, generator="search", gsrnamespace=6, gsrlimit=20,
                  gsrsearch=query + " filetype:bitmap", prop="imageinfo", iiprop="size|mime", iiurlwidth=500)
    raw = b""
    for attempt in range(6):
        raw = get(BASE + "/w/api.php?" + urlencode(params))
        if raw:
            break
        time.sleep(15 * (attempt + 1))
    pages = json.loads(raw).get("query", {}).get("pages", []) if raw else []
    candidates = []
    for page in sorted(pages, key=lambda p: p.get("index", 99)):
        info = (page.get("imageinfo") or [{}])[0]
        title = page["title"]
        if info.get("mime") != "image/jpeg" or min(info.get("width", 0), info.get("height", 0)) < 600:
            continue
        if re.search(r"\b(map|plan|plaque|sign|stamp|postcard|engraving|print|satellite|ISS\d*|logo|ticket)\b", title, re.I):
            continue
        candidates.append(dict(file=title, alt=query, caption=title, thumb=info.get("thumburl", ""), score=0))
    url = BASE + "/w/index.php?" + urlencode(dict(search=query, title="Special:MediaSearch", type="image"))
    return "search:" + query, (url, candidates[:12])

def page_info(category):
    if category.startswith("search:"):
        return search_info(category.removeprefix("search:"))
    url = category_url(category)
    data = get(url)
    if not data:
        return category, None
    soup = BeautifulSoup(data, "html.parser")
    canonical = soup.select_one('link[rel=canonical]')
    url = canonical["href"] if canonical else url
    candidates = []
    for node in soup.select(".gallerybox"):
        img = node.select_one("img[data-file-width]")
        a = node.select_one("a.galleryfilename")
        if not img or not a or not a.get("href"):
            continue
        filename = unquote(a["href"].split("/wiki/File:", 1)[-1]).replace("_", " ")
        if not re.search(r"\.(jpe?g|webp)$", filename, re.I):
            continue
        if re.search(r"\b(pietre d.inc(i|ia)ampo|pietre d.inciampo|anaglyph|literary pilgrim|propaganda|map|plan|diagram|poster|stamp|newspaper|screenshot|montage|collage|postcard|locator|facsimile|panorama stitched|logo|ticket|sign|signage|plaque|channel mixer|calco[fg]rafia|grundriss|printed|engraving|bookplate|muffin|schnitzel|cafe|graffiti|menu|print|watercolour|engravings)\b", filename, re.I):
            continue
        width, height = int(img["data-file-width"]), int(img["data-file-height"])
        if min(width, height) < 225:
            continue
        # Prefer photos in a natural landscape aspect ratio and descriptive titles.
        score = 3 if 1.12 <= width / height <= 2.7 else 0
        if re.search(r"\b(DSC|IMG|PXL|DCIM)\b", filename, re.I):
            score -= 2
        if re.search(r"(interior|exterior|façade|facade|waterfall|castle|tunnel|cave|view|garden|gallery|courtyard)", filename, re.I):
            score += 3
        if re.search(r"^(MA\(1829\)|0014|16-5-33|19[0-5]\d|Alois)", filename, re.I):
            score -= 7
        thumb = img.get("srcset", "").split(" ")[0] or img["src"]
        candidates.append(dict(file="File:" + filename, alt=category, caption=Path(filename).stem, thumb=thumb.split("?",1)[0], score=score))
    candidates.sort(key=lambda c: -c["score"])
    return category, (url, candidates[:12])

def meta(batch):
    params = dict(action="query", format="json", formatversion=2, redirects=1, prop="imageinfo",
                  iiprop="url|extmetadata", iiurlwidth=500,
                  iiextmetadatafilter="Artist|LicenseShortName|LicenseUrl|ImageDescription|GPSLatitude|GPSLongitude",
                  titles="|".join(batch))
    raw = b""
    for attempt in range(6):  # Commons throttles bursts of API calls; back off and retry.
        raw = get(BASE + "/w/api.php?" + urlencode(params))
        if raw:
            break
        time.sleep(15 * (attempt + 1))
    if not raw:
        return {}
    result = json.loads(raw)
    return {p["title"]: p["imageinfo"][0] for p in result.get("query", {}).get("pages", []) if "imageinfo" in p}

def clean(html):
    return BeautifulSoup(html, "html.parser").get_text(" ", strip=True) if "<" in html else html.strip()

def camera_location(info):
    """The camera position Commons records for a photo, or None."""
    values = info.get("extmetadata", {})
    try:
        lat = float(values["GPSLatitude"]["value"])
        lon = float(values["GPSLongitude"]["value"])
    except (KeyError, TypeError, ValueError):
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180) or (lat == 0 and lon == 0):
        return None
    return round(lat, 6), round(lon, 6)

def add_locations(result):
    """Record where each saved photo was taken: lat/lon, or null when Commons has no camera position."""
    titles = list(dict.fromkeys("File:" + photo["title"] for entry in result.values() for photo in entry["photos"] if "lat" not in photo))
    infos = {}
    for i in range(0, len(titles), 10):
        infos.update(meta(titles[i:i+10]))
    for entry in result.values():
        for photo in entry["photos"]:
            if "lat" in photo:
                continue
            info = infos.get("File:" + photo["title"])
            if info is None:
                continue  # lookup failed; try again on the next run
            where = camera_location(info)
            photo["lat"], photo["lon"] = where if where else (None, None)

def save_photo(candidate, info, key, idx):
    file = candidate["file"]
    values = info["extmetadata"]
    def field(name):
        return clean(values.get(name, {}).get("value", ""))
    license = field("LicenseShortName")
    author = field("Artist")
    if not (license.startswith(("CC BY", "CC0", "Public domain")) and author):
        return None
    filename = f"{key}-{idx}.webp"
    target = STAGE / filename
    for url in [info.get("thumburl"), candidate["thumb"], info["url"]]:
        if not url:
            continue
        raw = get(url.split("?", 1)[0])
        if not raw:
            continue
        try:
            im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
            im.thumbnail((540,540))
            if min(im.size) < 110:
                continue
            im.save(target, "WEBP", quality=84)
        except (OSError, ValueError):
            continue
        where = camera_location(info)
        return dict(src="/assets/galleries/"+filename, alt=candidate["alt"], title=file.removeprefix("File:"),
                    author=author, license=license, licenseUrl=field("LicenseUrl") or None, credit=info["descriptionurl"],
                    lat=where[0] if where else None, lon=where[1] if where else None)
    return None

def file_key(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")[:48]

def photo_count(entry):
    return len((entry or {}).get("photos", []))

def main():
    places = json.loads(SPECS.read_text(encoding="utf-8-sig"))
    haunted = json.loads((ROOT / "scripts/haunted-history.json").read_text(encoding="utf-8-sig"))
    for entries in haunted.values():  # haunted entries keep their galleries under a "Haunted: " key
        for entry in entries:
            if entry.get("photoCategories"):
                places["Haunted: " + entry["name"]] = dict(photoCategories=entry["photoCategories"])
    result = json.loads(OUTPUT.read_text(encoding="utf8")) if OUTPUT.exists() else {}
    keys = [file_key(name) for name in places]
    assert len(set(keys)) == len(keys), "Two places share a photo file name"
    if sys.argv[1:] == ["--locations"]:
        add_locations(result)
        OUTPUT.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        missing = sum("lat" not in photo for entry in result.values() for photo in entry["photos"])
        located = sum(photo.get("lat") is not None for entry in result.values() for photo in entry["photos"])
        print(f"{located} photos have a camera location; {missing} lookups still to retry")
        return
    wanted = set(sys.argv[1:]) or {name for name in places if photo_count(result.get(name)) < 3}
    tasks = [(name, places[name]["photoCategories"]) for name in places if name in wanted]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        pages = dict(map(page_info, dict.fromkeys(cat for _, row in tasks for cat in row)))
        for name, row in tasks:
            print(name, [(cat, len(pages[cat][1]) if pages[cat] else "-") for cat in row], flush=True)
        files = list(dict.fromkeys(c["file"] for page in pages.values() if page for c in page[1][:7]))
        batches = [files[i:i+10] for i in range(0, len(files), 10)]
        metadata = {k: v for batch in batches for k, v in meta(batch).items()}
        print("Retrieved credits", len(metadata), flush=True)
        def photo_set(task):
            name, row = task
            available = [pages[cat] for cat in row if pages[cat] and pages[cat][1]]
            if not available:
                return None
            photos, used, key = [], set(), file_key(name)
            for index in range(12):
                for _, choices in available:
                    if index >= len(choices) or len(photos) == 3:
                        continue
                    candidate = choices[index]
                    file = candidate["file"]
                    if file in used or file not in metadata:
                        continue
                    used.add(file)
                    photo = save_photo(candidate, metadata[file], key, len(photos)+1)
                    if photo:
                        photos.append(photo)
            return dict(url=available[0][0], photos=photos)
        for (name, _), entry in zip(tasks, pool.map(photo_set, tasks)):
            if entry and (len(entry["photos"]) >= 3 or photo_count(result.get(name)) < 3):
                for photo in entry["photos"]:
                    file = Path(photo["src"]).name
                    (STAGE / file).replace(TARGET / file)
                result[name] = entry
    result = {name: result[name] for name in places if name in result}
    OUTPUT.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Incomplete:", [(name, photo_count(result.get(name))) for name in places if photo_count(result.get(name)) < 3], flush=True)

if __name__ == "__main__":
    main()
