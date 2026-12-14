import { manageLocations } from './added-locations.js';

const siteRoot = new URL('../', import.meta.url).pathname;
const destinations = await fetch(new URL('./trip.json', import.meta.url)).then(response => response.json());
const segment = location.pathname.slice(siteRoot.length).split('/')[0].replace(/\.html$/, '');
const destination = destinations.find(stop => stop.id === segment);
const tripMap = segment === 'map';
const haunted = Boolean(destination && new URLSearchParams(location.search).get('view') === 'haunted');
const mapPage = Boolean(destination) || tripMap;
const app = document.querySelector('#app');
const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ({
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>',
  pin:'<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  calendar:'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3v5m8-5v5M4 11h16"/>'
})[name] + '</svg>';
const href = stop => siteRoot + stop.id + '/';
const keyOf = item => item.added ? item.id : item.rank;
const cardId = item => (item.added ? 'added-' : haunted ? 'haunted-' : 'place-') + keyOf(item);
const addLocationButton = '<button type="button" class="button add-location" data-add-location>+ Add location</button>';
const listOf = stop => haunted ? stop.haunted : stop.items;
const credit = photo => '<a href="' + esc(photo.credit) + '" target="_blank" rel="noopener">' + esc(photo.author) + '</a> · ' + (photo.licenseUrl ? '<a href="' + esc(photo.licenseUrl) + '">' + esc(photo.license) + '</a>' : esc(photo.license)) + ' · resized';
const image = (photo, eager = false, card = false) => photo ? '<img src="' + esc(siteRoot + (card && photo.small || photo.src).replace(/^\//, '')) + '" alt="' + esc(photo.alt) + '" ' + (eager ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async">' : '';
const miles = item => (item.distance < 10 ? item.distance.toFixed(1) : Math.round(item.distance)) + ' mi';
const cityOf = item => destinations.find(stop => stop.items.includes(item) || stop.haunted.includes(item));
const distanceBadge = item => '<span class="badge distance" title="Straight-line distance from central ' + esc(cityOf(item).city) + '">' + miles(item) + ' from centre</span>';
const badge = item => distanceBadge(item) + (item.quiet ? '<span class="badge quiet">◇ Quieter pick</span>' : '') + (item.dayTrip ? '<span class="badge excursion">Day trip</span>' : '');
const decorate = text => esc(text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
const totalPlaces = destinations.reduce((sum, stop) => sum + stop.items.length, 0);
const navigation = destinations.map(stop => '<a href="' + href(stop) + '" ' + (stop === destination ? 'aria-current="page"' : '') + '>' + stop.city + '</a>').join('');
document.title = (destination ? (haunted ? 'Haunted history in ' : '') + destination.city + ', ' + destination.country + ' | ' : tripMap ? 'Trip Map | ' : '') + 'Edinburgh to Rome';
document.querySelector('header').innerHTML = '<div class="nav wrap"><a class="brand" href="' + siteRoot + '">' + icon('compass') + '<span>Edinburgh <i>to</i> Rome</span></a><nav aria-label="Main navigation"><details class="menu"><summary>Destinations <span aria-hidden="true">⌄</span></summary><div>' + navigation + '</div></details><a class="nav-map" href="' + siteRoot + 'map/" ' + (tripMap ? 'aria-current="page"' : '') + '>' + icon('map') + ' Trip map</a></nav></div>';
document.querySelector('footer').innerHTML = '<div class="wrap footer-top"><a class="brand" href="' + siteRoot + '">' + icon('compass') + '<span>Edinburgh <i>to</i> Rome</span></a><p>April–May 2027</p><a href="' + siteRoot + 'map/">Trip map</a></div><div class="wrap"><details class="credits"><summary>Photography credits</summary><ul>' + destinations.flatMap(stop => [stop.hero, stop.quietPhoto].filter(Boolean)).map(photo => '<li>' + esc(photo.title) + ' · ' + credit(photo) + '</li>').join('') + '</ul></details></div>';

function hero(stop) {
  return '<section class="hero ' + (stop ? 'local-hero' : 'home-hero') + '">' + image((stop || destinations[0]).hero, true) +
    '<div class="hero-shade"></div><div class="wrap hero-copy">' +
    (stop ? '<p class="eyebrow">' + stop.country + ' <span> / </span> April–May 2027</p><h1>' + stop.city + '</h1><p class="hero-intro">' + stop.intro + '</p><div class="hero-actions">' + (haunted ? '<a class="button primary" href="#haunted-history">Browse haunted history</a><a class="button ghost" href="' + href(stop) + '">City guide</a>' : '<a class="button primary" href="#recommendations">Explore the guide</a><a class="button ghost" href="#local-map">' + icon('map') + ' Local map</a>') + '</div>' :
      '<p class="eyebrow"><span></span> A SPRING JOURNEY THROUGH EUROPE</p><h1>Edinburgh <em>to</em><br> Rome</h1><p class="hero-intro">Six destinations, from Scotland’s capital to the heart of Italy. Explore ' + totalPlaces + ' places to visit in and around each city.</p><div class="hero-actions"><a class="button primary" href="#destinations">Explore destinations</a><a class="button ghost" href="' + siteRoot + 'map/">' + icon('map') + ' Open trip map</a></div>') +
    '</div><span class="photo-tag">' + icon('pin') + ' ' + (stop || destinations[0]).city + ', ' + (stop || destinations[0]).country + '</span></section>';
}
function home() {
  return hero() + '<div class="trip-summary wrap"><span>' + icon('calendar') + ' April–May 2027</span><span>' + icon('pin') + ' 6 destinations</span><span>' + icon('compass') + ' ' + totalPlaces + ' recommendations</span></div>' +
    '<section id="destinations" class="wrap destination-section"><div class="section-heading"><div><p class="eyebrow">THE ROUTE</p><h2>Explore the destinations</h2></div><p>Follow the trip in order, or choose a city to see what’s nearby.</p></div><div class="destination-grid">' +
      destinations.map(stop => '<a class="destination-card" href="' + href(stop) + '">' + image(stop.hero, false, true) + '<div class="destination-shade"></div><div class="destination-caption"><span>' + stop.country + '</span><h3>' + stop.city + '</h3></div></a>').join('') +
    '</div></section><section class="map-banner wrap"><div><p class="eyebrow">PLAN TOGETHER</p><h2>See the whole trip on a map</h2><p>Find places close to each other and see which outings take you beyond the city.</p></div><a class="button primary" href="' + siteRoot + 'map/">' + icon('map') + ' Open trip map</a></section>';
}
function mapPanel() {
  return '<div id="map-panel" tabindex="-1" role="region" aria-label="' + (destination ? destination.city : 'Full trip') + ' interactive map"></div><p class="map-note">' + (haunted ? 'Numbered pins match the haunted places listed.' : '◇ Quieter pick <span>·</span> + Added location <span>·</span> Numbered pins match the guide rankings.') + '</p>';
}
function toggle() {
  return '<label class="filter"><input id="quiet-only" type="checkbox"> Quieter picks only</label>';
}
function sorter() {
  return '<label class="filter sort">Sort by <select id="sort-order"><option value="rank">Guide ranking</option><option value="distance">Distance from centre</option></select></label>';
}
function photoGallery(item) {
  const gallery = item.gallery;
  if (!gallery) return '';
  // Each photo opens OpenStreetMap where it was taken, or at the place's pin when Commons has no camera position.
  const spot = photo => photo.lat != null ? {lat: photo.lat, lon: photo.lon, taken: true} : {lat: item.pins[0].lat, lon: item.pins[0].lon, taken: false};
  const mapLink = ({lat, lon}) => 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=17/' + lat + '/' + lon;
  return '<section class="place-photos" aria-label="Photos of ' + esc(item.name) + '">' +
    '<div class="photo-strip">' + gallery.photos.map(photo => {
      const where = spot(photo);
      const label = (where.taken ? 'Show where this photo was taken: ' : 'Show on map: ') + photo.alt;
      return '<a href="' + mapLink(where) + '" target="_blank" rel="noopener" data-taken="' + where.taken + '" aria-label="' + esc(label) + '" title="' + esc(where.taken ? 'Where this photo was taken' : 'Location of ' + item.pins[0].name) + '">' +
        image(photo) + '</a>';
    }).join('') + '</div>' +
    '<div class="gallery-actions"><a href="' + esc(gallery.url) + '" target="_blank" rel="noopener">View online gallery</a>' +
    '<details><summary>Photo credits</summary><ol>' +
    gallery.photos.map(photo => '<li><span>' + esc(photo.title) + '</span><br>' + credit(photo) + '</li>').join('') +
    '</ol></details></div></section>';
}
function recommendation(item) {
  return '<article class="recommendation" id="' + cardId(item) + '" tabindex="-1" data-item="' + item.rank + '" data-distance="' + item.distance + '" data-quiet="' + item.quiet + '">' +
    '<div class="rec-body"><div class="rank">' + String(item.rank).padStart(2,'0') + '</div><div class="rec-text"><div class="badges">' + badge(item) + '</div><h3>' + esc(item.name) + '</h3><p>' + decorate(item.description) + '</p>' +
    (item.pins.length > 1 ? '<p class="stops"><strong>Start:</strong> ' + esc(item.pins[0].name) + ' <span>·</span> ' + item.pins.slice(1).map(pin => esc(pin.name)).join(' · ') + '</p>' : item.pins[0].name !== item.name ? '<p class="stops"><strong>Map point:</strong> ' + esc(item.pins[0].name) + '</p>' : '') +
    (item.transport ? '<p class="stops getting-there"><strong>Getting there:</strong> ' + esc(item.transport) + '</p>' : '') +
    (item.guides.length ? '<p class="stops guides"><strong>Recommended by:</strong> ' + item.guides.map(esc).join(', ') + '</p>' : '') +
    '<div class="rec-actions"><button type="button" data-show="' + destination.id + ':' + item.rank + '">' + icon('pin') + ' Show on map</button>' +
    item.sources.map(source => '<a href="' + esc(source.url) + '" target="_blank" rel="noopener">' + esc(source.label) + '</a>').join('') + '</div></div></div>' + photoGallery(item) + '</article>';
}
function local() {
  const next = destinations[destinations.indexOf(destination) + 1];
  return '<section class="wrap local-layout" id="recommendations"><div><p class="eyebrow">THE GUIDE</p><h2>Things to do in and around ' + destination.city + '</h2><div class="list-controls">' + toggle() + sorter() + addLocationButton + '</div>' + '<p id="result-count" aria-live="polite"></p>' +
  (destination.plan ? '<aside class="plan"><h3>Three days based in Interlaken</h3><p>' + decorate(destination.plan) + '</p></aside>' : '') +
  '<section id="added-locations" aria-label="Added locations" hidden></section><div class="recommendations">' + destination.items.map(recommendation).join('') + '</div></div><aside class="local-map" id="local-map"><p class="eyebrow">EXPLORE BY LOCATION</p><h2>' + destination.city + ' map</h2>' + mapPanel() + '</aside></section>' +
  '<div class="wrap next-stop"><a href="' + siteRoot + '#destinations">All destinations</a>' + (next ? '<a href="' + href(next) + '">Next stop · ' + next.city + '</a>' : '<a href="' + siteRoot + 'map/">Trip map</a>') + '</div>';
}
function cityTabs() {
  const url = href(destination);
  return '<div class="city-tab-bar" id="city-sections"><nav class="wrap city-tabs" aria-label="' + destination.city + ' guide sections">' +
    '<a href="' + url + '#city-sections" ' + (!haunted ? 'aria-current="page"' : '') + '>City guide</a>' +
    '<a href="' + url + '?view=haunted#city-sections" ' + (haunted ? 'aria-current="page"' : '') + '>Haunted history</a></nav></div>';
}
function hauntedCard(entry) {
  const pin = entry.pins[0];
  const place = entry.pins.length > 1 ? '<p class="stops"><strong>Start:</strong> ' + esc(pin.name) + ' <span>·</span> ' + entry.pins.slice(1).map(p => esc(p.name)).join(' · ') + '</p>' :
    pin.name !== entry.name ? '<p class="stops"><strong>Map point:</strong> ' + esc(pin.name) + '</p>' : '';
  return '<article class="haunted-card" id="' + cardId(entry) + '" tabindex="-1" data-item="' + entry.rank + '" data-distance="' + entry.distance + '" data-quiet="false">' +
    '<div class="haunted-body"><div class="haunted-head"><span class="rank">' + String(entry.rank).padStart(2,'0') + '</span><p class="haunted-kind">' + esc(entry.kind) + '</p></div>' +
    '<div class="badges">' + distanceBadge(entry) + (entry.excursion ? '<span class="badge excursion">Excursion</span>' : '') + '</div>' +
    '<h4>' + esc(entry.name) + '</h4><p class="haunted-area">' + icon('pin') + esc(entry.area) + '</p><p>' + esc(entry.description) + '</p>' + place +
    '<p class="haunted-transport"><strong>Getting there</strong> ' + esc(entry.transport) + '</p>' +
    '<div class="haunted-links"><button type="button" data-show="' + destination.id + ':' + entry.rank + '">' + icon('pin') + ' Show on map</button>' +
    entry.links.map(link => '<a href="' + esc(link.url) + '" target="_blank" rel="noopener">' + esc(link.label) + '</a>').join('') + '</div></div>' +
    photoGallery(entry) + '</article>';
}
function hauntedHistory() {
  const group = (title, entries) => '<section class="haunted-group"><h3>' + title + '</h3><div class="haunted-grid">' + entries.map(hauntedCard).join('') + '</div></section>';
  const entries = destination.haunted;
  return '<section class="wrap local-layout haunted-page" id="haunted-history"><div><p class="eyebrow">HISTORY & FOLKLORE</p><h2>Haunted history</h2>' +
    '<p class="haunted-intro">Ghost tours, local legends, and places with a darker history. Check the linked operators for April–May 2027 departures.</p>' +
    '<div class="list-controls">' + sorter() + '</div><p id="result-count" aria-live="polite"></p>' +
    group('In and around ' + destination.city, entries.filter(entry => !entry.excursion)) +
    group('Excursions from ' + destination.city, entries.filter(entry => entry.excursion)) +
    '</div><aside class="local-map" id="local-map"><p class="eyebrow">EXPLORE BY LOCATION</p><h2>Haunted ' + destination.city + '</h2>' + mapPanel() + '</aside></section>';
}
function fullMap() {
  return '<section class="wrap trip-map-page"><p class="eyebrow">APRIL–MAY 2027</p><h1>Trip map</h1><p class="map-intro">Choose a destination on the map or in the filter to see its recommendations.</p><div class="map-controls"><label>Destination <select id="destination-filter"><option value="">All destinations</option>' +
    destinations.map(stop => '<option value="' + stop.id + '">' + stop.city + ', ' + stop.country + '</option>').join('') +
    '</select></label>' + toggle() + sorter() + addLocationButton + '</div><div class="trip-map-layout"><section class="trip-places" aria-label="Recommendations"><h2>Places on the trip</h2><p id="result-count" aria-live="polite"></p><div id="trip-list"></div></section><section class="trip-map-map" aria-label="Map">' + mapPanel() + '</section></div></section>';
}
app.innerHTML = destination ? hero(destination) + cityTabs() + (haunted ? hauntedHistory() : local()) : tripMap ? fullMap() : home();

if (mapPage) {
  const quiet = document.querySelector('#quiet-only');
  const select = document.querySelector('#destination-filter');
  const panel = document.querySelector('#map-panel');
  const count = document.querySelector('#result-count');
  const map = L.map(panel, {scrollWheelZoom:false, maxZoom:19, fadeAnimation:false, zoomControl:false}).setView(destination?.center || [49.6, 8.8], 5);
  L.control.zoom({position:'bottomright'}).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
  const overlays = L.layerGroup().addTo(map);
  const markers = new Map();
  const zoomForPin = 16;
  const labelIcon = (html, kind) => L.divIcon({html, className:'map-icon ' + kind, iconSize: kind === 'city-pin' ? [100,32] : [28,28]});
  const addedSection = document.querySelector('#added-locations');
  const order = document.querySelector('#sort-order');
  const ordered = items => order.value === 'distance' ? [...items].sort((a, b) => a.distance - b.distance) : items;
  const locations = haunted ? null : manageLocations(destinations, (stopId, id) => {
    if (id && destination && destination.id !== stopId) {
      location.href = href(destinations.find(stop => stop.id === stopId)) + '#added-' + id;
      return;
    }
    if (id) {
      quiet.checked = false;
      if (select) select.value = stopId;
    }
    refresh();
    if (id && destination) {
      const card = document.getElementById('added-' + id);
      card?.scrollIntoView({block:'nearest'});
      card?.focus({preventScroll:true});
    }
  });
  const locationActions = (stop, item) =>
    '<button type="button" data-show="' + stop.id + ':' + item.id + '">' + icon('pin') + ' Show on map</button>' +
    '<button type="button" data-edit-location="' + stop.id + ':' + item.id + '">Edit</button>';
  const addedCard = (stop, item) =>
    '<article class="recommendation added-card" id="' + cardId(item) + '" tabindex="-1" data-added-card><div class="rec-body"><div class="rec-text">' +
    '<div class="badges"><span class="badge added-badge">Added location</span><span class="badge distance">' + miles(item) + ' from centre</span></div>' +
    '<h3>' + esc(item.name) + '</h3>' + (item.description ? '<p class="added-notes">' + esc(item.description) + '</p>' : '') +
    '<div class="rec-actions">' + locationActions(stop, item) + '</div></div></div></article>';
  const listItem = (stop, item) => '<li><button type="button" data-show="' + stop.id + ':' + keyOf(item) +
    '" aria-label="Show on map: ' + esc(item.name) + '">' + icon('pin') + '</button><div><a href="' + href(stop) + '#' + cardId(item) + '">' +
    (item.added ? '' : item.rank + '. ') + esc(item.name) + '</a><div class="badges">' +
    (item.added ? '<span class="badge added-badge">Added location</span>' : badge(item)) + '</div></div></li>';
  function refresh() {
    overlays.clearLayers();
    markers.clear();
    const selected = destination || destinations.find(stop => stop.id === select?.value);
    const visible = (selected ? [selected] : destinations).map(stop =>
      [stop, [...listOf(stop), ...(locations?.forStop(stop) || [])].filter(item => !quiet?.checked || item.quiet)]);
    if (addedSection) {
      const additions = ordered(visible[0][1].filter(item => item.added));
      addedSection.hidden = !additions.length;
      addedSection.innerHTML = additions.length ? '<h3>Added locations</h3><div class="added-cards">' +
        additions.map(item => addedCard(destination, item)).join('') + '</div>' : '';
    }
    const total = visible.reduce((sum, [,items]) => sum + items.length, 0);
    const addedCount = visible.reduce((sum, [,items]) => sum + items.filter(item => item.added).length, 0);
    count.textContent = (total - addedCount) + (haunted ? ' haunted places' : quiet.checked ? ' quieter picks' : ' recommendations') +
      (addedCount ? ' · ' + addedCount + (addedCount === 1 ? ' added location' : ' added locations') : '');
    if (tripMap) document.querySelector('#trip-list').innerHTML = visible.map(([stop, items]) => '<section><h3>' + stop.city + '</h3><ol>' + ordered(items).map(item => listItem(stop,item)).join('') + '</ol></section>').join('');
    else document.querySelectorAll('[data-item]').forEach(card => {card.hidden = Boolean(quiet?.checked) && card.dataset.quiet === 'false';});
    if (!selected) {
      L.polyline(destinations.map(stop => stop.center), {color:'#0b675e', weight:2, dashArray:'5 7', interactive:false}).addTo(overlays);
      visible.forEach(([stop, items]) => {
        const marker = L.marker(stop.center, {title:stop.city + ' · ' + items.length + ' places', alt:'Explore ' + stop.city, icon:labelIcon('<span class="city-label ' + stop.id + '">' + esc(stop.city) + '</span>','city-pin')})
          .addTo(overlays).on('click', () => {select.value = stop.id; refresh(); select.focus({preventScroll:true});});
        marker.getElement().setAttribute('aria-label', 'Explore ' + stop.city + ', ' + items.length + ' places');
      });
    } else {
      visible.forEach(([stop, items]) => items.forEach(item => item.pins.forEach((pin,index) => {
        const target = (tripMap ? href(stop) : '') + '#' + cardId(item);
        const markerLabel = pin.name + (item.added ? ', added location' : ', recommendation ' + item.rank);
        const kind = item.added ? 'place-pin added-pin' : haunted ? 'place-pin haunted-pin' : item.quiet ? 'place-pin quiet-pin' : 'place-pin';
        const marker = L.marker([pin.lat,pin.lon], {title:markerLabel, icon:labelIcon(item.added ? '+' : item.rank, kind)}).addTo(overlays);
        marker.getElement().setAttribute('aria-label', markerLabel);
        const category = item.added ? 'Added location' : 'No. ' + item.rank + ' · ' +
          (haunted ? esc(item.kind) : item.quiet ? '◇ Quieter pick' : 'Recommendation') +
          (item.dayTrip ? (haunted ? ' · Excursion' : ' · Day trip') : '');
        marker.bindPopup('<div class="popup"><p class="popup-meta">' + stop.city + ' · ' + category + ' · ' +
          miles(item) + ' from centre</p><strong>' + esc(pin.name) + '</strong>' +
          (pin.name !== item.name ? '<div>' + (item.pins.length > 1 ? (index === 0 ? 'Start · ' : 'Stop ' + (index + 1) + ' · ') : '') + esc(item.name) + '</div>' : '') +
          (item.description ? '<p>' + (item.added ? esc(item.description) : decorate(item.description)) + '</p>' : '') +
          '<a href="' + target + '">' + (item.added ? 'Go to added location' : 'Go to recommendation') + '</a></div>');
        if (index === 0) markers.set(stop.id + ':' + keyOf(item), marker);
      })));
    }
    const coords = selected ? visible[0][1].flatMap(item => item.pins.map(pin => [pin.lat,pin.lon])) : destinations.map(stop => stop.center);
    map.fitBounds(coords, {padding: selected ? [32,32] : [46,40], maxZoom:selected ? 14 : 6, animate:false});
  }
  function jumpToCard() {
    const card = document.getElementById(location.hash.slice(1));
    if (!destination || !card?.matches('[data-item], [data-added-card]')) return;
    if (card.hidden && quiet) { quiet.checked = false; refresh(); }
    card.scrollIntoView({block:'start'});
    card.focus({preventScroll:true});
  }
  app.addEventListener('click', event => {
    if (event.target.closest('[data-add-location]')) {
      locations.open(destination || destinations.find(stop => stop.id === select?.value) || destinations[0]);
      return;
    }
    const edit = event.target.closest('[data-edit-location]');
    if (edit) {
      const [id, key] = edit.dataset.editLocation.split(':');
      const stop = destinations.find(stop => stop.id === id);
      const item = locations.forStop(stop).find(item => item.id === key);
      if (item) locations.open(stop, item);
      return;
    }
    const button = event.target.closest('[data-show]');
    if (!button) return;
    const key = button.dataset.show;
    const id = key.split(':')[0];
    if (select && select.value !== id) { select.value = id; refresh(); }
    const marker = markers.get(key);
    if (!marker) return;
    panel.scrollIntoView({block:'center'});
    panel.focus({preventScroll:true});
    map.setView(marker.getLatLng(), zoomForPin, {animate:false});
    marker.openPopup();
    marker.getPopup().getElement()?.querySelector('.popup a')?.focus({preventScroll:true});
  });
  map.on('popupopen', event => {
    const link = event.popup.getElement().querySelector('.popup a');
    if (document.activeElement?.matches('.place-pin')) link.focus({preventScroll:true});
    if (destination) link.addEventListener('click', click => {
      click.preventDefault();
      if (location.hash !== link.hash) history.pushState(null,'',link.hash);
      map.closePopup();
      jumpToCard();
    });
  });
  function sortCards() {
    const lists = document.querySelectorAll('.recommendations, .haunted-grid');
    if (!lists.length) return refresh();
    const key = document.querySelector('#sort-order').value === 'distance' ? card => Number(card.dataset.distance) : () => 0;
    lists.forEach(list => [...list.children].sort((a, b) => key(a) - key(b) || a.dataset.item - b.dataset.item).forEach(card => list.append(card)));
    if (addedSection && !addedSection.hidden) refresh();
  }
  document.querySelector('#sort-order').addEventListener('change', sortCards);
  select?.addEventListener('change', refresh);
  quiet?.addEventListener('change', refresh);
  addEventListener('hashchange', jumpToCard);
  refresh();
  requestAnimationFrame(() => {
    map.invalidateSize();
    jumpToCard();
    if (location.hash === '#local-map') document.querySelector('#local-map')?.scrollIntoView();
  });
}
if (!mapPage && location.hash === '#destinations') document.querySelector('#destinations').scrollIntoView();

if (destination && ['#city-sections', '#haunted-history'].includes(location.hash)) {
  requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
}
