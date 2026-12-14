const storageKey = 'edinburgh-to-rome.added-locations.v1';

export function manageLocations(destinations, onChange) {
  const validPoint = (lat, lon) =>
    Number.isFinite(lat) && Math.abs(lat) <= 85 && Number.isFinite(lon) && Math.abs(lon) <= 180;
  const isRecord = value => value && /^[a-f0-9-]{36}$/.test(value.id) &&
    destinations.some(stop => stop.id === value.destination) &&
    typeof value.name === 'string' && value.name.trim() && value.name.length <= 100 &&
    typeof value.description === 'string' && value.description.length <= 600 &&
    validPoint(value.lat, value.lon);

  function read() {
    const values = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(values) ? values.filter(isRecord) : [];
  }

  function forStop(stop) {
    let records;
    try {
      records = read();
    } catch {
      return [];
    }
    return records.filter(record => record.destination === stop.id).map(record => {
      const radians = value => value * Math.PI / 180;
      const [lat, lon] = stop.center;
      const a = Math.sin(radians(record.lat - lat) / 2) ** 2 +
        Math.cos(radians(lat)) * Math.cos(radians(record.lat)) *
        Math.sin(radians(record.lon - lon) / 2) ** 2;
      return {
        ...record,
        added: true,
        distance: 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a))),
        pins: [{name: record.name, lat: record.lat, lon: record.lon}]
      };
    });
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'location-dialog';
  dialog.setAttribute('aria-labelledby', 'location-title');
  dialog.innerHTML = [
    '<form id="location-form"><div class="location-heading"><h2 id="location-title">Add a location</h2>',
    '<button type="button" class="location-close" aria-label="Close">×</button></div>',
    '<p class="location-note">Saved in this browser. Added locations appear in the city guide and trip map.</p>',
    '<div class="location-fields"><label>Location name <input name="name" required maxlength="100" autofocus></label>',
    '<label>Destination <select name="destination" required></select></label></div>',
    '<label>Visit notes <textarea name="description" maxlength="600" rows="2"></textarea></label>',
    '<p id="location-hint">Click the map to place a pin, or enter its coordinates.</p>',
    '<div id="location-picker" role="region" aria-label="Location picker map" aria-describedby="location-hint"></div>',
    '<div class="location-fields"><label>Latitude <input name="lat" type="number" inputmode="decimal" min="-85" max="85" step="any" required></label>',
    '<label>Longitude <input name="lon" type="number" inputmode="decimal" min="-180" max="180" step="any" required></label></div>',
    '<p id="location-error" role="alert" hidden></p>',
    '<div class="location-actions"><button type="button" class="location-delete" hidden>Remove location</button>',
    '<button type="submit" class="button primary">Save location</button></div></form>'
  ].join('');
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const {name, destination, description, lat, lon} = form.elements;
  const error = dialog.querySelector('#location-error');
  const remove = dialog.querySelector('.location-delete');
  const buttonClose = dialog.querySelector('.location-close');
  destinations.forEach(stop => destination.add(new Option(stop.city, stop.id)));

  let picker;
  let pin;
  let editing;
  let confirmRemoval = false;

  function point() {
    return [lat.valueAsNumber, lon.valueAsNumber];
  }

  function updatePin(center = false) {
    const [latitude, longitude] = point();
    if (!validPoint(latitude, longitude)) {
      if (pin) pin.remove();
      return;
    }
    if (!pin) pin = L.circleMarker([latitude, longitude], {radius:8, color:'#fff', fillColor:'#70442d', fillOpacity:1, weight:2, interactive:false});
    pin.setLatLng([latitude, longitude]).addTo(picker);
    if (center) picker.setView([latitude, longitude], Math.max(picker.getZoom(), 13), {animate:false});
  }

  function open(stop, item) {
    editing = item || null;
    form.reset();
    error.hidden = true;
    dialog.querySelector('h2').textContent = editing ? 'Edit location' : 'Add a location';
    remove.hidden = !editing;
    remove.textContent = 'Remove location';
    confirmRemoval = false;
    destination.value = stop.id;
    if (editing) {
      name.value = item.name;
      description.value = item.description;
      lat.value = item.lat;
      lon.value = item.lon;
    }
    dialog.showModal();
    if (!picker) {
      picker = L.map('location-picker', {scrollWheelZoom:false, attributionControl:true, maxZoom:19});
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom:19,
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(picker);
      picker.on('click', event => {
        lat.value = event.latlng.lat.toFixed(6);
        lon.value = event.latlng.wrap().lng.toFixed(6);
        updatePin();
      });
    }
    picker.setView(editing ? [item.lat, item.lon] : stop.center, 13);
    picker.invalidateSize();
    updatePin();
    name.focus();
  }

  function persist(records, id) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch {
      error.textContent = 'This browser could not save the location. Check its storage settings and try again.';
      error.hidden = false;
      return;
    }
    dialog.close();
    onChange(destination.value, id);
  }

  destination.addEventListener('change', () => {
    const stop = destinations.find(stop => stop.id === destination.value);
    picker.setView(stop.center, 13);
  });
  [lat, lon].forEach(input => input.addEventListener('change', () => updatePin(true)));
  buttonClose.addEventListener('click', () => dialog.close());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const [latitude, longitude] = point();
    const item = {id: editing?.id || crypto.randomUUID(), destination: destination.value,
      name:name.value.trim(), description:description.value.trim(), lat:latitude, lon:longitude};
    if (!isRecord(item)) {
      error.textContent = 'Enter a location name and valid coordinates.';
      error.hidden = false;
      return;
    }
    try {
      const records = read();
      const index = records.findIndex(record => record.id === item.id);
      if (index === -1) records.push(item);
      else records[index] = item;
      persist(records, item.id);
    } catch {
      error.textContent = 'Saved locations could not be read in this browser.';
      error.hidden = false;
    }
  });

  remove.addEventListener('click', () => {
    if (!confirmRemoval) {
      confirmRemoval = true;
      remove.textContent = 'Confirm removal';
      return;
    }
    try {
      persist(read().filter(record => record.id !== editing.id), null);
    } catch {
      error.textContent = 'Saved locations could not be read in this browser.';
      error.hidden = false;
    }
  });
  addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) onChange();
  });
  return {forStop, open};
}

