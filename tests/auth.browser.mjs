import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { launchBrowser } from './helpers/chromium.mjs';

// Run only against an owned server started with BOTH auth-fixture.cjs and catalog-fixture.cjs.
// Intercept every auth request in Chromium as well: even a misconfigured server
// cannot reach a real auth endpoint from this test browser.
const origin = process.env.AUTH_TEST_ORIGIN || 'http://localhost:3000';
const browser = await launchBrowser();
const report = { checks: [], layouts: [], errors: [] };
const user = { id: 'fixture-customer', userCode: 'TEST001', firstName: 'Test', lastName: 'Customer', email: 'test@example.invalid', phone: '+14155552671', role: 'customer', status: 'active', emailVerified: false };
let signedIn = false;
let failLogout = false;
let meOffline = false;
let meFailureStatus = 503;
let verifyCount = 0;
let mutationCount = 0;
let delayedMe = null;
let sent = false;
const requests = [];
const evaluate = expression => browser.evaluate(expression);
const wait = expression => browser.waitFor(expression);
const check = async (expression, label) => { assert.ok(await evaluate(`Boolean(${expression})`), label); report.checks.push(label); };
const text = word => `document.querySelector('#main-content')?.textContent.includes(${JSON.stringify(word)})`;
async function respond(event, body, status = 200, extra = []) {
  await browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: status, responseHeaders: [
    { name: 'Content-Type', value: 'application/json' }, { name: 'Cache-Control', value: 'no-store' }, ...extra,
  ], body: Buffer.from(status === 204 ? '' : JSON.stringify(body)).toString('base64') });
}
async function intercept(event) {
  const action = new URL(event.request.url).pathname.split('/').pop();
  const body = event.request.postData ? JSON.parse(event.request.postData) : {};
  requests.push({ action, method: event.request.method, body });
  if (action !== 'me') mutationCount++;
  if (action === 'me') {
    if (delayedMe) { delayedMe(event); return; }
    return respond(event, meOffline ? { error: 'Unable to reach the account service.' } : signedIn ? { user } : { error: 'Sign in again.' }, meOffline ? meFailureStatus : signedIn ? 200 : 401);
  }
  if (action === 'login') {
    if (body.email === 'invalid@example.invalid') return respond(event, { error: 'Invalid email or password.' }, 401);
    if (body.email === 'blocked@example.invalid') return respond(event, { error: 'Account unavailable.' }, 403);
    if (body.email === 'limited@example.invalid') return respond(event, { error: 'Too many requests.' }, 429, [{ name: 'Retry-After', value: '60' }]);
    if (body.email === 'offline@example.invalid') return browser.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'InternetDisconnected' });
    signedIn = true; return respond(event, { user });
  }
  if (action === 'register') return body.email === 'existing@example.invalid' ? respond(event, { error: 'This email is already registered. Sign in or recover your password.' }, 409) : respond(event, { user, verification: body.email === 'mail-unavailable@example.invalid' ? 'unavailable' : 'sent' }, 201);
  if (action === 'forgot-password') return body.email === 'offline@example.invalid' ? respond(event, { error: 'This service is temporarily unavailable.' }, 503) : respond(event, { message: 'generic', expiresIn: 300, resendAfter: 60 });
  if (action === 'verify-reset-otp') return respond(event, { verified: true, resetToken: 'r'.repeat(43), expiresIn: 600 });
  if (action === 'verify-email') {
    verifyCount++;
    if (body.token !== 'a'.repeat(64)) return respond(event, { error: 'Invalid or expired verification link.' }, 400);
    user.emailVerified = true; return respond(event, { emailVerified: true });
  }
  if (action === 'send-verification-email') {
    if (user.emailVerified) return respond(event, { verification: 'already_verified' });
    if (sent) return respond(event, { error: 'Wait one minute between requests.' }, 429, [{ name: 'Retry-After', value: '60' }]);
    sent = true; return respond(event, { verification: 'sent' });
  }
  if (action === 'logout') {
    if (failLogout) return respond(event, { error: 'Unable to revoke session.' }, 503);
    signedIn = false; return respond(event, null, 204);
  }
  if (action === 'change-password' && body.currentPassword === 'wrong-password12') return respond(event, { error: 'Incorrect current password.' }, 403);
  if (action === 'reset-password' && body.token !== 'r'.repeat(43)) return respond(event, { code: 'INVALID_RESET_TOKEN' }, 400);
  if (['change-password', 'reset-password'].includes(action)) { signedIn = false; return respond(event, { message: 'Password updated.' }); }
  throw new Error(`Unexpected auth action: ${action}`);
}
async function interceptProfile(event) {
  const body = event.request.postData ? JSON.parse(event.request.postData) : {};
  requests.push({ action: 'profile', method: event.request.method, body });
  mutationCount++;
  if (!signedIn) return respond(event, { error: 'Please sign in again.' }, 401);
  if ('firstName' in body) user.firstName = body.firstName;
  if ('lastName' in body) user.lastName = body.lastName;
  if ('phone' in body) user.phone = body.phone;
  if ('email' in body) user.email = body.email;
  return respond(event, { user });
}
const addresses = [];
function addressRecord(body, id, isDefault) {
  return {
    id, addressType: body.addressType || 'home', recipientName: body.recipientName, phone: body.phone,
    addressLine1: body.addressLine1, addressLine2: body.addressLine2 ?? null, landmark: body.landmark ?? null,
    city: body.city, state: body.state, postalCode: body.postalCode, country: body.country || 'IN',
    isDefault, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
  };
}
function sortedAddresses() {
  return [...addresses].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}
async function interceptAddresses(event) {
  const url = new URL(event.request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const id = parts[3];
  const makeDefault = parts[4] === 'default';
  const body = event.request.postData ? JSON.parse(event.request.postData) : {};
  requests.push({ action: 'addresses', method: event.request.method, body, path: url.pathname });
  mutationCount++;
  if (!signedIn) return respond(event, { error: 'Please sign in again.' }, 401);
  if (event.request.method === 'GET' && !id) return respond(event, { addresses: sortedAddresses() });
  if (event.request.method === 'POST' && !id) {
    const created = addressRecord(body, `22222222-2222-4222-8222-${String(addresses.length + 1).padStart(12, '0')}`, addresses.length === 0 || body.isDefault === true);
    if (created.isDefault) addresses.forEach(item => { item.isDefault = false; });
    addresses.push(created);
    return respond(event, { address: created }, 201);
  }
  const current = addresses.find(item => item.id === id);
  if (!current) return respond(event, { error: 'Address not found.' }, 404);
  if (event.request.method === 'GET') return respond(event, { address: current });
  if (event.request.method === 'PATCH' && makeDefault) {
    addresses.forEach(item => { item.isDefault = item.id === id; });
    return respond(event, { address: addresses.find(item => item.id === id) });
  }
  if (event.request.method === 'PATCH') {
    Object.assign(current, body);
    return respond(event, { address: current });
  }
  if (event.request.method === 'DELETE') {
    const wasDefault = current.isDefault;
    addresses.splice(addresses.indexOf(current), 1);
    if (wasDefault && addresses[0]) addresses[0].isDefault = true;
    return respond(event, null, 204);
  }
  throw new Error(`Unexpected address request: ${event.request.method} ${url.pathname}`);
}
let routeUnderTest = '';
browser.on('Runtime.exceptionThrown', event => {
  const message = `${routeUnderTest}: ${event.exceptionDetails.exception?.description || event.exceptionDetails.text}`;
  report.errors.push(message); console.log('Browser exception:', message);
});
await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/auth/*' }, { urlPattern: '*/api/users/profile*' }, { urlPattern: '*/api/users/addresses*' }, { urlPattern: '*res.cloudinary.com*' }] });
browser.on('Fetch.requestPaused', event => {
  const job = event.request.url.includes('/api/users/addresses') ? interceptAddresses(event) : event.request.url.includes('/api/users/profile') ? interceptProfile(event) : event.request.url.includes('/api/auth/') ? intercept(event) : browser.send('Fetch.fulfillRequest', { requestId: event.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }], body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="100%" height="100%" fill="#eae8d5"/></svg>').toString('base64') });
  job.catch(error => report.errors.push(error.message));
});
async function navigate(route) {
  routeUnderTest = route.split('?')[0];
  const previousDocument = await evaluate('performance.timeOrigin');
  await browser.send('Page.navigate', { url: origin + route });
  await wait(`performance.timeOrigin !== ${previousDocument} && document.readyState === "complete" && !!document.querySelector("#main-content") && !document.querySelector(".anaya-loading-screen")`);
  await wait(`!document.querySelector('[aria-label="Checking account"]')`);
}
async function fill(values) {
  for (const [name, value] of Object.entries(values)) await evaluate(`(() => { const e=document.querySelector('[name="${name}"]'); if(!e) throw new Error('Missing field ${name}'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)}); e.dispatchEvent(new Event('input',{bubbles:true})); })()`);
}
const submit = () => evaluate('document.querySelector(".auth-form").requestSubmit()');
const meCount = () => requests.filter(request => request.action === 'me').length;
const settle = () => evaluate('new Promise(resolve => setTimeout(resolve, 500))');
const regainFocus = () => evaluate('window.dispatchEvent(new Event("blur")); window.dispatchEvent(new Event("focus"))');
async function clickInput(name) {
  const { x, y } = await evaluate(`(() => { const r = document.querySelector('[name="${name}"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function login() {
  await navigate('/login'); await fill({ email: user.email, password: 'test-password12' }); await submit();
  await wait('location.pathname === "/"');
}
async function layout(label) {
  await check('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1', `${label}: no horizontal overflow`);
  await check('[...document.querySelectorAll(".auth-field input")].every(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.height>=44})', `${label}: fluid accessible inputs`);
  await check('document.querySelectorAll(".floating-social-contact").length === 1', `${label}: shared social controls preserved`);
  await check(`(() => {
    const page = document.querySelector('.auth-page');
    const card = page.getBoundingClientRect();
    const body = document.body.getBoundingClientRect();
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (page.classList.contains('auth-page-split') && innerWidth >= 768) {
      const brand = document.querySelector('.auth-split-brand').getBoundingClientRect();
      const panel = document.querySelector('.auth-split-panel').getBoundingClientRect();
      const form = document.querySelector('.auth-card').getBoundingClientRect();
      const copy = document.querySelector('.auth-split-copy').getBoundingClientRect();
      return brand.right <= panel.left + 1 && form.left >= panel.left - 1 && form.right <= panel.right + 1
        && Math.abs((copy.top + copy.bottom) / 2 - innerHeight / 2) <= 2
        && Math.abs((copy.left + copy.right) / 2 - (brand.left + brand.right) / 2) <= 2;
    }
    if (page.classList.contains('auth-page-split')) {
      const brand = document.querySelector('.auth-split-brand');
      return getComputedStyle(brand).display === 'none' && card.width <= root * 34 && Math.abs(card.left - body.left - (body.width - card.width) / 2) <= 1;
    }
    return card.width <= root * 34 && Math.abs(card.left - body.left - (body.width - card.width) / 2) <= 1;
  })()`, `${label}: compact centered card`);
  await check(`(() => {
    const inputs = [...document.querySelectorAll('.auth-field input')];
    return inputs.every(input => Math.abs((input.closest('.phone-field') || input).getBoundingClientRect().width - inputs[0].getBoundingClientRect().width) <= 1 && input.getBoundingClientRect().height >= 44)
      && [...document.querySelectorAll('.phone-prefix')].every(button => button.offsetHeight >= 44 && button.offsetWidth >= 44)
      && [...document.querySelectorAll('.auth-password')].every(field => {
        const input = field.querySelector('input').getBoundingClientRect(), button = field.querySelector('button').getBoundingClientRect();
        return button.width >= 44 && button.height >= 44 && button.left >= input.left && button.right <= input.right && button.top >= input.top && button.bottom <= input.bottom
          && parseFloat(getComputedStyle(field.querySelector('input')).paddingInlineEnd) >= button.width + input.right - button.right;
      });
  })()`, `${label}: consistent inputs and inset touch targets`);
  if (label.startsWith('/register ')) await check(`(() => {
    const signIn = document.querySelector('.auth-form .auth-links a[href^="/login"]');
    const submit = document.querySelector('.auth-form [type=submit]');
    return !!signIn && !!submit && signIn.getBoundingClientRect().bottom <= submit.getBoundingClientRect().top + 1
      && !document.querySelector('a[href="/forgot-password"]') && !document.body.textContent.includes('Recover your password');
  })()`, `${label}: sign in sits above create account without password recovery`);
  if (label.startsWith('/login ')) await check(`(() => {
    const field = document.querySelector('[name=password]').closest('.auth-field');
    const link = field.querySelector('a[href="/forgot-password"]');
    if (!link || field.querySelector('.auth-help')) return false;
    const create = field.querySelector('a[href^="/register"]');
    const submit = document.querySelector('.auth-form [type=submit]').getBoundingClientRect();
    const input = field.querySelector('input').getBoundingClientRect(), recovery = link.getBoundingClientRect(), account = create?.getBoundingClientRect();
    return !!create && recovery.top >= input.bottom && Math.abs(recovery.right - input.right) <= 1 && document.querySelectorAll('a[href="/forgot-password"]').length === 1
      && account.top >= input.bottom && Math.abs(account.left - input.left) <= 1 && Math.abs(account.top - recovery.top) <= 2
      && recovery.bottom <= submit.top + 1 && account.bottom <= submit.top + 1;
  })()`, `${label}: right-aligned recovery without login password guidance`);
  report.layouts.push(label);
}
async function passwordControls() {
  const names = await evaluate('[...document.querySelectorAll(".auth-password input")].map(input => input.name)');
  const before = { mutations: mutationCount, me: meCount() };
  for (const name of names) {
    await evaluate(`(() => {
      const input = document.querySelector('[name="${name}"]'), button = input.nextElementSibling;
      window.visibilityFixture = input.value;
      input.value = 'visibility test12';
      button.click();
    })()`);
    await check(`(() => {
      const input = document.querySelector('[name="${name}"]'), button = input.nextElementSibling;
      return input.type === 'text' && input.value === 'visibility test12' && button.getAttribute('aria-pressed') === 'true'
        && button.getAttribute('aria-label').startsWith('Hide ') && button.getAttribute('aria-controls') === input.id
        && !button.textContent.trim() && button.querySelector('svg[aria-hidden="true"]')
        && [...document.querySelectorAll('.auth-password input')].filter(other => other !== input).every(other => other.type === 'password');
    })()`, `${name}: labelled eye-off icon reveals only its password`);
    await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await evaluate(`document.querySelector('[name="${name}"]').nextElementSibling.focus()`);
    await check(`getComputedStyle(document.activeElement).outlineStyle !== 'none'`, `${name}: keyboard focus remains visible`);
    await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' });
    await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    await check(`(() => {
      const input = document.querySelector('[name="${name}"]'), button = input.nextElementSibling;
      return input.type === 'password' && input.value === 'visibility test12' && button.getAttribute('aria-pressed') === 'false'
        && button.getAttribute('aria-label').startsWith('Show ') && !!button.querySelector('svg');
    })()`, `${name}: Space masks the password without changing its value`);
    await evaluate(`document.querySelector('[name="${name}"]').value = window.visibilityFixture`);
  }
  await settle();
  assert.equal(mutationCount, before.mutations, 'password icons never submit the form');
  assert.equal(meCount(), before.me, 'password icons never validate the session');
  await evaluate('document.activeElement?.blur(); window.scrollTo(0, 0)');
}
try {
  await mkdir('coverage/auth', { recursive: true });
  await navigate('/account');
  await wait('location.pathname === "/login"');
  await check('new URL(location.href).searchParams.get("returnTo") === "/account"', 'guest account navigation is protected');
  await navigate('/account/profile');
  await wait('location.pathname === "/login"');
  await check('new URL(location.href).searchParams.get("returnTo") === "/account/profile"', 'guest profile navigation is protected');
  await navigate('/account/addresses');
  await wait('location.pathname === "/login"');
  await check('new URL(location.href).searchParams.get("returnTo") === "/account/addresses"', 'guest address navigation is protected');
  for (const route of ['/login', '/register', '/forgot-password', '/verify-email?token=' + 'a'.repeat(64)]) {
    await navigate(route);
    await passwordControls();
    if (route.startsWith('/register')) await check(`!!document.querySelector('.auth-password + .auth-help')`, `${route.split('?')[0]}: password requirements remain visible`);
    for (const width of [320, 390, 600, 768, 834, 1024, 1366, 1920]) {
      await browser.viewport(width, 850); await layout(`${route.split('?')[0]} ${width}`);
      if ([390, 834, 1366].includes(width)) await browser.screenshot(`coverage/auth/${route.split('?')[0].slice(1)}-${width}.png`);
    }
  }
  console.log('Public pages: mobile/desktop layouts passed');
  const beforeLoad = meCount();
  await navigate('/login'); await settle();
  assert.equal(meCount(), beforeLoad + 1, 'a full page load restores the session exactly once');
  const beforeFocus = meCount();
  await clickInput('email');
  await evaluate('document.querySelector("[name=password]").focus()');
  await submit(); await settle();
  assert.equal(meCount(), beforeFocus, 'clicking, focusing and local validation of inputs do not check the session');
  report.checks.push('input clicks, programmatic focus and validation focus make no session requests');
  await evaluate('window.dispatchEvent(new Event("focus"))');
  await settle();
  assert.equal(meCount(), beforeFocus, 'focus without a departure does not revalidate the restored session');
  await evaluate('window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }))');
  await settle();
  assert.equal(meCount(), beforeFocus, 'duplicate focus and ordinary pageshow do not revalidate the restored session');
  report.checks.push('initial restoration is not repeated by duplicate focus or ordinary pageshow');
  await regainFocus(); await settle();
  assert.equal(meCount(), beforeFocus + 1, 'a real window departure and return validates even a known guest');
  await evaluate('window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))');
  await settle();
  assert.equal(meCount(), beforeFocus + 2, 'back/forward cache restoration validates the session');
  report.checks.push('window return and back/forward cache restoration validate a guest session');

  // Real tab activation supplies visibilitychange and focus, often as a pair.
  const { targetInfo: { targetId: mainTarget } } = await browser.send('Target.getTargetInfo');
  const { targetId: otherTarget } = await browser.send('Target.createTarget', { url: 'about:blank', background: true }, true);
  const beforeTabReturn = meCount();
  await browser.send('Target.activateTarget', { targetId: otherTarget }, true);
  await wait('document.visibilityState === "hidden"'); await settle();
  assert.equal(meCount(), beforeTabReturn, 'leaving a browser tab does not validate');
  await browser.send('Target.activateTarget', { targetId: mainTarget }, true);
  await wait('document.visibilityState === "visible"'); await settle();
  assert.equal(meCount(), beforeTabReturn + 1, 'visibility and focus from a tab return share one validation');
  await browser.send('Target.closeTarget', { targetId: otherTarget }, true);
  report.checks.push('a real browser tab return performs exactly one session check');

  await navigate('/register'); await submit();
  await wait('document.querySelector("[name=firstName]").getAttribute("aria-invalid") === "true"');
  await check('document.querySelector("[name=firstName]").getAttribute("aria-invalid") === "true" && document.activeElement.name === "firstName"', 'inline validation focuses first invalid field');
  await check('document.querySelector(".phone-prefix").textContent.includes("+91")', 'phone defaults to India');
  await evaluate('document.querySelector(".phone-prefix").click()');
  await wait('document.activeElement.role === "combobox"');
  await browser.send('Input.insertText', {text:'+44'});
  await wait('document.querySelector(".phone-menu [role=option]")?.textContent.includes("+44")');
  await check('[...document.querySelectorAll(".phone-menu [role=option]")].every(el => el.textContent.includes("+44"))', 'country search filters by dial code');
  await evaluate('document.querySelector(".phone-menu [role=option]").click()');
  await wait('document.activeElement.name === "phone" && document.querySelector(".phone-prefix").textContent.includes("+44")');
  await evaluate('document.querySelector(".phone-prefix").click()');
  await wait('document.activeElement.role === "combobox"');
  await browser.send('Input.insertText', {text:'India'});
  await wait('document.querySelector(".phone-menu [role=option]")?.textContent.includes("+91")');
  await browser.send('Input.dispatchKeyEvent', {type:'keyDown', key:'Enter'});
  await wait('document.activeElement.name === "phone" && document.querySelector(".phone-prefix").textContent.includes("+91")');
  await fill({ firstName: ' Test ', lastName: ' Customer ', email: 'mail-unavailable@example.invalid', phone: '+14155552671', password: 'test-password12', confirmPassword: 'different' });
  const beforeInvalid = mutationCount; await submit();
  await wait('document.querySelector("[name=confirmPassword]").getAttribute("aria-invalid") === "true"');
  await check('document.querySelector("[name=confirmPassword]").getAttribute("aria-invalid") === "true"', 'confirmation mismatch stays local');
  assert.equal(mutationCount, beforeInvalid);
  await fill({ confirmPassword: 'test-password12' });
  await evaluate('document.querySelector(".auth-password button").click()');
  await check('document.querySelector("[name=password]").type === "text"', 'password visibility control works');
  const beforeRegistration = meCount();
  await submit(); await wait('location.pathname === "/login" && !!document.querySelector("[name=email]")');
  await check(text('account has been created') + ' && ' + text('could not send'), 'registration mail failure still confirms existing account');
  await check('document.querySelector("[name=email]").value === "mail-unavailable@example.invalid" && document.querySelector("[name=password]").value === "test-password12"', 'registration returns to login with the new account details filled in');
  assert.equal(signedIn, false);
  const registration = requests.findLast(request => request.action === 'register').body;
  assert.equal(registration.phone, '+14155552671');
  assert.equal(registration.password, 'test-password12');
  assert.ok(!('confirmPassword' in registration) && !('role' in registration));
  await settle();
  assert.equal(meCount(), beforeRegistration, 'successful registration creates no session and makes no me request');
  report.checks.push('registration success returns to login with filled details and makes no session requests');
  console.log('Registration: validation, password controls and mail failure passed');
  await navigate('/register'); await fill({ firstName: 'Test', email: 'existing@example.invalid', password: 'test-password12', confirmPassword: 'test-password12' }); await submit();
  await wait(text('already registered')); await check(`!document.querySelector('a[href="/forgot-password"]') && !!document.querySelector('.auth-form .auth-links a[href^="/login"]')`, '409 keeps sign in and omits password recovery');
  for (const [email, expected] of [['invalid@example.invalid', 'Invalid email'], ['blocked@example.invalid', 'Account unavailable'], ['offline@example.invalid', 'Unable to reach'], ['limited@example.invalid', 'Too many requests']]) {
    await navigate('/login'); await fill({ email, password: 'test-password12' }); await submit(); await wait(text(expected));
    if (email.startsWith('limited')) await check('document.querySelector(".auth-form button[type=submit]").disabled', '429 disables repeat attempts for cooldown');
  }
  await navigate('/login?returnTo=https://evil.invalid'); await fill({ email: user.email, password: 'test-password12' }); await submit();
  await wait('location.pathname === "/"');
  report.checks.push('successful sign-in rejects an external return path');
  await navigate('/account');
  await check(`!!document.querySelector('a[href="/account/profile"]')`, 'signed-in account offers edit profile');
  await check(`document.querySelector('.auth-account-email [name=email]')?.value === ${JSON.stringify(user.email)}`, 'unverified account email is editable');
  await navigate('/account/profile');
  await wait('!!document.querySelector(".auth-form")');
  await check(`document.querySelector('[name=firstName]').value === ${JSON.stringify(user.firstName)} && document.querySelector('[name=lastName]').value === ${JSON.stringify(user.lastName || '')} && document.querySelector('[name=phone]').value === ${JSON.stringify(user.phone.slice(2))} && document.querySelector('.phone-prefix').textContent.includes('+1')`, 'profile form prefills the signed-in customer');
  await check(`document.querySelector('[name=email]')?.value === ${JSON.stringify(user.email)}`, 'unverified profile email is editable');
  const profileBefore = requests.filter(request => request.action === 'profile').length;
  await submit(); await wait(text('No changes to save'));
  assert.equal(requests.filter(request => request.action === 'profile').length, profileBefore, 'unchanged profile does not PATCH');
  await fill({ firstName: 'Anu' }); await submit();
  await wait('location.pathname === "/account" && !!document.querySelector(".auth-account-details")');
  const saved = requests.filter(request => request.action === 'profile').at(-1);
  assert.deepEqual(saved.body, { firstName: 'Anu' });
  await check(`document.querySelector('#main-content').textContent.includes('Anu')`, 'profile save returns to My Account with the new name');
  await check(`document.body.textContent.includes('Hello, Anu')`, 'profile save refreshes the customer greeting');
  report.checks.push('unverified customers can edit profile details');
  await check(`!!document.querySelector('a[href="/account/addresses"]')`, 'signed-in account offers addresses');
  await navigate('/account/addresses');
  await wait(text('No delivery addresses yet'));
  report.checks.push('unverified customers can open an empty address list');
  await evaluate('document.querySelector(\'a[href="/account/addresses/new"]\').click()');
  await wait('!!document.querySelector(".auth-form")');
  await evaluate(`(() => { const e=document.querySelector('[name=addressType]'); e.value='home'; e.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await fill({ recipientName: 'Asha Rao', phone: '9000000001', addressLine1: 'Flat 101', addressLine2: 'Madhapur', landmark: 'Near Metro', city: 'Hyderabad', state: 'Telangana', postalCode: '500081' });
  await submit();
  await wait('location.pathname === "/account/addresses" && document.querySelector("#main-content").textContent.includes("Asha Rao")');
  const created = requests.filter(request => request.action === 'addresses' && request.method === 'POST').at(-1);
  assert.equal(created.body.country, 'IN');
  assert.equal(created.body.phone, '+919000000001');
  await check(text('Default'), 'the first saved address is the default');
  await evaluate('document.querySelector(\'a[href="/account/addresses/new"]\').click()');
  await wait('!!document.querySelector(".auth-form")');
  await evaluate(`(() => { const e=document.querySelector('[name=addressType]'); e.value='work'; e.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await fill({ recipientName: 'Asha Rao', phone: '+919000000002', addressLine1: 'Office 2', city: 'Hyderabad', state: 'Telangana', postalCode: '500081' });
  await submit();
  await wait('location.pathname === "/account/addresses" && document.querySelector("#main-content").textContent.includes("Office 2")');
  await evaluate('[...document.querySelectorAll("#main-content button")].find(button => button.textContent.includes("Set as default")).click()');
  await wait('[...document.querySelectorAll(".auth-address-card")].some(card => card.textContent.includes("Work") && card.textContent.includes("Default"))');
  report.checks.push('setting a work address as default moves the default badge');
  await evaluate('[...document.querySelectorAll("#main-content button")].find(button => button.textContent.includes("Delete")).click()');
  await wait('document.querySelector(".auth-address-dialog")?.open');
  await evaluate('[...document.querySelectorAll(".auth-address-dialog button")].find(button => button.textContent.includes("Cancel")).click()');
  await wait('!document.querySelector(".auth-address-dialog")?.open');
  await check(text('Office 2'), 'cancel keeps the address');
  await evaluate('[...document.querySelectorAll(".auth-address-card")].find(card => card.textContent.includes("Work")).querySelector("button:last-of-type").click()');
  await wait('document.querySelector(".auth-address-dialog")?.open');
  await evaluate('[...document.querySelectorAll(".auth-address-dialog button")].find(button => button.textContent.trim() === "Delete").click()');
  await wait('!document.querySelector("#main-content").textContent.includes("Office 2") && document.querySelector("#main-content").textContent.includes("Flat 101")');
  await check('[...document.querySelectorAll(".auth-address-card")].some(card => card.textContent.includes("Home") && card.textContent.includes("Default"))', 'deleting the default promotes the remaining address');
  for (const route of ['/account', '/account/change-password', '/account/profile', '/account/addresses', '/account/addresses/new']) {
    await navigate(route);
    await passwordControls();
    if (route.endsWith('change-password')) await check(`!!document.querySelector('[name=newPassword]').closest('.auth-field').querySelector('.auth-help')`, 'change password: password requirements remain visible');
    for (const width of [320, 390, 600, 768, 834, 1024, 1366, 1920]) {
      await browser.viewport(width, 850); await layout(`${route} ${width}`);
      if ([390, 834, 1366].includes(width)) await browser.screenshot(`coverage/auth/${route.slice(1).replaceAll('/', '-')}-${width}.png`);
    }
  }
  console.log('Sign-in and protected account layouts passed');
  const beforeReload = meCount();
  await navigate('/account'); await settle();
  await check(text('TEST001'), 'session restores on full reload with customer fields');
  assert.equal(meCount(), beforeReload + 1, 'an authenticated full reload restores the session exactly once');
  await evaluate('[...document.querySelectorAll("#main-content button")].find(e=>e.textContent.includes("Resend verification")).click()');
  await wait(text('Verification email sent')); await check(text('Resend in'), 'verification resend has 60-second cooldown');
  const verificationBefore = verifyCount;
  await navigate('/verify-email?token=' + 'a'.repeat(64));
  await wait('!location.search.includes("token") && !!document.querySelector(".auth-form")');
  await check(`!JSON.stringify(history.state).includes('${'a'.repeat(64)}')`, 'verification history state contains no token');
  assert.equal(verifyCount, verificationBefore);
  await check('document.referrer === "" && document.querySelector("meta[name=referrer]").content === "no-referrer"', 'verification link is scrubbed and referrer policy is disabled');
  await evaluate('document.querySelector(".auth-form").requestSubmit();document.querySelector(".auth-form").requestSubmit()');
  await wait(text('email has been verified')); assert.equal(verifyCount, verificationBefore + 1);
  await navigate('/account'); await check(text('Verified') + ' && !' + text('Resend verification email'), 'verification refreshes the signed-in customer');
  console.log('Verification: explicit submission, URL/history privacy and session update passed');
  meOffline = true;
  for (const status of [404, 503]) {
    meFailureStatus = status;
    const before = requests.filter(request => request.action === 'me').length;
    await evaluate('for (let i = 0; i < 20; i++) { window.dispatchEvent(new Event("blur")); window.dispatchEvent(new Event("focus")); }');
    await wait(text('Unable to reach')); await check(text('TEST001'), `${status} session failure preserves the signed-in customer`);
    // Let error state updates settle and observe whether they start a retry loop.
    await evaluate('new Promise(resolve => setTimeout(resolve, 1000))');
    assert.equal(requests.filter(request => request.action === 'me').length, before + 1, `${status}: concurrent focus checks share one request and failures do not retry`);
    report.checks.push(`${status}: no automatic me retries after failure or duplicate focus events`);
  }
  const beforeRetry = requests.filter(request => request.action === 'me').length;
  await evaluate('[...document.querySelectorAll("#main-content button")].find(e => e.textContent === "Retry").click()');
  await wait(text('Unable to reach'));
  await evaluate('new Promise(resolve => setTimeout(resolve, 1000))');
  assert.equal(requests.filter(request => request.action === 'me').length, beforeRetry + 1, 'an explicit session retry makes exactly one request');
  report.checks.push('an explicit session retry makes exactly one request');
  meOffline = false; await regainFocus(); await wait('!document.querySelector("#main-content").textContent.includes("Unable to reach")');
  // Simulate another tab invalidating the session while this tab has a stale read.
  let oldRead;
  delayedMe = event => { oldRead = event; };
  await regainFocus();
  for (let i = 0; i < 50 && !oldRead; i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(oldRead);
  signedIn = false; delayedMe = null;
  const beforeInvalidation = meCount();
  await evaluate('window.fixtureChannel = new BroadcastChannel("label-anaya:customer-session"); for (let i = 0; i < 10; i++) window.fixtureChannel.postMessage("session-changed")');
  // BroadcastChannel messages are separate tasks; keep the old read pending
  // until the burst has been delivered rather than testing same-stack calls.
  await settle();
  await respond(oldRead, { user });
  await wait('location.pathname === "/login"');
  await settle();
  assert.equal(meCount(), beforeInvalidation + 1, 'a burst of cross-tab invalidations shares one fresh read after a stale pending read');
  report.checks.push('cross-tab logout invalidates an in-flight old session read');
  signedIn = true;
  const beforeCrossTabLogin = meCount();
  await evaluate('window.fixtureChannel.postMessage("session-changed")');
  await wait('!!document.querySelector(".account-menu")'); await settle();
  assert.equal(meCount(), beforeCrossTabLogin + 1, 'cross-tab login is restored through one validation');
  report.checks.push('cross-tab login restores the customer without a local login');
  signedIn = false;
  await regainFocus(); await wait('!document.querySelector(".account-menu")');
  report.checks.push('a 401 on window return expires the restored session');
  await login(); failLogout = true;
  await navigate('/account');
  await evaluate('[...document.querySelectorAll("#main-content button")].find(e=>e.textContent==="Sign Out").click()');
  await wait('!!document.querySelector(".auth-logout-dialog[open]")');
  await evaluate('document.querySelector(".auth-logout-dialog .auth-button").click()');
  await wait('document.querySelector(".auth-logout-dialog [role=alert]")?.textContent.includes("could not confirm")'); await check(text('TEST001'), 'failed logout retains account and reports uncertain revocation');
  failLogout = false;
  await evaluate('document.querySelector(".auth-logout-dialog .auth-button").click()'); await wait('location.pathname === "/"');
  report.checks.push('logout 204 returns to storefront');
  console.log('Session failures, cross-tab invalidation and logout passed');
  for (const email of ['unknown@example.invalid', user.email]) {
    await navigate('/forgot-password'); await fill({ email }); await submit(); await wait(text('If an eligible account exists'));
  }
  report.checks.push('password recovery confirmation does not disclose account existence');
  await fill({ otp: '012345' }); await submit(); await wait(text('Create New Password'));
  await fill({ newPassword: 'new-password123', confirmPassword: 'new-password123' }); await submit(); await wait(text('Password Reset Successful'));
  await check('!location.search', 'recovery leaves URL clean');
  await login(); await navigate('/account/change-password');
  await fill({ currentPassword: 'wrong-password12', newPassword: 'new-password123', confirmPassword: 'new-password123' }); await submit();
  await wait('document.querySelector("[name=currentPassword]").getAttribute("aria-invalid") === "true"');
  await fill({ currentPassword: 'test-password12' }); await submit(); await wait('location.pathname === "/login"');
  await check(text('password has been updated'), 'password change signs out and asks for sign-in');
  await navigate('/verify-email?token=' + 'b'.repeat(64)); await wait('!!document.querySelector(".auth-form")'); await submit(); await wait(text('Invalid or expired'));
  await check(`!!document.querySelector('a[href="/account"]')`, 'invalid verification offers sign-in and resend');
  assert.ok(!signedIn); await navigate('/verify-email?token=' + 'a'.repeat(64)); await wait('!!document.querySelector(".auth-form")'); await submit(); await wait(text('email has been verified'));
  report.checks.push('verification works while signed out');
  // Preserve local shopping state through real sign-in UI and existing Buy Now preview.
  await navigate('/products/responsive-kurtis'); await browser.viewport(390, 844);
  await evaluate('document.querySelector("input[value=S]").click()');
  await evaluate('document.querySelector("button[value=buy-now]").click()'); await wait('location.pathname === "/login"');
  const selection = await evaluate('sessionStorage.getItem("label-anaya:buy-now:demo")');
  const bag = await evaluate('localStorage.getItem("label-anaya:cart:v1")');
  const wishlist = await evaluate('localStorage.getItem("label-anaya:wishlist:v1")');
  await fill({ email: user.email, password: 'test-password12' }); await submit(); await wait('location.pathname === "/products/responsive-kurtis" && document.querySelector("input[value=S]:checked") && !document.querySelector("dialog[open]")');
  await evaluate('document.querySelector("button[value=buy-now]").click()');
  await wait('location.pathname === "/checkout"');
  await wait(text('Responsive Kurtis'));
  assert.equal(await evaluate('sessionStorage.getItem("label-anaya:buy-now:demo")'), selection);
  await evaluate('[...document.querySelectorAll("#main-content button")].find(e=>e.textContent.includes("Complete demo")).click()'); await wait(text('Demo complete'));
  assert.equal(await evaluate('localStorage.getItem("label-anaya:cart:v1")'), bag);
  assert.equal(await evaluate('localStorage.getItem("label-anaya:wishlist:v1")'), wishlist);
  await check('sessionStorage.getItem("label-anaya:session:demo") === null', 'demo authentication is removed');
  await check('![...Object.keys(localStorage),...Object.keys(sessionStorage)].some(k=>/token|password|customer-session/.test(k))', 'credentials and tokens are absent from browser storage');
  report.checks.push('Buy Now survives sign-in; preview completion leaves bag and wishlist unchanged');
  await navigate('/account'); await browser.viewport(390, 844); await browser.screenshot('coverage/auth/account-mobile.png');
  await browser.viewport(1366, 900); await browser.screenshot('coverage/auth/account-desktop.png');
  await evaluate('document.querySelector(".account-menu summary").focus()');
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r' });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await wait('document.querySelector(".account-menu").open');
  await check('document.querySelector(".account-menu").open', 'desktop account menu opens from the keyboard');
  await browser.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await check('!document.querySelector(".account-menu").open', 'Escape closes the account menu');
  await browser.viewport(390, 844);
  await evaluate(`document.querySelector('[aria-label="Open navigation"]').click()`);
  await check('document.querySelector("#mobile-navigation[open]").textContent.includes("My Account")', 'mobile navigation exposes the customer account');
  await evaluate('[...document.querySelectorAll("#mobile-navigation button")].find(e=>e.textContent==="Logout").click()');
  await wait('!!document.querySelector(".auth-logout-dialog[open]")');
  await evaluate('document.querySelector(".auth-logout-dialog .auth-button").click()');
  await wait('location.pathname === "/"');
  await check('!document.querySelector("#mobile-navigation").open', 'mobile logout closes navigation and returns to storefront');
  await navigate('/account'); await wait('location.pathname === "/login"');
  report.checks.push('protected navigation still redirects after explicit logout navigation completes');
  assert.deepEqual(report.errors, []);
  console.log(JSON.stringify({ checks: report.checks.length, layouts: report.layouts.length, errors: report.errors }, null, 2));
} finally {
  await writeFile('coverage/auth/report.json', JSON.stringify(report, null, 2));
  await browser.close();
}
