const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:8765';
const stopIds = ['scotland', 'england', 'switzerland', 'czechia', 'poland', 'italy'];

async function verifyImages(page, selector, expected) {
  const images = page.locator(selector);
  assert.equal(await images.count(), expected, selector);
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    await img.evaluate(element => element.decode());
    assert.ok(await img.getAttribute('alt'), 'Descriptive image text');
  }
}

async function checkWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `Horizontal overflow on ${page.url()}`);
}

function checkSourceData(guide, stops) {
  const entries = Array.from(guide.matchAll(/^(\d+)\. \*\*(◇ )?(.+?)\*\* — (.+)$/gm));
  assert.equal(entries.length, 60);
  assert.deepEqual(stops.map(stop => stop.id), stopIds);
  const pins = [];
  let quietTotal = 0;
  for (const [index, item] of stops.flatMap(stop => stop.items).entries()) {
    const [, rank, quiet, title, tail] = entries[index];
    const sourceLinks = Array.from(tail.matchAll(/\[(Source(?: 2)?)\]\(<([^>]+)>\)/g), ([, label, url]) => ({ label, url }));
    assert.equal(item.rank, Number(rank));
    assert.equal(item.name, title);
    assert.equal(item.quiet, Boolean(quiet));
    assert.equal(item.description, tail.split(' [Source]')[0].trim());
    assert.deepEqual(item.sources, sourceLinks);
    assert.ok(item.pins.length, title);
    for (const pin of item.pins) {
      assert.ok(Number.isFinite(pin.lat) && Math.abs(pin.lat) < 90, `${title}: latitude`);
      assert.ok(Number.isFinite(pin.lon) && Math.abs(pin.lon) < 180, `${title}: longitude`);
      pins.push(pin);
    }
    if (item.quiet) quietTotal++;
  }
  assert.equal(quietTotal, 21);
  return pins.length;
}

async function checkLocal(page, stop) {
  const response = await page.goto(`${base}/${stop.id}/`);
  assert.ok(response.ok(), stop.id);
  await page.getByRole('heading', { name: stop.city, exact: true, level: 1 }).waitFor();
  await verifyImages(page, '.hero img', 1);
  assert.equal(await page.locator('.recommendation:visible').count(), 10);
  const photos = page.locator('.photo-strip img');
  const photoCount = stop.items.reduce((total, item) => total + item.gallery.photos.length, 0);
  assert.equal(await photos.count(), photoCount);
  await photos.evaluateAll(async images => {
    for (const image of images) {
      if (!image.alt || image.loading !== 'lazy') throw new Error('Gallery photo missing alt text or lazy loading');
      image.loading = 'eager';
    }
    await Promise.all(images.map(image => image.decode()));
  });
  for (const item of stop.items) {
    const card = page.locator(`#place-${item.rank}`);
    assert.ok(await card.locator('.photo-strip img').count() >= 3);
    assert.equal(await card.getByRole('link', { name: 'View online gallery' }).getAttribute('href'), item.gallery.url);
    assert.equal(await card.locator('.gallery-actions details li').count(), item.gallery.photos.length);
  }

  assert.equal(await page.locator('.place-pin').count(), stop.items.flatMap(item => item.pins).length);
  assert.equal(await page.locator('.leaflet-control-attribution').getByRole('link', { name: 'OpenStreetMap' }).count(), 1);
  if (stop.id === 'switzerland') {
    assert.match(await page.locator('.plan').innerText(), /Lauterbrunnen and Mürren.*Giessbach Falls.*Jungfraujoch.*Spiez/s);
  }

  const quietInput = page.getByRole('checkbox', { name: 'Quieter picks only' });
  const quiet = stop.items.filter(item => item.quiet);
  await quietInput.check();
  assert.deepEqual(await page.locator('.recommendation:visible').evaluateAll(cards => cards.map(card => Number(card.dataset.item))), quiet.map(item => item.rank));
  assert.equal(await page.locator('.place-pin').count(), quiet.flatMap(item => item.pins).length);
  assert.equal(await page.locator('.place-pin.quiet-pin').count(), quiet.flatMap(item => item.pins).length);
  await quietInput.uncheck();

  for (const item of stop.items) {
    const card = page.locator(`#place-${item.rank}`);
    assert.equal(await card.getByRole('heading').textContent(), item.name);
    assert.equal(await card.locator('.rec-actions a').count(), item.sources.length);
    await card.getByRole('button', { name: 'Show on map' }).click();
    const popup = page.locator('.popup').filter({ hasText: new RegExp(`No\\. ${item.rank} ·`) });
    await popup.waitFor();
    assert.match(await popup.innerText(), new RegExp(`No\\. ${item.rank} ·`));
    assert.equal(await popup.locator('strong').first().textContent(), item.pins[0].name);
    assert.equal((await popup.innerText()).includes('Quieter pick'), item.quiet);
    const back = popup.getByRole('link', { name: 'Go to recommendation' });
    assert.equal(await back.getAttribute('href'), `#place-${item.rank}`);
    await back.click();
    assert.equal(new URL(page.url()).hash, `#place-${item.rank}`);
    assert.equal(await page.locator(':focus').getAttribute('id'), `place-${item.rank}`);
    assert.ok(await card.evaluate(element => element.getBoundingClientRect().top < innerHeight));
  }
  const pin = page.locator('.place-pin').last();
  await pin.focus();
  await page.keyboard.press('Enter');
  await page.locator('.popup').last().waitFor();
  await checkWidth(page);
}

async function checkHaunted(page, stop) {
  await page.goto(`${base}/${stop.id}/`);
  const tabs = page.getByRole('navigation', { name: `${stop.city} guide sections` });
  await tabs.getByRole('link', { name: 'Haunted history' }).click();
  assert.equal(new URL(page.url()).searchParams.get('view'), 'haunted');
  await page.getByRole('heading', { name: 'Haunted history', exact: true }).waitFor();
  assert.equal(await tabs.getByRole('link', { name: 'Haunted history' }).getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('.haunted-card').count(), stop.haunted.length);
  assert.equal(await page.locator('.haunted-transport').count(), stop.haunted.filter(entry => entry.excursion).length);
  assert.equal(await page.locator('.haunted-links a').count(), stop.haunted.reduce((total, entry) => total + entry.links.length, 0));
  assert.equal(await page.locator('#map-panel').count(), 0);
  await checkWidth(page);
  await tabs.getByRole('link', { name: 'City guide', exact: true }).click();
  await page.locator('.recommendation').first().waitFor();
  assert.equal(await page.locator('.recommendation').count(), 10);
}

async function checkTripMap(page, stops) {
  await page.goto(`${base}/map/`);
  const filter = page.getByRole('combobox', { name: /^Destination\b/ });
  await filter.waitFor();
  assert.equal(await page.locator('.city-pin').count(), 6);
  assert.equal(await page.locator('.place-pin').count(), 0);
  assert.equal(await page.locator('#trip-list li').count(), 60);
  const quiet = page.getByRole('checkbox', { name: 'Quieter picks only' });
  await quiet.check();
  assert.equal(await page.locator('#trip-list li').count(), 21);
  for (const stop of stops) {
    await filter.selectOption('');
    const cityMarker = page.locator('.city-label').filter({ hasText: stop.city });
    await cityMarker.click({ timeout: 5000 });
    assert.equal(await filter.inputValue(), stop.id);
    assert.equal(await page.locator('#trip-list li').count(), stop.items.filter(item => item.quiet).length);
    assert.equal(await page.locator('.place-pin').count(), stop.items.filter(item => item.quiet).flatMap(item => item.pins).length);
  }
  await quiet.uncheck();
  await filter.selectOption('');
  assert.equal(await page.locator('#trip-list li').count(), 60);
  const stop = stops[0];
  const item = stop.items[0];
  await page.getByRole('button', { name: `Show on map: ${item.name}`, exact: true }).click();
  const back = page.getByRole('link', { name: 'Go to recommendation' });
  assert.equal(await back.getAttribute('href'), `/${stop.id}/#place-${item.rank}`);
  await back.click();
  await page.locator(`#place-${item.rank}`).waitFor();
  assert.equal(await page.locator(':focus').getAttribute('id'), `place-${item.rank}`);
  await checkWidth(page);
}

async function main() {
  const response = await fetch(`${base}/assets/trip.json`);
  assert.ok(response.ok, 'Shared data loaded');
  const stops = await response.json();
  const guide = fs.readFileSync(path.join(__dirname, '../Edinburgh-to-Rome-Travel-Guide.md'), 'utf8');
  const pinCount = checkSourceData(guide, stops);
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const smokePage = await browser.newPage();
    await smokePage.goto(`${base}/map/`);
    await smokePage.locator('img.leaflet-tile-loaded').first().waitFor({ timeout: 15000 });
    await smokePage.close();
    for (const [name, config] of [['desktop', { viewport: { width: 1440, height: 960 } }], ['mobile', devices['iPhone 13']]]) {
      const page = await browser.newPage(config);
      page.setDefaultTimeout(10000);
      // A live tile is checked above. Mock tiles for the repeated interaction tests.
      await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'
      }));
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base);
      const cards = page.locator('.destination-card');
      await cards.first().waitFor();
      assert.deepEqual(await cards.evaluateAll(links => links.map(link => link.pathname)), stopIds.map(id => `/${id}/`));
      await verifyImages(page, '.destination-card img', 6);
      await verifyImages(page, '.hero img', 1);
      await checkWidth(page);
      if (process.env.TRIP_QA_SCREENSHOTS) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: path.join(process.env.TRIP_QA_SCREENSHOTS, `brochure-${name}.png`), fullPage: true });
      }
      await page.locator('header summary').click();
      assert.equal(await page.locator('header .menu a:visible').count(), 6);
      await page.locator('header .nav-map').click();
      assert.equal(new URL(page.url()).pathname, '/map/');
      for (const stop of stops) {
        await checkLocal(page, stop);
        console.log(`${name}: ${stop.city} passed`);
      }
      for (const stop of stops) await checkHaunted(page, stop);
      await checkTripMap(page, stops);
      assert.deepEqual(errors, [], 'No uncaught browser exceptions');
      console.log(`${name}: 6 destinations, 60 card-to-pin round trips, ${pinCount} pins, 21 quieter picks, trip map, all photo galleries, haunted history tabs, and navigation passed`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
