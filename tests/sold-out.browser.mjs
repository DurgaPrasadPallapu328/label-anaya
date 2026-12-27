import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';

// Requires a published sold-out product in the local catalog.
const b = await launchBrowser();
try {
  await b.send('Page.navigate',{url:'http://localhost:3000/shop'});
  await b.waitFor('document.querySelector("article a .stock-ribbon")');
  assert.equal(await b.evaluate('document.querySelectorAll("article select, article button[type=submit]").length'),0);
  const href = await b.evaluate('document.querySelector("article .stock-ribbon").closest("a").href');
  const checkRibbon = async selector => {
    for (const width of [320,375,1280]) {
      await b.viewport(width,850);
      assert.ok(await b.evaluate(`(() => {
        const ribbon=document.querySelector("${selector}");
        const frame=ribbon.parentElement.getBoundingClientRect();
        const range=document.createRange();
        range.selectNodeContents(ribbon);
        const text=range.getBoundingClientRect();
        const heart=ribbon.closest("article, .product-gallery").querySelector(".wishlist-heart").getBoundingClientRect();
        return text.left+text.width/2 < frame.left+frame.width/2 && heart.left>frame.left+frame.width/2 &&
          getComputedStyle(ribbon).backgroundColor==="rgb(220, 38, 38)" &&
          getComputedStyle(ribbon.parentElement.querySelector("img")).filter==="none" &&
          text.top>=frame.top && text.right<=frame.right && text.left>frame.left &&
          text.bottom<frame.bottom && new DOMMatrix(getComputedStyle(ribbon).transform).b<0;
      })()`),selector+' at '+width);
    }
  };
  await checkRibbon('article .stock-ribbon');
  await b.evaluate('document.querySelector("article .stock-ribbon").click()');
  await b.waitFor('location.href==='+JSON.stringify(href)+' && document.querySelector(".product-gallery .stock-ribbon")');
  await checkRibbon('.product-gallery .stock-ribbon');
  for (const selector of ['button[value=cart]', 'button[value=buy-now]', 'input[name=quantity]',
    'button[aria-label="Increase quantity"]', 'button[aria-label="Decrease quantity"]',
    'input[name=size]', 'fieldset button[aria-haspopup=dialog]']) {
    const controls = await b.evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)}),
      el => el.matches(':disabled') && el.getClientRects().length > 0)`);
    assert.ok(controls.length && controls.every(Boolean), selector+' must be visible and disabled');
  }
  await b.waitFor('document.querySelector(".product-gallery .wishlist-heart:enabled")');
  await b.evaluate('document.querySelector(".product-gallery .wishlist-heart").click()');
  await b.waitFor('document.querySelector(".product-gallery .wishlist-heart[aria-pressed=true]")');
  console.log('Passed sold-out navigation, left red ribbons, right wishlist and disabled purchase controls');
} catch(error) {
  console.log(await b.evaluate('document.querySelector("main")?.innerText.slice(0,320)'));
  throw error;
} finally {
  await b.close();
}
