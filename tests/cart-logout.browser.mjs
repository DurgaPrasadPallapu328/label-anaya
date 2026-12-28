import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launchBrowser } from './helpers/chromium.mjs';

// Use a dedicated server with auth-fixture.cjs and catalog-fixture.cjs.
// All customer APIs are intercepted; these checks never change a real account.
const origin = process.env.STOREFRONT_TEST_ORIGIN || 'http://localhost:3010';
const browser = await launchBrowser();
const user = { id: 'fixture-customer', userCode: 'TEST001', firstName: 'Test', lastName: 'Customer', email: 'test@example.invalid', phone: '+14155552671', role: 'customer', status: 'active', emailVerified: true };
let signedIn = false, failLogout = false, logoutCount = 0, pendingLogout;
const errors = [];
const evaluate = expression => browser.evaluate(expression);
const wait = expression => browser.waitFor(expression);
const check = async (expression, label) => assert.ok(await evaluate(expression), label);
const settle = () => evaluate('new Promise(resolve => setTimeout(resolve, 1200))');
async function respond(event, body, status = 200) {
  await browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: status,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(status === 204 ? '' : JSON.stringify(body)).toString('base64') });
}
async function intercept(event) {
  const url = new URL(event.request.url);
  if (event.resourceType === 'Image') return browser.send('Fetch.fulfillRequest', {
    requestId: event.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }],
    body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="100%" height="100%" fill="#eae8d5"/></svg>').toString('base64'),
  });
  if (url.pathname === '/api/products') return browser.send('Fetch.continueRequest', { requestId: event.requestId });
  if (url.pathname === '/api/auth/me') return respond(event, signedIn ? { user } : { error: 'Sign in again.' }, signedIn ? 200 : 401);
  if (url.pathname === '/api/auth/logout') {
    logoutCount++;
    if (failLogout) return respond(event, { error: 'Unable to revoke session.' }, 503);
    pendingLogout = event;
    return;
  }
  if (url.pathname.startsWith('/api/users/cart')) return respond(event, { items: [], itemCount: 0, subtotalPaise: 0, currency: 'INR' });
  if (url.pathname.startsWith('/api/users/wishlist')) return respond(event, { items: [], productIds: [] });
  return respond(event, { error: 'Unavailable in browser fixture.' }, 503);
}
browser.on('Runtime.exceptionThrown', event => errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text));
browser.on('Fetch.requestPaused', event => { void intercept(event).catch(error => errors.push(error.message)); });
async function navigate(route) {
  const previous = await evaluate('performance.timeOrigin');
  await browser.send('Page.navigate', { url: origin + route });
  await wait(`performance.timeOrigin !== ${previous} && document.readyState === 'complete' && !!document.querySelector('#main-content') && !document.querySelector('.anaya-loading-screen') && !document.querySelector('[aria-label="Checking account"]')`);
}
async function click(selector) {
  const box = await evaluate(`(async () => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find(element => element.checkVisibility());
    if (!element) throw new Error('Missing visible control: ' + ${JSON.stringify(selector)});
    element.scrollIntoView({ block: 'center' });
    await new Promise(resolve => setTimeout(resolve, 100));
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...box, button: 'left', clickCount: 1 });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...box, button: 'left', clickCount: 1 });
}
async function key(key, code, keyCode, modifiers = 0) {
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, modifiers });
}
async function confirmDialog() {
  await wait('!!document.querySelector(".auth-logout-dialog[open]")');
  await check('document.activeElement === document.querySelector(".auth-logout-cancel")', 'Cancel receives initial focus');
  await check(`(() => {
    const dialog = document.querySelector('.auth-logout-dialog'), rect = dialog.getBoundingClientRect();
    return !!document.getElementById(dialog.getAttribute('aria-labelledby')) && !!document.getElementById(dialog.getAttribute('aria-describedby'))
      && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
  })()`, 'Labelled confirmation fits the viewport');
}
try {
  await mkdir('coverage/cart-logout', { recursive: true });
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }, { urlPattern: '*res.cloudinary.com*', resourceType: 'Image' }, { urlPattern: '*_next/image*responsive-test*', resourceType: 'Image' }] });
  let quantity = 0;
  for (const [width, height, reduced] of [[1366, 900, false], [390, 844, false], [320, 568, true]]) {
    await browser.viewport(width, height);
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
    await navigate('/products/responsive-kurtis');
    await wait('document.querySelector("[data-cart-flight-source=true]")?.complete && document.querySelector("[data-cart-flight-source=true]")?.naturalWidth > 0');
    await click('input[value=S]');
    await click('button[value=cart]');
    if (!reduced) {
      await wait('!!document.querySelector(".cart-flight-layer")');
      await check(`(document.querySelector('[data-cart-badge]')?.textContent.trim() || '0') === '${quantity}'`, 'Badge waits for the bird to land');
    } else await check('!document.querySelector(".cart-flight-layer")', 'Reduced motion skips the bird');
    quantity++;
    await wait(`!document.querySelector('.cart-flight-layer') && document.querySelector('[data-cart-badge]')?.textContent.trim() === '${quantity}'`);
    await settle();
    await check('!document.querySelector(".cart-drawer-panel").open', 'Cart remains closed after delivery');
    await click('[data-cart-flight-target]');
    await wait(`document.querySelector('.cart-drawer-panel[open] output')?.textContent === '${quantity}'`);
    await key('Escape', 'Escape', 27);
    await wait('!document.querySelector(".cart-drawer-panel").open');
  }
  console.log('Cart: desktop/mobile bird delivery, badge timing, reduced motion and manual opening passed');

  for (const location of ['account', 'desktop', 'mobile']) {
    signedIn = true;
    await browser.viewport(location === 'mobile' ? 390 : 1366, location === 'mobile' ? 844 : 900);
    await navigate('/account');
    await wait('!!document.querySelector(".account-signout")');
    const trigger = location === 'account' ? '.account-signout' : location === 'desktop' ? '.account-menu-panel button' : '#mobile-navigation nav button[aria-haspopup=dialog]';
    if (location === 'desktop') await click('.account-menu summary');
    if (location === 'mobile') await click('[aria-label="Open navigation"]');
    const before = logoutCount;
    await click(trigger);
    await confirmDialog();
    await key('Tab', 'Tab', 9, 8);
    await check('document.querySelector(".auth-logout-dialog").contains(document.activeElement)', 'Shift+Tab stays inside confirmation');
    await key('Tab', 'Tab', 9);
    await check('document.querySelector(".auth-logout-dialog").contains(document.activeElement)', 'Tab stays inside confirmation');
    await browser.screenshot(`coverage/cart-logout/${location}-confirmation.png`);
    await click('.auth-logout-cancel');
    await wait('!document.querySelector(".auth-logout-dialog[open]")');
    assert.equal(logoutCount, before, 'Cancel sends no logout request');
    assert.equal(signedIn, true);
    await check(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Cancel returns focus to the logout control');
    if (location === 'desktop' && !await evaluate('document.querySelector(".account-menu").open')) await click('.account-menu summary');
    await click(trigger);
    await confirmDialog();
    await key('Escape', 'Escape', 27);
    await wait('!document.querySelector(".auth-logout-dialog[open]")');
    assert.equal(logoutCount, before, 'Escape sends no logout request');
    await check(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape returns focus to the logout control');
    if (location === 'mobile') await check('document.querySelector("#mobile-navigation").open', 'Cancelling keeps mobile navigation available');
    if (location === 'desktop' && !await evaluate('document.querySelector(".account-menu").open')) await click('.account-menu summary');
    await click(trigger);
    await confirmDialog();
    if (location === 'account') {
      failLogout = true;
      await click('.auth-logout-dialog .auth-button');
      await wait('document.querySelector(".auth-logout-dialog [role=alert]")?.textContent.includes("could not confirm")');
      assert.equal(signedIn, true, 'Failed logout preserves the session');
      failLogout = false;
    }
    const beforeConfirm = logoutCount;
    await click('.auth-logout-dialog .auth-button');
    await wait('document.querySelector(".auth-logout-dialog .auth-button")?.disabled');
    for (let attempt = 0; !pendingLogout && attempt < 100; attempt++) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(pendingLogout, 'Confirmed logout reaches the account service');
    await evaluate('document.querySelector(".auth-logout-dialog .auth-button").click()');
    await key('Escape', 'Escape', 27);
    await check('!!document.querySelector(".auth-logout-dialog[open]")', 'Pending logout cannot be dismissed');
    assert.equal(logoutCount, beforeConfirm + 1, 'Confirmation makes exactly one logout request');
    assert.ok(pendingLogout);
    signedIn = false;
    await respond(pendingLogout, null, 204);
    pendingLogout = undefined;
    await wait('location.pathname === "/" && !document.querySelector(".auth-logout-dialog[open]") && !document.querySelector(".account-menu")');
    if (location === 'mobile') await check('!document.querySelector("#mobile-navigation").open', 'Confirmed logout closes mobile navigation');
    console.log(`Logout confirmation passed: ${location}`);
  }
  assert.deepEqual(errors, []);
  console.log('Logout: account, desktop and mobile confirmation, Cancel, Escape, keyboard focus, failure/retry and single-request success passed');
} finally { await browser.close(); }
