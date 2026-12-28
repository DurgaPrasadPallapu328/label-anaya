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
  await check('document.querySelector(".product-gallery .wishlist-heart:enabled")');
  await run('document.querySelector(".product-gallery .wishlist-heart").click()');
  await check('document.querySelector(".product-gallery .wishlist-heart")?.getAttribute("aria-pressed")==="true"');
  await browser.send('Page.navigate',{url:origin+'/wishlist'});
  await check('document.querySelector("article fieldset button:enabled")');
  assert.ok(await run('!document.querySelector("article .wishlist-heart")'));
  await run('Object.defineProperty(navigator,"share",{configurable:true,value:async data=>{window.shared=data.url}})');
  await run('document.querySelector("article button[title]").click()');
  assert.equal(await run('window.shared'),origin+'/products/'+product.slug);
  for (const width of [320,390,768,1440]) {
    await browser.viewport(width,850);
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
    await run('document.querySelector("article button[aria-haspopup=dialog]").click()');
    await check('document.querySelector("article dialog[open]")');
    assert.ok(await run('document.querySelector("article dialog").scrollWidth <= innerWidth'));
    await run('document.querySelector("article dialog").close()');
  }
  async function click(selector) {
    const query = 'document.querySelector('+JSON.stringify(selector)+')';
    await check(query + ' && !' + query + '.disabled');
    await run(query+'.click()');
  }
  async function add() {
    await click("article button[aria-haspopup=dialog]");
    await click("article dialog[open] fieldset button:enabled");
    await click("article dialog[open] > button:last-child");
    await check('document.querySelector(".wishlist-empty") && document.querySelector("[data-cart-badge]")?.textContent.trim()==="1"');
    assert.equal(await run('document.querySelector("dialog[open]") === null && location.pathname === "/wishlist"'), true);
    await check('document.querySelector(".wishlist-transfer-toast[role=status]")?.textContent === "Moved to your bag"');
    assert.ok(await run('getComputedStyle(document.querySelector(".wishlist-transfer-toast")).position === "fixed"'));
    await check('!document.querySelector(".wishlist-transfer-toast")');
    await click('[data-cart-flight-target]');
    await check('document.querySelector(".cart-drawer-panel[open] output")?.textContent==="1"');
  }
  const trash = '.cart-drawer-panel[open] button[aria-label^="Remove "]';
  for (const width of [390,1440]) {
    await browser.viewport(width,850);
    await add();
    await click(trash);
    await click('.cart-removal-dialog[open] .cart-removal-cancel');
    await check('!document.querySelector(".cart-removal-dialog[open]") && !document.querySelector(".cart-removal-move:enabled")');
    await click(trash);
    await click('.cart-removal-dialog[open] .cart-removal-move');
    await check('!document.querySelector(".cart-drawer-panel output") && document.querySelector("article button[aria-haspopup=dialog]")');
    await run('document.querySelector(".cart-drawer-panel").close()');
    await browser.send('Page.reload');
    await check('document.querySelector("article button[aria-haspopup=dialog]")');
    await add();
    await click(trash);
    await click('.cart-removal-dialog[open] .cart-removal-confirm');
    await check('!document.querySelector(".cart-drawer-panel output") && document.querySelector(".wishlist-empty")');
    console.log(width, 'No automatic drawer, manual open, cancel, move back, reload and remove passed');
    if (width === 390) {
      await browser.send('Page.navigate',{url:origin+'/products/'+product.slug});
      await click('.product-gallery .wishlist-heart[aria-pressed=false]');
      await check('document.querySelector(".product-gallery .wishlist-heart[aria-pressed=true]")');
      await browser.send('Page.navigate',{url:origin+'/wishlist'});
    }
  }
} finally { await browser.close(); }
