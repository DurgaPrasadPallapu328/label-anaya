import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launchBrowser } from './helpers/chromium.mjs';

// Run against an owned server preloaded with auth-fixture.cjs and catalog-fixture.cjs.
// Three distinct fixture images make next/previous swipe direction observable.
const origin = process.env.STOREFRONT_TEST_ORIGIN || 'http://127.0.0.1:3010';
const browser = await launchBrowser();
const user = { id: 'fixture-customer', userCode: 'TEST001', firstName: 'Test', lastName: 'Customer', email: 'test@example.invalid', phone: '+14155552671', role: 'customer', status: 'active', emailVerified: true };
let signedIn = false;
const errors = [];
const evaluate = expression => browser.evaluate(expression);
const wait = expression => browser.waitFor(expression);
const check = async (expression, label) => assert.ok(await evaluate(expression), label);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
browser.on('Runtime.exceptionThrown', event => errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text));
async function respond(event, body, status = 200) {
  await browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: status,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify(body)).toString('base64') });
}
async function intercept(event) {
  const url = new URL(event.request.url);
  if (event.resourceType === 'Image') {
    const index = Number(/responsive-test-(\d)/.exec(event.request.url)?.[1] || 0);
    const color = ['#eae8d5', '#d8bdc5', '#b4c5b0'][index];
    return browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }],
      body: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="100%" height="100%" fill="${color}"/><text x="150" y="250" font-size="70">${index + 1}</text></svg>`).toString('base64') });
  }
  if (url.pathname === '/api/products') return browser.send('Fetch.continueRequest', { requestId: event.requestId });
  if (url.pathname === '/api/auth/me') return respond(event, signedIn ? { user } : { error: 'Sign in again.' }, signedIn ? 200 : 401);
  if (url.pathname.startsWith('/api/users/cart')) return respond(event, { items: [], itemCount: 0, subtotalPaise: 0, currency: 'INR' });
  if (url.pathname.startsWith('/api/users/wishlist')) return respond(event, { items: [], productIds: [] });
  if (url.pathname === '/api/users/addresses') return respond(event, { addresses: [] });
  return respond(event, { error: 'Unavailable in browser fixture.' }, 503);
}
browser.on('Fetch.requestPaused', event => { void intercept(event).catch(error => errors.push(error.message)); });
async function ready() {
  await wait(`document.readyState === 'complete' && !!document.querySelector('.site-header') && !!document.querySelector('#main-content') && !document.querySelector('.anaya-loading-screen') && !document.querySelector('[aria-label="Checking account"]')`);
}
async function navigate(route) {
  const previous = await evaluate('performance.timeOrigin');
  await browser.send('Page.navigate', { url: origin + route });
  await wait(`performance.timeOrigin !== ${previous}`);
  await ready();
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
async function swipe(selector, direction) {
  const { x, y } = await evaluate(`(async () => {
    const element = document.querySelector(${JSON.stringify(selector)});
    element.scrollIntoView({ block: 'center' });
    await new Promise(resolve => setTimeout(resolve, 100));
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  const dx = direction === 'right' ? 120 : direction === 'left' ? -120 : 0;
  const dy = direction === 'up' ? -140 : 0;
  const start = { x: x - dx / 2, y: y - dy / 2 };
  await browser.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, radiusX: 4, radiusY: 4 }] });
  for (let step = 1; step <= 8; step++) {
    await browser.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + dx * step / 8, y: start.y + dy * step / 8, radiusX: 4, radiusY: 4 }] });
    await pause(25);
    if (dx && step === 6) {
      await check(`(() => {
        const surface = document.querySelector(${JSON.stringify(selector)});
        const frames = [...surface.querySelectorAll('.product-gallery-image')];
        const active = frames.findIndex(frame => frame.classList.contains('is-active'));
        const sign = Math.sign(${dx});
        const incoming = frames[(active - sign + frames.length) % frames.length];
        const rect = surface.getBoundingClientRect();
        const shift = frames[active].getBoundingClientRect().left - rect.left;
        return Math.abs(shift - sign * 90) < 18 && getComputedStyle(incoming).opacity === '1'
          && Math.abs(incoming.getBoundingClientRect().left - rect.left - shift + sign * rect.width) < 2;
      })()`, 'Current image follows the finger and its neighbour enters from the opposite side');
    }
  }
  await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await pause(350);
}
async function selected(index) {
  await wait(`document.querySelectorAll('.product-gallery-thumbnail')[${index}]?.getAttribute('aria-pressed') === 'true'`);
  await check(`document.querySelectorAll('[data-cart-flight-source=true]').length === 1 && document.querySelector('[data-cart-flight-source=true]').classList.contains('is-active')`, 'Cart animation uses only the selected image');
}
try {
  await mkdir('coverage/navigation-gallery', { recursive: true });
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }, { urlPattern: '*res.cloudinary.com*', resourceType: 'Image' }, { urlPattern: '*_next/image*responsive-test*', resourceType: 'Image' }] });
  await browser.viewport(375, 667, true);
  await navigate('/products/responsive-kurtis');
  await browser.send('Page.resetNavigationHistory');
  await check('history.length === 1', 'Direct entry has no previous page');
  await click('.mobile-back-navigation button');
  await wait('location.pathname === "/shop"');
  await ready();
  console.log('Direct product link falls back to the shop');

  const routes = ['/', '/shop', '/shop/kurtis', '/wishlist', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/account', '/account/profile', '/account/change-password', '/account/addresses', '/account/addresses/new', '/account/orders', '/checkout'];
  for (const route of routes) {
    signedIn = route.startsWith('/account') || route === '/checkout';
    await navigate(route);
    if (['/', '/login', '/register', '/forgot-password'].includes(route)) {
      await check('!document.querySelector(".mobile-back-navigation")', `${route}: back navigation is omitted`);
      if (route === '/') await check('document.querySelector(".hero-carousel").getBoundingClientRect().top === document.querySelector(".site-header").getBoundingClientRect().bottom', 'Homepage has no navigation gap');
      continue;
    }
    await wait('!!document.querySelector(".mobile-back-navigation")');
    await check(`(() => {
      const buttons = document.querySelectorAll('.mobile-back-navigation button');
      const button = buttons[0], rect = button?.getBoundingClientRect();
      const nav = document.querySelector('.mobile-back-navigation'), page = document.querySelector('#main-content');
      const before = page.getBoundingClientRect().top, beforeHeight = document.documentElement.scrollHeight;
      nav.style.display = 'none';
      const noLayoutSpace = page.getBoundingClientRect().top === before && document.documentElement.scrollHeight === beforeHeight;
      nav.style.removeProperty('display');
      return buttons.length === 1 && button.checkVisibility() && button.getAttribute('aria-label') === 'Go back'
        && rect.left >= 0 && rect.left <= 24 && rect.top >= 0 && rect.width >= 44 && rect.height >= 44
        && button.textContent.trim() === 'Back' && getComputedStyle(nav).position === 'fixed' && Number(getComputedStyle(nav).zIndex) >= 50
        && noLayoutSpace && button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        && !document.querySelector('[aria-label="Breadcrumb"]') && document.documentElement.scrollWidth <= innerWidth;
    })()`, `${route}: floating Back control overlays the page without consuming layout space`);
  }
  signedIn = false;
  await navigate('/shop');
  await click('a.brand[href="/"]');
  await wait('location.pathname === "/" && !document.querySelector(".mobile-back-navigation")');
  await navigate('/shop?from=back-navigation-test');
  await click('a[href="/products/responsive-kurtis"]');
  await wait('location.pathname === "/products/responsive-kurtis"');
  await ready();
  await click('.mobile-back-navigation button');
  await wait('location.pathname === "/shop" && location.search === "?from=back-navigation-test"');
  console.log('Mobile back navigation passed across public, authentication, account and checkout pages, including actual browser history');

  await navigate('/products/responsive-kurtis');
  await wait('document.querySelectorAll(".product-gallery-thumbnail").length === 3');
  const surface = '.product-gallery-main > button[aria-haspopup=dialog]';
  const last = await evaluate('document.querySelectorAll(".product-gallery-thumbnail").length - 1');
  await click('.product-gallery-thumbnail:last-child'); await selected(last);
  await swipe(surface, 'right'); await selected(last - 1);
  await swipe(surface, 'right'); await selected(last - 2);
  await swipe(surface, 'left'); await selected(last - 1);
  await swipe(surface, 'left'); await selected(last);
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [767, 900], [768, 1024], [1366, 900]]) {
    await browser.viewport(width, height, true);
    await evaluate('window.scrollTo(0, 0)');
    await check(`document.querySelector('.mobile-back-navigation').checkVisibility() === ${width < 768}`, `${width}px: back arrow appears only on mobile`);
    await click('.product-gallery-thumbnail');
    await selected(0);
    await swipe(surface, 'left'); await selected(1);
    await swipe(surface, 'right'); await selected(0);
    await swipe(surface, 'left'); await selected(1);
    await swipe(surface, 'left'); await selected(2);
    await swipe(surface, 'right'); await selected(1);
    await check('!document.querySelector(".product-gallery dialog[open]")', 'Swiping never opens the enlarged image');
    await swipe(surface, 'right'); await selected(0);
    await swipe(surface, 'right'); await selected(last);
    await swipe(surface, 'left'); await selected(0);
    await check(`[...document.querySelectorAll(".product-gallery-main .product-gallery-arrow")].filter(el => el.checkVisibility()).length === ${width >= 1024 ? 2 : 0}`, "Desktop gallery arrows");
    await evaluate('window.scrollTo(0, 0)');
    await pause(350);
    await browser.screenshot(`coverage/navigation-gallery/product-${width}.png`);
  }
  await browser.viewport(375, 667, true);
  await click('.product-gallery-thumbnail'); await selected(0);
  await swipe(surface, 'up');
  await selected(0);
  await check('window.scrollY > 0 && !document.querySelector(".product-gallery dialog[open]")', 'Vertical swiping scrolls the page and leaves the image unchanged');
  await click(surface);
  await wait('!!document.querySelector(".product-gallery dialog[open]")');
  await check('getComputedStyle(document.querySelector(".mobile-back-navigation")).visibility === "hidden"', 'The floating Back control stays hidden behind the image dialog');
  await swipe('.product-gallery dialog .product-gallery-swipe-surface', 'left'); await selected(1);
  await swipe('.product-gallery dialog .product-gallery-swipe-surface', 'left'); await selected(2);
  await swipe('.product-gallery dialog .product-gallery-swipe-surface', 'right'); await selected(1);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await selected(0);
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait('!document.querySelector(".product-gallery dialog[open]")');
  await check(`document.activeElement === document.querySelector(${JSON.stringify(surface)})`, 'Closing the enlarged image restores keyboard focus');
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await swipe(surface, 'left'); await selected(1);
  await check('getComputedStyle(document.querySelector(".product-gallery-image.is-active")).transitionDuration === "0s"', 'Reduced motion skips image animation');
  assert.deepEqual(errors, []);
  console.log('Gallery: requested swipe direction, desktop-only arrows, wraparound, six viewport sizes, vertical scrolling, enlarged view, keyboard focus and reduced motion passed');
} catch (error) {
  await browser.screenshot('coverage/navigation-gallery/failure.png').catch(() => {});
  throw error;
} finally { await browser.close(); }
