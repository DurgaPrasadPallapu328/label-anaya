import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';
const origin = process.env.STOREFRONT_TEST_ORIGIN || 'http://localhost:3000';
const {data} = await (await fetch(origin + '/api/products')).json();
const product = data.find(p => p.available && p.sizes.some(s => s.enabled));
const browser = await launchBrowser();
const check = expression => browser.waitFor(expression,15000);
const run = expression => browser.evaluate(expression);
try {
  await browser.viewport(390,844);
  await browser.send('Page.navigate',{url:origin+'/products/'+product.slug});
  await check('document.querySelector("form .wishlist-heart:enabled")');
  await run('document.querySelector("form .wishlist-heart").click()');
  await check('document.querySelector("form .wishlist-heart")?.getAttribute("aria-pressed")==="true" && !document.querySelector("header .wishlist-heart .cart-count")');
  await browser.send('Page.navigate',{url:origin+'/wishlist'});
  await check('document.querySelector("article fieldset button:enabled")');
  for (const width of [320,768,1440]) {
    await browser.viewport(width,850);
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
  }
  await run('document.querySelector("article fieldset button:enabled").click()');
  await check('document.querySelector("article fieldset button[aria-pressed=true]")');
  await run('Array.from(document.querySelectorAll("article button")).find(b=>b.textContent==="Add to Cart").click()');
  await check('document.querySelector(".cart-drawer-panel[open] output")?.textContent==="1"');
  await run('document.querySelector(".cart-drawer-panel").close()');
  await run('document.querySelector("article .wishlist-heart").click()');
  await check('document.querySelector(".wishlist-empty")');
  console.log('Guest wishlist, refresh, sizes, drawer, removal and responsive widths passed');
} finally { await browser.close(); }
