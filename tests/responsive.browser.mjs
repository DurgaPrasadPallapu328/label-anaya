import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { launchBrowser } from './helpers/chromium.mjs';

// Opt-in real Chromium checks against the built storefront with catalog-fixture.cjs.
// node tests/responsive.browser.mjs
const browser = await launchBrowser();
const origin = process.env.STOREFRONT_TEST_ORIGIN || 'http://localhost:3000';
const widths = [320,360,375,390,414,430,600,767,768,800,810,820,834,900,912,1023,1024,1100,1152,1200,1280,1366,1400,1439,1440,1536,1920];
const output = 'coverage/responsive/after';
const heroOutput = 'coverage/hero-navbar/after';
const heroDimensions = [
  [320,568],[360,640],[375,667],[390,844],[414,896],[430,932],[440,956],[600,800],[767,900],
  [768,1024],[800,1280],[810,1080],[820,1180],[834,1194],[900,1200],[912,1368],[1023,1366],
  [1024,768],[1080,810],[1180,820],[1194,834],[1366,1024],
  [1024,600],[1100,650],[1152,648],[1200,700],[1280,600],[1280,720],[1366,600],[1366,768],
  [1400,800],[1439,900],[1440,900],[1536,864],[1920,1080],
];
const report = { widths, routes: [], interactions: [], errors: [], heroGeometry: [] };
browser.on('Runtime.exceptionThrown', event => report.errors.push(event.exceptionDetails.text));
const evaluate = expression => browser.evaluate(expression);
const check = async (expression, message) => assert.ok(await evaluate(expression), message);
const wait = expression => browser.waitFor(expression);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function click(selector, index = 0, touch = false) {
  const box = await evaluate(`(async () => { const e=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>e.checkVisibility())[${index}]; if(!e) throw new Error('Missing visible click target'); e.scrollIntoView({block:e.closest('.hero-controls')?'nearest':'center'}); await new Promise(resolve=>setTimeout(resolve,300)); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  if (touch) {
    await browser.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [box] });
    await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...box });
    await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...box });
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...box });
  }
  await pause(80);
}
async function key(key, code = key) {
  const keyCode = { Escape: 27, Enter: 13, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Tab: 9 }[key];
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}
async function ready() {
  await wait('document.readyState === "complete" && !!document.querySelector(".site-header") && !document.querySelector(".anaya-loading-screen")');
}
async function navigate(route) {
  await browser.send('Page.navigate', { url: origin + route });
  await ready();
}
const geometry = `(() => {
  const visible=e=>!!e && e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && e.getBoundingClientRect().width>0;
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
  const overlap=(a,b)=>a.x<b.right-.5&&a.right>b.x+.5&&a.y<b.bottom-.5&&a.bottom>b.y+.5;
  const nav=document.querySelector('.desktop-navigation'), menu=document.querySelector('.menu-trigger');
  const links=[...nav.querySelectorAll('a')], actions=[...document.querySelectorAll('.header-actions>.icon-button, .header-actions>.account-menu>summary')];
  const headerItems=[document.querySelector('.brand'),...links,...actions,menu].filter(visible).map(rect);
  const social=[...document.querySelectorAll('.floating-social-button')];
  const authCard=document.querySelector('.auth-card');
  const flowingAuthSupport=!!authCard && getComputedStyle(document.querySelector('.floating-social-contact')).position==='static';
  const brand=document.querySelector('[data-navbar-brand]'), word=document.querySelector('.anaya-navbar-word');
  return {width:innerWidth,height:innerHeight,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
    menu:visible(menu),nav:visible(nav),links:links.filter(visible).length,utilities:actions.filter(visible).length,
    overlap:headerItems.some((a,i)=>headerItems.slice(i+1).some(b=>overlap(a,b))),
    brandClipped:rect(word).right>rect(brand).right+.5,
    headerOutside:headerItems.some(r=>r.x<0||r.right>document.documentElement.clientWidth+.5),
    social:social.map(e=>({visible:visible(e),...rect(e)})),duplicates:document.querySelectorAll('.floating-social-contact').length,
    flowingAuthSupport,authCardBottom:authCard?rect(authCard).bottom:null,
    socialCovered:social.some(e=>{const r=rect(e);if(flowingAuthSupport&&(r.y<0||r.bottom>innerHeight))return false;const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !e.contains(hit);}),
    headerHeight:document.querySelector('.site-header').getBoundingClientRect().height,
    rowCenters:headerItems.map(r=>r.y+r.height/2),
    navOverflow:nav.scrollWidth>nav.clientWidth+1,
    wrappedLabels:links.some(e=>{const range=document.createRange();range.selectNodeContents(e);return range.getClientRects().length>1;}),
    utilityWidths:actions.map(e=>rect(e).width),
    navFontSize:getComputedStyle(nav).fontSize,brandWidth:rect(brand).width,
  };
})()`;
async function layout(label) {
  const g = await evaluate(geometry);
  // Preserve the current storefront's 900px navigation breakpoint.
  assert.equal(g.menu, g.width < 900, `${label}: hamburger`);
  assert.equal(g.nav, g.width >= 900, `${label}: full navbar`);
  assert.equal(g.links, g.width >= 900 ? 6 : 0, `${label}: all navigation links`);
  assert.equal(g.utilities, 4, `${label}: all utility controls`);
  if (g.width >= 900) {
    assert.ok(Math.max(...g.rowCenters)-Math.min(...g.rowCenters)<=2, `${label}: all header elements occupy one row`);
    assert.ok(!g.navOverflow && !g.wrappedLabels, `${label}: no navbar scrolling/wrapped labels`);
    assert.ok(g.utilityWidths.every(width=>width>=44), `${label}: usable utility targets`);
    assert.ok(parseFloat(g.navFontSize)>=16, `${label}: readable link text`);
  }
  assert.ok(!g.overlap && !g.headerOutside && !g.brandClipped, `${label}: header geometry ${JSON.stringify(g)}`);
  assert.ok(g.scrollWidth <= g.clientWidth, `${label}: document overflow ${JSON.stringify(g)}`);
  assert.equal(g.duplicates, 1, `${label}: single helpline group`);
  assert.equal(g.social.length, 2, `${label}: configured helplines`);
  assert.ok(g.social.every(r=>r.visible&&r.x>=0&&r.y>=0&&r.right<=g.clientWidth+.5&&(g.flowingAuthSupport?r.y>=g.authCardBottom:r.bottom<=g.height)), `${label}: helpline bounds`);
  assert.ok(!g.socialCovered, `${label}: helplines are not occluded`);
  assert.ok(g.social[0].bottom < g.social[1].y, `${label}: Instagram above WhatsApp`);
  await check(`JSON.stringify([...document.querySelectorAll('.floating-social-button')].map(e=>[e.href,e.target,e.rel,e.ariaLabel])) === sessionStorage.getItem('responsive-support')`, `${label}: support destinations/labels unchanged`);
  return g;
}
// Two CSS pixels allow fractional rounding, without concealing header/hero gaps.
async function heroLayout(label) {
  const g = await evaluate(`(() => {
    const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const hero=[...document.querySelectorAll('.hero-carousel')].find(e=>e.checkVisibility());
    const next=hero.nextElementSibling;
    const containers=[hero,hero.querySelector('.grid'),...hero.querySelectorAll('.hero-panel,.hero')];
    const active=hero.querySelector('[data-state=active] img');
    return {label:${JSON.stringify(label)},width:innerWidth,height:innerHeight,visibleHeight:visualViewport?.height??innerHeight,
      scrollY,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
      header:rect(document.querySelector('.site-header')),hero:rect(hero),next:rect(next),
      cssHeaderHeight:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-header-height')),
      panels:[...hero.querySelectorAll('.hero-panel')].map(e=>rect(e)),
      images:[...hero.querySelectorAll('[data-state=active] img')].filter(e=>e.checkVisibility()).map(e=>({...rect(e.parentElement),fit:getComputedStyle(e).objectFit})),
      activeLoaded:active.complete&&active.naturalWidth>0,
      userScrollable:containers.some(e=>['auto','scroll'].includes(getComputedStyle(e).overflowX)||['auto','scroll'].includes(getComputedStyle(e).overflowY)),
      controls:[...hero.querySelectorAll('.hero-controls button')].map(e=>({...rect(e),visible:e.checkVisibility()})),
    };
  })()`);
  const near = (actual, expected, description) => assert.ok(Math.abs(actual-expected)<=2, `${label}: ${description} (${actual} vs ${expected})`);
  near(g.scrollY,0,'initial document scroll');
  near(g.header.y,0,'header at viewport top');
  near(g.header.height,g.cssHeaderHeight,'actual header and shared CSS height');
  near(g.hero.y,g.header.bottom,'hero follows the header without extra navigation space');
  if (g.width < 768) {
    near(g.hero.height,g.visibleHeight*.75,'mobile hero is 75% of the complete viewport');
    near(g.hero.bottom,g.header.bottom+g.visibleHeight*.75,'mobile header is separate from hero height');
  } else {
    const available = g.visibleHeight - g.header.height;
    near(g.hero.height,g.width <= g.height ? Math.min(available,g.width*.76) : available,'available hero height');
  }
  near(g.hero.x,0,'hero left edge'); near(g.hero.width,g.clientWidth,'full content width');
  near(g.next.y,g.hero.bottom,'next section follows hero');
  for (const panel of g.panels) { near(panel.height,g.hero.height,'equal slide height'); near(panel.width,g.hero.width,'equal slide width'); }
  const ratios = g.width < 768 ? [1] : [.4,.3,.3];
  assert.equal(g.images.length, ratios.length);
  const photoWidth = g.images.reduce((total, image) => total + image.width, 0);
  near(g.hero.width, photoWidth + (ratios.length - 1) * Math.min(5, Math.max(2, g.width*.0025)), 'photos and dividers fill hero');
  g.images.forEach((image, i) => {
    near(image.height,g.hero.height,'image fills hero height');
    near(image.width,photoWidth*ratios[i],'photo column width');
    assert.equal(image.fit,'cover');
  });
  assert.ok(g.activeLoaded,`${label}: active original artwork loaded`);
  assert.ok(!g.userScrollable,`${label}: no user-scrollable hero/track/slide container`);
  assert.ok(g.scrollWidth<=g.clientWidth,`${label}: no horizontal document overflow`);
  assert.ok(g.controls.every(r=>r.visible&&r.x>=g.hero.x&&r.right<=g.hero.right+2&&r.y>=g.hero.y&&r.bottom<=g.hero.bottom+2),`${label}: carousel controls inside hero`);
  report.heroGeometry.push(g);
  return g;
}
async function heroMatrix() {
  await navigate('/');
  await browser.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  const screenshotDimensions=new Set(['320x568','390x844','440x956','767x900','768x1024','834x1194','1024x768','1280x720','1366x768','1366x600','1440x900','1920x1080']);
  const slideScreenshots=new Set(['390x844','768x1024','834x1194','1366x600','1920x1080']);
  for (const [width,height] of heroDimensions) {
    await browser.viewport(width,height,width>=768&&width<1024);
    await evaluate('window.scrollTo(0,0)');
    await layout(`single-row ${width}x${height}`);
    for (let slide=0;slide<3;slide++) {
      await click('.hero-dots button',slide);
      await evaluate('window.scrollTo(0,0)');
      await wait('document.querySelector(".hero-panel[data-state=active] img").complete && document.querySelector(".hero-panel[data-state=active] img").naturalWidth>0');
      await heroLayout(`${width}x${height} slide ${slide+1}`);
      if (slide===0&&screenshotDimensions.has(`${width}x${height}`)) await browser.screenshot(`${heroOutput}/${width}x${height}.png`);
      if (slideScreenshots.has(`${width}x${height}`)) await browser.screenshot(`${heroOutput}/${width}x${height}-slide-${slide+1}.png`);
    }
  }
  for (const height of [900,768,650,600]) {
    await browser.viewport(1366,height); await heroLayout(`height-only 1366x${height}`);
  }
  for (const width of [390,767,768,1024,1366,1920,390]) {
    await browser.viewport(width,900); await heroLayout(`width transition ${width}`); await layout(`width transition ${width}`);
  }
  for (const [width,height] of [[390,844],[768,1024],[1366,600]]) {
    await browser.viewport(width,height);
    await browser.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:width/2,y:height/2,deltaX:0,deltaY:500});
    await wait('window.scrollY>0');
    await check('[...document.querySelectorAll(".hero-carousel,.hero-carousel>.grid,.hero-panel,.hero-carousel .hero")].every(e=>e.scrollTop===0&&e.scrollLeft===0)','Document scroll does not scroll inside hero');
    await layout(`homepage scrolling ${width}x${height}`);
    await browser.screenshot(`${heroOutput}/${width}x${height}-products.png`);
    await evaluate('window.scrollTo(0,0)');
  }
  await browser.send('Emulation.setEmulatedMedia',{features:[]});
  report.interactions.push('35 explicit width/height cases × all 3 original slides; mobile 75dvh including 440×956 and 767→768, unchanged tablet/desktop geometry, 2px tolerance, single-row navbar, resizing, document scrolling and helplines');
  console.log('Hero geometry, single-row navbar, and document scrolling passed');
}
try {
  await mkdir(output, { recursive: true });
  await mkdir(heroOutput, {recursive:true});
  // Use existing placeholder artwork for browser-only fixture image requests.
  const svg = await readFile('public/images/product-placeholder.svg');
  browser.on('Fetch.requestPaused', async event => {
    await browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }], body: svg.toString('base64') });
  });
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*res.cloudinary.com*', resourceType: 'Image' }, { urlPattern: '*_next/image*responsive-test*', resourceType: 'Image' }] });
  await browser.send('Page.navigate', { url: origin });
  await wait('!!document.querySelector("[data-label-anaya-loader=fullscreen]") && !!document.querySelector(".floating-social-contact")');
  await wait('getComputedStyle(document.querySelector(".floating-social-contact")).visibility === "hidden"');
  await check('getComputedStyle(document.querySelector(".floating-social-contact")).visibility === "hidden"', 'Helplines respect startup loader');
  await ready();
  await wait('document.querySelectorAll(".product-grid>li").length === 4');
  await evaluate(`sessionStorage.setItem('responsive-support', JSON.stringify([...document.querySelectorAll('.floating-social-button')].map(e=>[e.href,e.target,e.rel,e.ariaLabel])))`);
  if (!process.argv.includes('--interactions-only')) {
  for (const route of ['/', '/shop', '/shop/kurtis', '/shop/co-ord-sets', '/shop/dresses', '/shop/ethnic-wear', '/shop/western-wear', '/products/responsive-kurtis', '/wishlist', '/checkout', '/login']) {
    await navigate(route);
    if (route === '/') await pause(3000); // Capture the completed brand reveal.
    for (const width of widths) {
      await browser.viewport(width, 900, width>=768&&width<1024);
      await layout(`${route} ${width}`);
      if (route==='/' && [320,390,768,834,1024,1280,1366,1440,1920].includes(width)) await browser.screenshot(`${output}/${width}.png`);
    }
    report.routes.push(route);
  }
  report.interactions.push('324 route/width combinations: computed navigation, utilities, full logo, no header overlap/document overflow; two helplines, arrangement/occlusion/destinations');
  console.log('Route/width layout matrix passed');
  }
  await heroMatrix();

  await navigate('/'); await browser.viewport(390,844);
  await click('.menu-trigger'); await wait('document.querySelector("#mobile-navigation").open');
  await check('getComputedStyle(document.querySelector(".floating-social-contact")).visibility === "hidden"', 'Socials hidden behind mobile modal');
  await browser.viewport(768,1024,true);
  await wait('!document.querySelector("#mobile-navigation").open');
  await check('getComputedStyle(document.documentElement).overflow !== "hidden"', 'No stale scroll lock');
  for (const width of [1024,1366,1920,390]) { await browser.viewport(width); await layout(`transition ${width}`); }
  await click('.menu-trigger'); await key('Escape'); await wait('!document.querySelector("#mobile-navigation").open');
  await click('.menu-trigger'); await click('#mobile-navigation button.drawer-link');
  await wait('!document.querySelector("#mobile-navigation").open && document.querySelector(".cart-drawer-panel").open');
  await click('[aria-label="Close shopping bag"]');
  await wait('!document.querySelector(".cart-drawer-panel").open');
  await click('.menu-trigger'); await click('#mobile-navigation a[href="/shop/kurtis"]');
  await wait('location.pathname === "/shop/kurtis" && !document.querySelector(".anaya-loading-screen")');
  await check('!document.querySelector("#mobile-navigation").open', 'Mobile navigation closes after category link');
  report.interactions.push('Mobile drawer open/Escape/category navigation; open-drawer resize 390→768→1024→1366→1920→390; no stale top layer/scroll lock');
  console.log('Mobile navigation passed');

  await browser.viewport(912,1368,true);
  await click('.desktop-navigation a[href="/shop/dresses"]',0,true);
  await wait('location.pathname === "/shop/dresses" && !document.querySelector(".anaya-loading-screen")');
  await click('[aria-label="Search products and categories"]',0,true);
  await wait('document.querySelector(".search-dialog").open');
  await wait('document.querySelectorAll(".search-option").length === 9');
  await check('document.activeElement.type === "search"', 'Search autofocus');
  await browser.send('Input.insertText', { text: 'Responsive Kurtis' });
  await wait('document.querySelectorAll(".search-option").length === 1');
  await key('ArrowDown'); await key('Enter');
  await wait('location.pathname === "/products/responsive-kurtis" && !document.querySelector(".anaya-loading-screen")');
  await check('!document.querySelector(".search-dialog").open', 'Search closes after result');
  await click('[aria-label="Search products and categories"]');
  await browser.send('Input.insertText', { text: 'no-such-responsive-product' });
  await wait('!!document.querySelector(".search-empty")');
  await browser.viewport(844,390,true);
  await check('document.querySelector(".search-dialog").getBoundingClientRect().bottom <= innerHeight', 'Search stays in short landscape viewport');
  await key('Escape');
  await wait('!document.querySelector(".search-dialog").open');
  await check('document.activeElement.ariaLabel === "Search products and categories"', 'Search restores focus');
  report.interactions.push('Tablet touch category/search; backend-fixture suggestions, filtering, ArrowDown/Enter result navigation, Escape and focus restoration');
  console.log('Touch navigation and search passed');

  await browser.viewport(390,844);
  await click('.product-gallery-thumbnail',1);
  await check('document.querySelectorAll(".product-gallery-thumbnail")[1].ariaPressed === "true"', 'Gallery thumbnail');
  await key('ArrowLeft');
  await check('document.querySelectorAll(".product-gallery-thumbnail")[0].ariaPressed === "true"', 'Gallery keyboard');
  await click('.product-gallery-main');
  await wait('!!document.querySelector(".product-gallery dialog[open]")');
  await check('getComputedStyle(document.querySelector(".floating-social-contact")).visibility === "hidden"', 'Socials hidden behind gallery');
  await key('ArrowRight'); await key('Escape');
  await wait('!document.querySelector(".product-gallery dialog").open');
  await click('.product-information-item button');
  await check('document.querySelector(".product-information-item button").ariaExpanded === "true"', 'Accordion');
  await click('button[value="cart"]');
  await wait('document.querySelector("form [role=alert]").textContent.length>0');
  await check('document.querySelector("input[value=L]").disabled', 'Zero-stock size disabled');
  await click('input[value="M"]');
  await click('button[value="cart"]');
  await wait('!!document.querySelector(".cart-flight-layer")');
  await check('!document.querySelector("[data-cart-badge]")', 'Empty bag has no count during decorative flight');
  await wait('!document.querySelector(".cart-flight-layer") && document.querySelector("[data-cart-badge]")?.textContent.trim() === "1"');
  await pause(1200);
  await check('!document.querySelector(".cart-drawer-panel").open', 'Add to Cart leaves the drawer closed after the bird lands');
  await check('document.querySelector("[data-cart-badge]").textContent.trim() === "1"', 'Cart count after flight');
  await click('[data-cart-flight-target]');
  await wait('document.querySelector(".cart-drawer-panel").open');
  await click('.cart-drawer-quantity button:last-child');
  await check('document.querySelector(".cart-drawer-quantity output").textContent === "2"', 'Drawer quantity');
  await click('.cart-drawer-actions>.icon-button');
  await wait('!!document.querySelector(".cart-removal-dialog[open]")');
  await click('.cart-removal-cancel');
  await wait('!document.querySelector(".cart-removal-dialog[open]")');
  await check('document.querySelector(".cart-drawer-quantity output").textContent === "2"', 'Removal cancel preserves item');
  await click('[aria-label="Close shopping bag"]');
  await wait('!document.querySelector(".cart-drawer-panel").open');
  report.interactions.push('Product thumbnail/keyboard/enlarge/Escape, accordion, missing-size validation, disabled zero-stock size, Add to Cart/closed drawer/badge, manual drawer opening, quantity and removal cancel');
  console.log('Product and bag interactions passed');

  await navigate('/shop');
  await click('.product-grid li:first-child article>button');
  await click('.header-actions .wishlist-heart');
  await wait('location.pathname === "/wishlist" && !document.querySelector(".anaya-loading-screen")');
  await wait('[...document.querySelectorAll(".product-grid>li")].filter(e=>e.checkVisibility()).length === 1');
  await check('[...document.querySelectorAll(".product-grid>li")].filter(e=>e.checkVisibility()).length === 1', 'Saved wishlist');
  await evaluate('void (window.responsiveShell = [document.querySelector(".site-header"),document.querySelector(".floating-social-contact")]);');
  for (const width of [320,768,1024,1439,1920]) {
    await browser.viewport(width); await layout(`populated wishlist ${width}`);
    await check('document.querySelector("[data-cart-badge]").textContent.trim() === "2" && [...document.querySelectorAll(".product-grid>li")].filter(e=>e.checkVisibility()).length === 1', 'Shopping state survives resizing');
    await check('window.responsiveShell[0]===document.querySelector(".site-header") && window.responsiveShell[1]===document.querySelector(".floating-social-contact")', 'Shared components do not remount when resizing');
  }
  await click('.product-grid li:first-child article>button');
  await wait('!!document.querySelector(".wishlist-empty")');
  await navigate('/cart');
  await wait('location.pathname === "/" && !location.search && document.querySelector(".cart-drawer-panel")?.open');
  for (const width of widths) { await browser.viewport(width); await layout(`populated bag ${width}`); }
  for (const link of ['.cart-drawer-photo', '.cart-drawer-details h3 a']) {
    await click(link);
    await wait('location.pathname === "/products/responsive-kurtis" && !location.search && !document.querySelector(".cart-drawer-panel").open && document.querySelector("input[value=M]:checked")');
    await click('input[value="S"]');
    await click('[data-cart-flight-target]');
    await wait('document.querySelector(".cart-drawer-panel").open');
    await check('document.querySelector(".cart-drawer-quantity output").textContent === "2"', 'Product navigation preserves bag quantity');
  }
  await click('.cart-drawer-quantity button:last-child');
  await check('document.querySelector(".cart-drawer-quantity output").textContent === "3"', 'Bag quantity');
  await click('.cart-drawer-actions>.icon-button');
  await wait('!!document.querySelector(".cart-removal-dialog[open]")');
  await click('.cart-removal-confirm');
  await wait('!!document.querySelector(".cart-drawer-empty")');
  await click('.cart-drawer-empty a');
  await wait('!document.querySelector(".cart-drawer-panel").open');
  report.interactions.push('Wishlist, bag redirect, responsive drawer, quantity, confirmed removal and Continue Shopping');
  console.log('Wishlist and bag passed');

  await navigate('/products/responsive-kurtis'); await browser.viewport(1024,768);
  await click('input[value="S"]'); await click('button[value="buy-now"]');
  await wait('location.pathname === "/login"'); await ready();
  await evaluate(`(() => { for (const [name,value] of Object.entries({email:'test@example.invalid',password:'test password12'})) { const e=document.querySelector('[name="'+name+'"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value); e.dispatchEvent(new Event('input',{bubbles:true})); } document.querySelector('.auth-form').requestSubmit(); })()`);
  await wait('location.pathname === "/products/responsive-kurtis" && document.querySelector("input[value=S]:checked") && !document.querySelector("dialog[open]")');
  await evaluate('document.querySelector("button[value=buy-now]").click()');
  await wait('location.pathname === "/checkout"'); await ready();
  for (const width of [320,390,768,834,1024,1366,1920]) { await browser.viewport(width); await layout(`populated checkout ${width}`); }
  await click('#main-content button');
  await wait('[...document.querySelectorAll("#main-content [role=status]")].some(e=>e.checkVisibility()&&e.textContent.includes("Demo complete"))');
  await check('!document.querySelector("[data-cart-badge]")', 'Buy Now does not change bag');
  report.interactions.push('Buy Now→mocked customer sign-in→populated checkout matrix→demo completion; bag unchanged, no real account/email/order/payment');
  console.log('Demo checkout passed');

  await navigate('/'); await browser.viewport(1366,768);
  await heroLayout('before automatic rotation');
  const active = await evaluate('document.querySelector(".hero-panel[data-state=active]").ariaLabel');
  await pause(5200);
  await check(`document.querySelector('.hero-panel[data-state=active]').ariaLabel !== ${JSON.stringify(active)}`, 'Carousel autoplay');
  await pause(650); await heroLayout('after automatic rotation');
  const animationWidths=await evaluate(`new Promise(resolve=>{const frames=[];const started=performance.now();function sample(){frames.push([document.documentElement.scrollWidth,document.documentElement.clientWidth]);if(performance.now()-started<650)requestAnimationFrame(sample);else resolve(frames);}document.querySelector('.hero-next').click();sample();})`);
  assert.ok(animationWidths.every(([scroll,client])=>scroll<=client),'Slide animation never widens the document');
  await heroLayout('after animated next');
  await click('.hero-next'); const next = await evaluate('document.querySelector(".hero-panel[data-state=active]").ariaLabel');
  await click('.hero-prev');
  await check(`document.querySelector('.hero-panel[data-state=active]').ariaLabel !== ${JSON.stringify(next)}`, 'Carousel previous');
  await click('.hero-dots button',2);
  await check('document.querySelectorAll(".hero-dots button")[2].ariaCurrent === "true"', 'Carousel indicator');
  await pause(650); await heroLayout('after manual navigation');
  const featuredPath = await evaluate('document.querySelector(".hero-panel[data-state=active] .hero-product-link").pathname');
  assert.match(featuredPath, /^\/products\//);
  await click('.hero-panel[data-state=active] .hero-product-link');
  await wait(`location.pathname === ${JSON.stringify(featuredPath)} && !document.querySelector(".anaya-loading-screen")`);
  await click('.brand'); await wait('location.pathname === "/" && !document.querySelector(".anaya-loading-screen")');
  await evaluate('history.back()'); await wait(`location.pathname === ${JSON.stringify(featuredPath)}`); await ready();
  await evaluate('history.forward()'); await wait('location.pathname === "/"'); await ready();
  await browser.send('Page.reload', { ignoreCache: true }); await ready();
  await layout('hard refresh');
  report.interactions.push('Carousel automatic rotation/previous/next/dots/banner navigation, logo link, browser Back/Forward, hard refresh; social visibility returns');

  for (const [width,height] of [[768,1024],[1024,768],[834,1194],[1194,834],[1280,720],[1366,768],[1440,900],[1536,864],[1920,1080],[844,390]]) {
    await browser.viewport(width,height); await layout(`${width}x${height}`);
  }
  // Browser page zoom changes the effective CSS viewport. CDP pageScaleFactor is
  // pinch zoom, so do not label it as Ctrl+ browser zoom. Test effective widths.
  for (const width of [1093,910,819,683,512]) { await browser.viewport(width); await layout(`zoom-equivalent CSS viewport ${width}`); }
  report.interactions.push('Portrait/landscape/iPad/laptop dimensions; zoom-equivalent CSS widths (actual browser toolbar zoom remains manual)');
  await evaluate('document.activeElement?.blur(); window.scrollTo(0,0);');
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 120 });
  await wait('!!document.querySelector(".floating-social-contact[data-mascot]")');
  await check('document.querySelector(".social-mascot").getBoundingClientRect().width > 0', 'Existing mascot rendered');
  await wait('!document.querySelector(".floating-social-contact[data-mascot]")');
  await layout('mascot completed');
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await wait('document.querySelector(".floating-social-contact").dataset.animationPaused === "true"');
  await check('getComputedStyle(document.querySelector(".social-mascot")).display === "none"', 'Reduced motion preserved');
  await layout('reduced motion');
  report.interactions.push('Startup loader hides/returns helplines; mobile-menu-to-bag handoff; search empty/short landscape states; actual cart flight/badge hold; social mascot completion and reduced motion');
  assert.deepEqual(report.errors, [], 'No uncaught browser exceptions');
  console.log(report.interactions.join('\n'));
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = error.message;
  await browser.screenshot(`${output}/failure.png`);
  throw error;
} finally {
  await writeFile(`${output}/results.json`, JSON.stringify(report,null,2));
  await writeFile(`${heroOutput}/geometry.json`, JSON.stringify(report.heroGeometry,null,2));
  await browser.close();
}
