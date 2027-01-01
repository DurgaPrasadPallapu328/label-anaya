import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';

const browser = await launchBrowser();
const user = { id: 'fixture-customer', firstName: 'Test', lastName: 'Customer', email: 'test@example.invalid', role: 'customer', status: 'active', emailVerified: true };
let saved;
async function fill(name, value) {
  await browser.evaluate(`(() => {
    const input = document.querySelector('[name="${name}"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '${value}');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}
const locationFields = () => browser.evaluate('[document.querySelector("[name=city]").value, document.querySelector("[name=state]").value]');
try {
  browser.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const path = new URL(request.url).pathname;
    if (path === '/api/users/addresses' && request.method === 'POST') saved = JSON.parse(request.postData);
    const data = path === '/api/auth/me' ? { user } : { addresses: [], address: { ...saved, id: user.id }, items: [], data: [] };
    await browser.send('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(data)).toString('base64') });
  });
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] });
  await browser.viewport(390, 844);
  await browser.send('Page.navigate', { url: 'http://localhost:3000/account/addresses/new' });
  await browser.waitFor('!!document.querySelector("[name=postalCode]")');
  await fill('postalCode', '509001');
  assert.deepEqual(await locationFields(), ['Mahabubnagar', 'Telangana']);
  await fill('postalCode', '999999');
  assert.deepEqual(await locationFields(), ['', '']);
  assert.ok(await browser.evaluate('["city","state"].every(name => document.querySelector("[name="+name+"]").readOnly)'));
  assert.ok(await browser.evaluate('document.querySelector(".auth-form button[type=submit]").disabled'));
  assert.ok(await browser.evaluate('document.querySelector("[name=postalCode]").getAttribute("aria-invalid") === "true"'));
  await fill('postalCode', '504273');
  await browser.evaluate('document.querySelector(".auth-help button").click()');
  assert.deepEqual(await locationFields(), ['Kumuram Bheem Asifabad', 'Telangana']);
  await fill('postalCode', '500081');
  await fill('recipientName', 'Test Customer');
  await fill('addressLine1', 'Test Street');
  await fill('phone', '9000000001');
  await browser.evaluate('document.querySelector(".auth-form").requestSubmit()');
  await browser.waitFor('location.pathname === "/account/addresses"');
  await browser.waitFor('!!document.querySelector(\'a[href="/account/addresses/new"]\')');
  await browser.send('Fetch.disable');
  assert.deepEqual([saved.city, saved.state], ['Hyderabad', 'Telangana']);
  console.log('Address PIN autofill passed');
} finally {
  await browser.close();
}
