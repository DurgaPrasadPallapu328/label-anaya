import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { launchBrowser } from './helpers/chromium.mjs';

// Use the same owned production server and both fixture preloaders as auth.browser.
// Every auth response is intercepted here as well; no live mutation is possible.
const origin = process.env.AUTH_TEST_ORIGIN || 'http://localhost:3010';
const phase = process.env.AUTH_SIZING_PHASE === 'before' ? 'before' : 'after';
const output = `coverage/auth-sizing/${phase}`;
const dimensions = [[320,568],[360,800],[390,844],[440,956],[768,1024],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]];
const allRoutes = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/account', '/account/change-password', '/account/profile', '/account/addresses', '/account/addresses/new', '/account/addresses/22222222-2222-4222-8222-222222222222'];
const routes = process.argv.includes('--login-only') ? ['/login'] : allRoutes;
const browser = await launchBrowser({ nativeZoom: true });
const report = { dimensions, layouts: [], accessibility: [], failures: [], errors: [] };
const customer = { id: 'layout-fixture', userCode: 'TEST001', firstName: 'Test', lastName: 'Customer', email: 'layout@example.invalid', phone: null, role: 'customer', status: 'active', emailVerified: false };
let protectedPage = false;
browser.on('Runtime.exceptionThrown', event => report.errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text));
await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/auth/*' }, { urlPattern: '*/api/users/profile*' }, { urlPattern: '*/api/users/addresses*' }] });
browser.on('Fetch.requestPaused', event => {
  const path = new URL(event.request.url).pathname;
  const me = path.endsWith('/me');
  const profile = path.endsWith('/api/users/profile');
  const addresses = path.includes('/api/users/addresses');
  const address = { id: '22222222-2222-4222-8222-222222222222', addressType: 'home', recipientName: 'Test Customer', phone: '+919000000001', addressLine1: 'Flat 101', addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN', isDefault: true, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z' };
  const payload = addresses && protectedPage ? (path.endsWith('/addresses') ? { addresses: [address] } : { address }) : (me || profile) && protectedPage ? { user: customer } : { error: 'Fixture: please check your details.' };
  browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: ((addresses || me || profile) && protectedPage) ? 200 : me ? 401 : 400,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Cache-Control', value: 'no-store' }],
    body: Buffer.from(JSON.stringify(payload)).toString('base64'),
  }).catch(error => report.errors.push(error.message));
});

async function navigate(route) {
  protectedPage = route.startsWith('/account');
  const previous = await browser.evaluate('performance.timeOrigin');
  const token = ['/reset-password', '/verify-email'].includes(route) ? '?token=' + 'a'.repeat(64) : '';
  await browser.send('Page.navigate', { url: origin + route + token });
  await browser.waitFor(`performance.timeOrigin !== ${previous} && document.readyState === 'complete' && !!document.querySelector('.auth-card') && !document.querySelector('.anaya-loading-screen') && !document.querySelector('[aria-label="Checking account"]')`);
  if (route.includes('password') || route === '/verify-email' || route === '/account/profile' || route.startsWith('/account/addresses/')) await browser.waitFor('!!document.querySelector(".auth-form")');
  if (route === '/account/addresses') await browser.waitFor('!!document.querySelector(".auth-address-list") || document.querySelector("#main-content")?.textContent.includes("No delivery addresses yet")');
}

function geometry() {
  const rect = element => { const r = element.getBoundingClientRect(); return { top:r.top, bottom:r.bottom, left:r.left, right:r.right, width:r.width, height:r.height }; };
  const visible = element => !element.closest('dialog:not([open])');
  const header = document.querySelector('.site-header'), main = document.querySelector('.auth-page'), card = document.querySelector('.auth-card');
  const heading = card.querySelector('h1'), mainStyle = getComputedStyle(main), cardStyle = getComputedStyle(card);
  const inputs = [...card.querySelectorAll('input:not([type=checkbox]), select')].filter(visible);
  const social = [...document.querySelectorAll('.floating-social-button')].map(rect);
  const targets = [...card.querySelectorAll('input,button,a')].filter(visible).map(rect);
  const vertical = [...card.children].filter(e => e.getBoundingClientRect().height && e.textContent.trim()).map(rect);
  const text = [];
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent.trim()) continue;
    const range = document.createRange(); range.selectNode(walker.currentNode);
    for (const r of range.getClientRects()) if (r.width && r.height) text.push({ left:r.left, right:r.right, top:r.top, bottom:r.bottom });
  }
  return {
    width:innerWidth, height:innerHeight, rootFont:parseFloat(getComputedStyle(document.documentElement).fontSize), dpr:devicePixelRatio,
    visualScale:visualViewport.scale, available:innerHeight-header.getBoundingClientRect().height,
    documentHeight:document.documentElement.scrollHeight, documentWidth:document.documentElement.scrollWidth, clientWidth:document.documentElement.clientWidth,
    header:rect(header), main:rect(main), card:rect(card), heading:rect(heading), headingFont:parseFloat(getComputedStyle(heading).fontSize),
    body:rect(document.body), pagePadding:[parseFloat(mainStyle.paddingTop),parseFloat(mainStyle.paddingBottom)], cardPadding:parseFloat(cardStyle.paddingTop),
    overflow:[mainStyle.overflowY,cardStyle.overflowY,getComputedStyle(document.body).overflowY,getComputedStyle(document.documentElement).overflowY],
    scaling:[mainStyle.transform,cardStyle.transform,getComputedStyle(document.documentElement).zoom],
    text, vertical, social, targets,
    fields:[...card.querySelectorAll('.auth-field')].map(field => ({ label:rect(field.querySelector('label')), input:rect(field.querySelector('input, select')) })),
    inputs:inputs.map(input => ({ ...rect(input),font:parseFloat(getComputedStyle(input).fontSize),lineHeight:parseFloat(getComputedStyle(input).lineHeight) })),
    eyes:[...card.querySelectorAll('.auth-password')].map(field => ({ button:rect(field.querySelector('button')), input:rect(field.querySelector('input')) })),
    submit:[...card.querySelectorAll('[type=submit]')].filter(visible).map(rect), links:[...card.querySelectorAll('.auth-links a')].filter(visible).map(rect),
    buttons:[...card.querySelectorAll('.auth-button')].filter(visible).map(rect),
    formGap:card.querySelector('.auth-fields') ? parseFloat(getComputedStyle(card.querySelector('.auth-fields')).rowGap) : null,
  };
}

function validate(g, route, label, requireLoginFit) {
  const expect = (condition, reason) => { if (!condition) report.failures.push(`${label}: ${reason}`); };
  expect(g.documentWidth <= g.clientWidth + 1, 'horizontal overflow');
  expect(Math.abs(g.main.left - g.body.left - (g.body.width-g.main.width)/2) <= 1, 'card is not centered in the content area');
  expect(g.card.top >= g.header.bottom - 1, 'card overlaps the navbar');
  expect(g.card.width <= g.body.width - g.rootFont + 1 && g.card.width <= g.rootFont * 34, 'card width is disproportionate');
  expect(g.headingFont/g.rootFont >= 1.7 && g.headingFont/g.rootFont <= 2.6, 'heading proportion');
  expect(g.cardPadding/g.rootFont >= 1.2 && g.cardPadding/g.rootFont <= 2.1, 'card padding proportion');
  expect(g.inputs.every(input => input.height >= 44 && input.font >= 16 && input.height >= input.lineHeight && input.height/input.font <= 3.4), 'input readability or sizing');
  expect(g.buttons.every(button => button.height >= 44), 'primary touch target is too small');
  expect(g.links.every(link => link.height >= 24), 'navigation target is too small');
  expect(g.fields.every(field => field.label.bottom <= field.input.top + 1), 'label overlaps its input');
  expect(g.fields.every((field,index) => !index || field.label.top >= g.fields[index-1].input.bottom), 'fields overlap');
  expect(g.eyes.every(({button,input}) => button.width >= 44 && button.height >= 44 && button.left >= input.left && button.right <= input.right && button.top >= input.top && button.bottom <= input.bottom), 'eye control is clipped or too small');
  expect(g.vertical.every((r,index) => !index || r.top >= g.vertical[index-1].bottom - 1), 'card sections overlap');
  expect(g.text.every(r => r.left >= g.card.left - 1 && r.right <= g.card.right + 1 && r.top >= g.card.top - 1 && r.bottom <= g.card.bottom + 1), 'text extends outside the card');
  expect(g.overflow.every(value => !['hidden','clip'].includes(value)), 'overflow is concealed');
  expect(g.scaling[0] === 'none' && g.scaling[1] === 'none' && g.scaling[2] === '1', 'CSS scaling is in use');
  const intersects = (a,b) => a.left < b.right-1 && a.right > b.left+1 && a.top < b.bottom-1 && a.bottom > b.top+1;
  expect(!g.social.some(social => g.targets.some(target => intersects(social,target))), 'support controls overlap a form control');
  if (requireLoginFit && route === '/login') {
    expect(g.documentHeight <= g.height + 1, `login unnecessarily scrolls (${g.documentHeight} > ${g.height})`);
    expect(g.card.height <= g.available - g.rootFont * 4, 'login lacks comfortable vertical clearance');
    expect([...g.submit,...g.links].every(r => r.top >= g.header.bottom && r.bottom <= g.height - g.rootFont), 'login actions are outside the viewport');
  }
}

async function record(route, label, group, requireLoginFit = false, screenshot = false) {
  await browser.evaluate('window.scrollTo(0,0)');
  const g = await browser.evaluate(`(${geometry.toString()})()`);
  validate(g,route,label,requireLoginFit);
  // A long form is allowed to scroll. Its final actions must actually remain
  // reachable and clickable, rather than passing an overflow-only assertion.
  const reachable = await browser.evaluate(`(async () => {
    const candidates = [...document.querySelectorAll('.auth-card [type=submit],.auth-card .auth-links a,.auth-account-actions a,.auth-account-actions button,.floating-social-button')].filter(element => !element.closest('dialog:not([open])'));
    for (const element of candidates) {
      element.scrollIntoView({block:'center'});
      await new Promise(requestAnimationFrame);
      const r=element.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      const points=[[x,y],[r.left+2,y],[r.right-2,y]];
      if (y<document.querySelector('.site-header').getBoundingClientRect().bottom || y>innerHeight
          || !points.every(([px,py]) => element.contains(document.elementFromPoint(px,py)))) return false;
    }
    window.scrollTo(0,0);
    return true;
  })()`);
  if (!reachable) report.failures.push(`${label}: final actions are clipped, covered or unreachable after scrolling`);
  report[group].push({route,label,...g,reachable});
  if (screenshot) await browser.screenshot(`${output}/${label.replaceAll(/[^a-zA-Z0-9-]/g,'_')}.png`);
  return g;
}

try {
  await mkdir(output,{recursive:true});
  for (const route of routes) {
    await navigate(route);
    for (const [width,height] of dimensions) {
      await browser.viewport(width,height);
      await record(route,`${route}-${width}x${height}`,'layouts',width>=1024 && height>=720,[320,1366,1920].includes(width));
    }
  }
  console.log(`${report.layouts.length} exact-viewport layouts measured`);
  if (!process.argv.includes('--login-only')) {
    // Real browser zoom: remove device-metric overrides and resize the native
    // browser window, then use tabs.setZoom in the disposable profile.
    await browser.send('Emulation.clearDeviceMetricsOverride');
    const {targetInfo:{targetId}}=await browser.send('Target.getTargetInfo');
    const {windowId}=await browser.send('Browser.getWindowForTarget',{targetId},true);
    await browser.send('Browser.setWindowBounds',{windowId,bounds:{width:1366,height:900}},true);
    for (const route of routes) {
      await navigate(route);
      await browser.setBrowserZoom(1);
      const baseDpr = await browser.evaluate('devicePixelRatio');
      for (const factor of [1.25,1.5,2]) {
        assert.equal(await browser.setBrowserZoom(factor),factor);
        const g=await record(route,`${route}-native-zoom-${factor*100}`,'accessibility',false,route==='/login');
        assert.ok(Math.abs(g.dpr/baseDpr-factor)<.02,'native zoom must change DPR');
        assert.equal(g.visualScale,1,'pinch scale must remain one');
      }
      await browser.setBrowserZoom(1);
    }
    assert.equal(await browser.setDefaultFontSize(32),32);
    for (const route of routes) {
      await navigate(route);
      for (const [width,height] of [[390,844],[768,1024]]) {
        await browser.viewport(width,height);
        await browser.waitFor('parseFloat(getComputedStyle(document.documentElement).fontSize) === 32');
        await record(route,`${route}-${width}x${height}-text-200`,'accessibility',false,route==='/login');
      }
    }
    assert.equal(await browser.setDefaultFontSize(16),16);
    await navigate('/login');
    await browser.viewport(390,320);
    await browser.evaluate('document.querySelector("[name=password]").focus()');
    await record('/login','login-keyboard-sized-viewport','accessibility');
    await browser.evaluate('document.querySelector(".auth-form").requestSubmit()');
    await browser.waitFor('!!document.querySelector("[aria-invalid=true]")');
    await record('/login','login-validation-errors','accessibility');
    await navigate('/register');
    await browser.viewport(320,568);
    await browser.evaluate('document.querySelector(".auth-form").requestSubmit()');
    await browser.waitFor('!!document.querySelector("[aria-invalid=true]")');
    await record('/register','registration-validation-errors','accessibility');
  }
  assert.deepEqual(report.errors,[],'no browser runtime errors');
  assert.deepEqual(report.failures,[],'responsive sizing requirements');
  report.passed=true;
  console.log(JSON.stringify({layouts:report.layouts.length,accessibility:report.accessibility.length,failures:report.failures,errors:report.errors},null,2));
} finally {
  await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));
  await browser.close();
}
