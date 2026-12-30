import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { validateAuth, safeReturnTo } = require('../lib/auth/validation.ts');
const { handleAuth } = require('../lib/auth/proxy.ts');
const token = 'a'.repeat(64);
const user = { id: 'fixture-id', userCode: 'TEST001', firstName: 'Test', lastName: null, email: 'test@example.invalid', phone: null, role: 'customer', status: 'active', emailVerified: false };
const origin = 'https://store.example.invalid';
const request = (action, body, headers = {}, method = action === 'me' ? 'GET' : action === 'change-password' ? 'PATCH' : 'POST') => new Request(`${origin}/api/auth/${action}`, {
  method, headers: { origin, 'content-type': 'application/json', cookie: `__Host-label-anaya-session=${token}`, ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const call = (req, action, fetch) => handleAuth(req, action, { fetch, production: true });

test('registration flags incomplete numbers and empty confirmation inline', () => {
  const { errors } = validateAuth('register', { phone: '+9190523576', confirmPassword: '' });
  assert.match(errors.phone, /selected country/);
  assert.equal(errors.confirmPassword, 'Confirm your password.');
  for (const phone of ['', '+919876543210', '+6581234567']) {
    assert.equal(validateAuth('register', { phone }).errors.phone, undefined);
  }
});

test('registration returns safe messages for each rejected field', async () => {
  const body = { firstName: 'Test', email: user.email, password: 'Test@123' };
  const response = await call(request('register', body), 'register', async () =>
    Response.json({ fields: { firstName: 'internal', email: 'internal', role: 'internal' } }, { status: 400 }));
  assert.deepEqual((await response.json()).fields, {
    firstName: 'Enter a valid first name.', email: 'Enter a valid email address.',
  });
});

test('registration trims public fields, preserves passwords and excludes privileged/confirmation fields', () => {
  const result = validateAuth('register', { firstName: '  Test  ', lastName: ' ', phone: ' +14155552671 ', email: ' TEST@example.invalid ', password: 'Test@123', confirmPassword: 'Test@123', role: 'admin', status: 'active', userId: 'other', emailVerified: true });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, { firstName: 'Test', email: 'test@example.invalid', phone: '+14155552671', password: 'Test@123' });
});
test('password length boundaries apply across account flows', () => {
  for (const action of ['login', 'register', 'change-password', 'reset-password']) {
    const key = action.endsWith('-password') ? 'newPassword' : 'password';
    for (const password of [' password', 'password ', 'pass word', 'pass\tword', 'pass\nword', 'pass\u00a0word']) {
      assert.match(validateAuth(action, { [key]: password }).errors[key], /without spaces/);
    }
    assert.equal(validateAuth(action, { [key]: 'Anaya@12' }).errors[key], undefined);
    for (const length of [9, 50]) {
      assert.equal(validateAuth(action, { [key]: 'A@1' + 'b'.repeat(length - 3) }).errors[key], undefined);
    }
    for (const value of ['Abcd@12', 'A@1' + 'b'.repeat(48), '1234567!', 'Abcdefg!', 'Abcdef12', 'Abc 12!d']) {
      const error = validateAuth(action, { [key]: value }).errors[key];
      if (action === 'login' && value.length >= 8 && !value.includes(' ')) assert.equal(error, undefined);
      else assert.ok(error, value);
    }
  }
});
test('validation rejects invalid names, email, phone, passwords and confirmations', () => {
  for (const password of ['short', ' '.repeat(12), 'a'.repeat(129)]) assert.ok(validateAuth('login', { email: 't@example.invalid', password }).errors.password);
  const invalid = validateAuth('register', { firstName: ' ', lastName: 'a'.repeat(81), email: 'invalid', phone: '555', password: 'Test@123', confirmPassword: 'different' });
  for (const key of ['firstName', 'lastName', 'email', 'phone', 'confirmPassword']) assert.ok(invalid.errors[key], key);
  assert.ok(validateAuth('change-password', { currentPassword: 'Test@123', newPassword: 'Test@123', confirmPassword: 'Test@123' }).errors.newPassword);
});
test('return paths reject external URLs, encoded controls, backslashes and auth loops', () => {
  for (const path of ['//evil.invalid', 'https://evil.invalid', '/\\evil.invalid', '/%5cevil', '/%0aevil', '/login', '/api/auth/logout', 'checkout', '/foo/..//evil.invalid']) assert.equal(safeReturnTo(path), '/', path);
  assert.equal(safeReturnTo(null), '/');
  assert.equal(safeReturnTo('/checkout?from=buy-now'), '/checkout?from=buy-now');
  assert.equal(safeReturnTo('/account/profile'), '/account/profile');
  assert.equal(safeReturnTo('/account/addresses'), '/account/addresses');
  assert.equal(safeReturnTo('/account/addresses/new'), '/account/addresses/new');
});
test('an old me response cannot dispatch a global sign-out after a new sign-in', async t => {
  const { authRequest } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'expired' }, { status: 401 }));
  const prior = globalThis.window;
  let dispatched = false;
  globalThis.window = { dispatchEvent: () => { dispatched = true; } };
  try { await assert.rejects(authRequest('me')); assert.equal(dispatched, false); }
  finally { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; }
});
test('session reads finish before a newer login can mutate the shared cookie', async t => {
  const { authRequest } = require('../lib/auth/client.ts');
  const calls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.endsWith('/me')) await gate;
    return Response.json({ user });
  });
  const read = authRequest('me');
  const login = authRequest('login', { email: user.email, password: 'Test@123' });
  await new Promise(resolve => setTimeout(resolve, 10));
  const beforeRelease = [...calls];
  release();
  await Promise.all([read, login]);
  assert.deepEqual(beforeRelease, ['/api/auth/me']);
  assert.deepEqual(calls, ['/api/auth/me', '/api/auth/login']);
});
test('proxy rejects unknown routes, wrong methods and cross-origin mutations before fetch', async () => {
  const fetch = () => { throw new Error('must not call upstream'); };
  assert.equal((await call(request('unknown'), 'unknown', fetch)).status, 404);
  assert.equal((await call(request('login', undefined, {}, 'GET'), 'login', fetch)).status, 405);
  for (const headers of [{ origin: 'https://evil.invalid' }, { origin: 'null' }, { origin: '', 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await call(request('logout', undefined, headers), 'logout', fetch)).status, 403);
  }
});
test('origin validation uses the actual Host when Next normalizes a loopback request URL', async () => {
  const req = new Request('http://localhost:3000/api/auth/forgot-password', { method: 'POST', headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'content-type': 'application/json', 'x-forwarded-host': 'untrusted.invalid' }, body: JSON.stringify({ email: user.email }) });
  const response = await call(req, 'forgot-password', async () => Response.json({ message: 'generic', expiresIn: 300, resendAfter: 60 }));
  assert.equal(response.status, 200);
});
test('login only returns safe user fields and sets a secure host-only HttpOnly cookie at upstream expiry', async () => {
  const expiresAt = new Date(Date.now() + 86400000).toISOString();
  const response = await call(request('login', { email: user.email, password: 'Test@123' }, { 'x-forwarded-for': 'untrusted' }), 'login', async (url, options) => {
    assert.match(url, /\/api\/auth\/login$/);
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(new Headers(options.headers).has('x-forwarded-for'), false);
    assert.equal(new Headers(options.headers).has('cookie'), false);
    assert.equal(new Headers(options.headers).has('authorization'), false);
    return Response.json({ user: { ...user, passwordHash: 'never expose', token }, token, expiresAt });
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user });
  const cookie = response.headers.get('set-cookie');
  for (const part of ['HttpOnly', 'SameSite=Lax', 'Secure', 'Path=/', `Expires=${new Date(expiresAt).toUTCString()}`]) assert.ok(cookie.includes(part), part);
  assert.ok(!cookie.includes('Domain='));
  assert.match(response.headers.get('cache-control'), /no-store/);
});
test('protected calls only forward the cookie bearer token and preserve empty logout 204', async () => {
  const response = await call(request('logout'), 'logout', async (_url, options) => {
    assert.equal(new Headers(options.headers).get('authorization'), `Bearer ${token}`);
    assert.equal(options.body, undefined);
    return new Response(null, { status: 204 });
  });
  assert.equal(response.status, 204);
  assert.equal(await response.text(), '');
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
});
test('401 clears stale protected sessions; transient and failed-revocation errors do not', async () => {
  for (const status of [401, 403, 429, 503]) {
    const response = await call(request('logout'), 'logout', async () => Response.json({ error: 'unavailable' }, { status, headers: { 'retry-after': '60' } }));
    assert.equal(response.status, status);
    assert.equal(response.headers.has('set-cookie'), status === 401);
    if (status === 429) assert.equal(response.headers.get('retry-after'), '60');
  }
  const response = await call(request('me'), 'me', async () => { throw new TypeError('network failed'); });
  assert.equal(response.status, 503);
  assert.equal(response.headers.has('set-cookie'), false);
});
test('all ten endpoints filter outgoing fields and success responses; reset/change clear sessions', async () => {
  const cases = [
    ['register', { firstName: 'Test', email: user.email, password: 'Test@123', confirmPassword: 'Test@123', role: 'admin' }, 201, { user, verification: 'unavailable' }],
    ['me', undefined, 200, { user }],
    ['send-verification-email', undefined, 200, { verification: 'already_verified' }],
    ['verify-email', { token }, 200, { emailVerified: true }],
    ['forgot-password', { email: user.email }, 200, { message: 'generic', expiresIn: 300, resendAfter: 60 }],
    ['verify-reset-otp', { email: user.email, otp: '012345' }, 200, { verified: true, resetToken: 'r'.repeat(43), expiresIn: 600 }],
    ['reset-password', { token: 'r'.repeat(43), newPassword: 'Test@123', confirmPassword: 'Test@123' }, 200, { message: 'reset' }],
    ['change-password', { currentPassword: 'old-password12', newPassword: 'Test@123', confirmPassword: 'Test@123' }, 200, { message: 'changed' }],
  ];
  for (const [action, body, status, payload] of cases) {
    const response = await call(request(action, body), action, async (_url, options) => {
      if (options.body) { const outgoing = JSON.parse(options.body); assert.ok(!('role' in outgoing)); assert.ok(!('confirmPassword' in outgoing)); }
      else assert.ok(['me', 'send-verification-email'].includes(action));
      return Response.json({ ...payload, token: 'must never return' }, { status });
    });
    assert.equal(response.status, status, action);
    assert.ok(!JSON.stringify(await response.json()).includes('must never return'));
    assert.equal(response.headers.has('set-cookie'), ['reset-password', 'change-password'].includes(action));
  }
});
test('missing sessions, invalid payloads and malformed upstream successes fail safely', async () => {
  const noFetch = () => { throw new Error('must not fetch'); };
  assert.equal((await call(request('me', undefined, { cookie: '' }), 'me', noFetch)).status, 401);
  assert.equal((await call(request('register', { email: 'bad' }), 'register', noFetch)).status, 400);
  assert.equal((await call(request('verify-email', { token: 'bad' }), 'verify-email', noFetch)).status, 400);
  const response = await call(request('login', { email: user.email, password: 'Test@123' }), 'login', async () => Response.json({ user, token: 'bad', expiresAt: 'bad' }));
  assert.equal(response.status, 502);
  assert.equal(response.headers.has('set-cookie'), false);
});

test('recovery validates six-digit strings, trims only email and filters request bodies', () => {
  const email = ' TEST@example.invalid ';
  for (const otp of ['12345', '1234567', '12x345', ' 12345', 123456, null]) {
    assert.ok(validateAuth('verify-reset-otp', { email, otp }).errors.otp);
  }
  const code = validateAuth('verify-reset-otp', { email, otp: '001234', token });
  assert.deepEqual(code.data, { email: 'test@example.invalid', otp: '001234' });
  for (const newPassword of ['', 'x'.repeat(7), 'x'.repeat(129), ' '.repeat(12)]) {
    assert.ok(validateAuth('reset-password', { newPassword }).errors.newPassword);
  }
  for (const newPassword of ['Demo@123', 'abc#1234']) {
    const valid = { token: 'Z'.repeat(43), newPassword };
    assert.deepEqual(validateAuth('reset-password', { ...valid, confirmPassword: newPassword }), { data: valid, errors: {} });
    assert.ok(validateAuth('reset-password', { ...valid, confirmPassword: 'other' }).errors.confirmPassword);
  }
});

test('recovery never forwards login credentials or trusts malformed OTP success', async () => {
  const action = 'verify-reset-otp';
  for (const result of [{}, { verified: false }, { verified: true, expiresIn: 600 }, { verified: true, resetToken: token, expiresIn: 600 }]) {
    const response = await call(request(action, { email: user.email, otp: '012345' }), action, async (_, options) => {
      assert.equal(options.headers.Authorization, undefined);
      return Response.json(result);
    });
    assert.equal(response.status, 502);
    assert.equal(response.headers.has('set-cookie'), false);
  }
});

test('rate limits and reset errors do not reveal upstream details or clear a session', async () => {
  const action = 'reset-password';
  for (const code of ['INVALID_PASSWORD', 'PASSWORD_REUSE_NOT_ALLOWED', 'INVALID_RESET_TOKEN', 'RATE_LIMIT_EXCEEDED']) {
    const status = code === 'RATE_LIMIT_EXCEEDED' ? 429 : 400;
    const response = await call(request(action, { token: 'a'.repeat(43), newPassword: 'Test@123' }), action,
      async () => Response.json({ code, error: 'internal error' }, { status, headers: { 'Retry-After': '123' } }));
    const body = await response.json();
    assert.equal(response.status, status);
    assert.equal(response.headers.has('set-cookie'), false);
    assert.ok(!body.error.includes('internal error'));
    if (status === 429) assert.equal(response.headers.get('retry-after'), '123');
    else assert.equal(body.code, code);
  }
});

test('email OTP routes require a session, strip extra fields and preserve leading zeros', async () => {
  for (const [action, body, payload] of [
    ['send-verification-otp', {}, { verification: 'otp_sent', expiresIn: 300, resendAfter: 60 }],
    ['send-verification-otp', {}, { verification: 'already_verified', emailVerified: true }],
    ['verify-email-otp', { otp: '001234' }, { emailVerified: true }],
  ]) {
    assert.equal((await call(request(action, body, { cookie: '' }), action, () => assert.fail())).status, 401);
    const response = await call(request(action, { ...body, email: user.email }), action, async (url, init) => {
      assert.ok(url.endsWith('/' + action));
      assert.equal(init.headers.Authorization, 'Bearer ' + token);
      assert.deepEqual(JSON.parse(init.body), body);
      return Response.json({ ...payload, token });
    });
    assert.deepEqual(await response.json(), payload);
  }
  for (const otp of [123456, '00001', '12345a']) {
    assert.equal((await call(request('verify-email-otp', { otp }), 'verify-email-otp', () => assert.fail())).status, 400);
  }
});

test('email OTP errors preserve cooldown and clear expired sessions', async () => {
  for (const [status, code] of [[400, 'INVALID_OTP'], [429, 'OTP_RESEND_COOLDOWN'], [429, 'RATE_LIMIT_EXCEEDED'], [503, 'EMAIL_SERVICE_UNAVAILABLE'], [401, 'UNAUTHORIZED']]) {
    const action = status === 400 ? 'verify-email-otp' : 'send-verification-otp';
    const response = await call(request(action, { otp: '123456' }), action, async () =>
      Response.json({ code }, { status, headers: { 'Retry-After': '23' } }));
    assert.equal(response.status, status);
    if (status === 401) assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
    else assert.equal((await response.json()).code, code);
    if (status === 429) assert.equal(response.headers.get('retry-after'), '23');
  }
});
