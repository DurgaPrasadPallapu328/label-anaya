import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';

const origin = process.env.STOREFRONT_TEST_ORIGIN || 'http://localhost:3000';
const { data } = await (await fetch(origin + '/api/products')).json();
const product = data[0];
const url = origin + '/products/' + product.slug;
const browser = await launchBrowser();
const run = expression => browser.evaluate(expression);
const click = () => run(`document.querySelector('button[title="Share product"]').click()`);
try {
  await browser.viewport(390, 844);
  await browser.send('Page.navigate', { url: url + '?source=test#reviews' });
  await browser.waitFor('document.querySelector(".product-gallery .wishlist-heart:enabled")');
  await run(`Object.defineProperties(navigator, {
    share: { configurable: true, writable: true, value: async data => { window.shared = data; } },
    canShare: { configurable: true, value: () => true }
  }); true`);
  await click();
  assert.equal(await run('window.shared.url'), url);
  assert.equal(await run('window.shared.title'), product.name + ' | Label Anaya');
  assert.equal(await run(`document.querySelector('meta[property="og:title"]').content`), product.name + ' | Label Anaya');
  await run('navigator.share = async () => { throw new DOMException("Cancelled", "AbortError") }; true');
  await click();
  assert.equal(await run('!!document.querySelector("dialog[open]")'), false);
  await run(`navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => { window.copied = text; }}}); true`);
  await click();
  await browser.waitFor('document.querySelector("dialog[open] input")?.value');
  for (const width of [320, 390, 768, 1440]) {
    await browser.viewport(width, 844);
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth && document.querySelector("dialog[open]").scrollWidth <= document.querySelector("dialog[open]").clientWidth'));
  }
  const whatsapp = new URL(await run('document.querySelector("dialog[open] a").href'));
  assert.equal(whatsapp.hostname, 'wa.me');
  assert.equal(whatsapp.searchParams.get('text'), product.name + ' | Label Anaya\n' + url);
  await run('document.querySelector("dialog[open] button:not([aria-label])").click()');
  assert.equal(await run('window.copied'), url);
  await run('navigator.clipboard.writeText = async () => { throw Error("Denied") }; true');
  await run('document.querySelector("dialog[open] button:not([aria-label])").click()');
  assert.equal(await run('document.querySelector("dialog[open] input").selectionEnd'), url.length);
  await browser.send('Page.navigate', { url: origin + '/' });
  await browser.waitFor('location.pathname === "/" && document.querySelector(".product-grid .wishlist-heart:enabled")');
  for (const width of [360, 768, 1440]) {
    await browser.viewport(width, 850);
    assert.ok(await run(`[...document.querySelectorAll('.product-grid article')].every(card => {
      const share = card.querySelector('button[title="Share product"]').getBoundingClientRect();
      const heart = card.querySelector('.wishlist-heart').getBoundingClientRect();
      return share.top >= heart.bottom && share.bottom <= card.querySelector('img').getBoundingClientRect().bottom;
    })`));
  }
  await run(`Object.defineProperty(navigator, 'share', {value: undefined}); true`);
  await click();
  await browser.waitFor('document.querySelector("dialog[open] input")?.value');
  assert.equal(await run('document.querySelector("dialog[open] input").value'), await run('document.querySelector(".product-grid article a").href'));
  await run(`document.querySelector('[aria-label="Close sharing"]').click()`);
  assert.equal(await run('document.querySelector(".product-grid .wishlist-heart").ariaPressed'), 'false');
  assert.equal(await run('location.pathname'), '/');
  console.log('Product sharing checks passed');
} finally {
  await browser.close();
}
