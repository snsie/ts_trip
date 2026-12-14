const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:8765';

async function check(browser, profile) {
  const page = await browser.newPage(profile);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'
  }));
  await page.goto(base + '/scotland/');
  const add = page.getByRole('button', {name:'Add location'});
  await add.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Location name').fill('Calton picnic <spot>');
  await dialog.getByLabel('Visit notes').fill('Bring a blanket.');
  await dialog.locator('#location-picker').click({position:{x:160,y:80}});
  assert.ok(await dialog.getByLabel('Latitude').inputValue());
  assert.ok(await dialog.getByLabel('Longitude').inputValue());
  await dialog.getByRole('button', {name:'Save location'}).click();
  const card = page.locator('.added-card');
  await card.waitFor();
  assert.equal(await card.getByRole('heading').textContent(), 'Calton picnic <spot>');
  await card.getByRole('button', {name:'Show on map'}).click();
  await page.locator('.leaflet-popup').getByRole('link', {name:'Go to added location'}).click();
  assert.equal(await page.locator(':focus').getAttribute('id'), await card.getAttribute('id'));

  const quiet = page.getByRole('checkbox', {name:'Quieter picks only'});
  await quiet.check();
  assert.equal(await card.count(), 0);
  await quiet.uncheck();
  await card.waitFor();
  await page.reload();
  await card.getByRole('button', {name:'Edit'}).click();
  await dialog.getByLabel('Location name').fill('Updated picnic stop');
  await dialog.getByLabel('Latitude').fill('55.954');
  await dialog.getByLabel('Longitude').fill('-3.185');
  await dialog.getByRole('button', {name:'Save location'}).click();
  await card.getByRole('heading', {name:'Updated picnic stop'}).waitFor();

  await page.goto(base + '/map/');
  await page.getByRole('button', {name:'Show on map: Updated picnic stop'}).click();
  await page.locator('.leaflet-popup').getByRole('link', {name:'Go to added location'}).click();
  await card.getByRole('heading', {name:'Updated picnic stop'}).waitFor();
  await card.getByRole('button', {name:'Edit'}).click();
  await dialog.getByRole('button', {name:'Remove location'}).click();
  await dialog.getByRole('button', {name:'Confirm removal'}).click();
  await card.waitFor({state:'detached'});
  await page.reload();
  await page.locator('[data-item]').first().waitFor();
  assert.equal(await card.count(), 0);
  assert.deepEqual(errors, []);

  await page.goto(base + '/map/');
  await page.getByRole('button', {name:'Add location'}).click();
  await dialog.getByLabel('Location name').fill('Rome day out');
  await dialog.getByLabel('Destination').selectOption('italy');
  await dialog.getByLabel('Latitude').fill('41.902');
  await dialog.getByLabel('Longitude').fill('12.475');
  await dialog.getByRole('button', {name:'Save location'}).click();
  await page.getByRole('link', {name:'Rome day out'}).waitFor();
  await page.getByRole('link', {name:'Rome day out'}).click();
  await card.getByRole('heading', {name:'Rome day out'}).waitFor();
  assert.equal(new URL(page.url()).pathname, '/italy/');
  assert.deepEqual(errors, []);
  await page.context().close();
}

(async () => {
  const browser = await chromium.launch({channel:'msedge'});
  try {
    for (const [name, profile] of [['desktop', {viewport:{width:1440,height:960}}],
      ['mobile', devices['iPhone 13']]]) {
      await check(browser, profile);
      console.log(name + ': adding from the city and trip map, pin links, filters, reload, edit, and removal passed');
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

