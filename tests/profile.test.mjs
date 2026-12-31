import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { validateProfilePatch, changedProfile, syncProfileFormValues } = require('../lib/auth/profile.ts');

test('profile patch trims names and keeps a valid phone', () => {
  const result = validateProfilePatch({ firstName: '  Anu  ', lastName: ' Demo ', phone: ' +919000000001 ' });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, { firstName: 'Anu', lastName: 'Demo', phone: '+919000000001' });
});

test('profile patch rejects unknown keys instead of dropping them', () => {
  const result = validateProfilePatch({ firstName: 'Anu', userId: 'other' });
  assert.equal(result.errors.form, 'Provide only first name, last name, phone, or email.');
  assert.equal('userId' in result.data, false);
});

test('profile patch accepts a valid email and rejects an invalid one', () => {
  assert.deepEqual(validateProfilePatch({ email: '  Asha@Example.com  ' }).data, { email: 'asha@example.com' });
  assert.equal(validateProfilePatch({ email: 'not-an-email' }).errors.email, 'Enter a valid email address.');
});

test('whitespace-only first name is rejected', () => {
  const result = validateProfilePatch({ firstName: '   ' });
  assert.equal(result.errors.firstName, 'Enter a first name of up to 80 characters.');
});

test('clearing last name or phone stores null', () => {
  assert.deepEqual(validateProfilePatch({ lastName: '  ' }).data, { lastName: null });
  assert.deepEqual(validateProfilePatch({ phone: '' }).data, { phone: null });
  assert.deepEqual(validateProfilePatch({ lastName: null }).data, { lastName: null });
  assert.deepEqual(validateProfilePatch({ phone: null }).data, { phone: null });
});

test('changedProfile sends only fields that differ from the current customer', () => {
  const current = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'asha@example.com', emailVerified: false };
  const result = changedProfile(current, { firstName: 'Asha', lastName: '', phone: '+919000000001', email: 'asha@example.com' });
  assert.equal(result.unchanged, false);
  assert.deepEqual(result.data, { lastName: null });
});

test('changedProfile includes a new email only while the current email is unverified', () => {
  const unverified = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'asha@example.com', emailVerified: false };
  assert.deepEqual(changedProfile(unverified, { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'anu@example.com' }).data, { email: 'anu@example.com' });
  const verified = { ...unverified, emailVerified: true };
  assert.deepEqual(changedProfile(verified, { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'anu@example.com' }).data, {});
});

test('syncProfileFormValues replaces pristine fields after another tab updates the customer', () => {
  const previous = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001' };
  const next = { firstName: 'Anu', lastName: 'Rao', phone: '+919000000001' };
  assert.deepEqual(syncProfileFormValues({ firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: '' }, previous, next), { firstName: 'Anu', lastName: 'Rao', phone: '+919000000001', email: '' });
});

test('syncProfileFormValues keeps in-progress edits when the session user refreshes', () => {
  const previous = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001' };
  const next = { firstName: 'Anu', lastName: 'Rao', phone: '+919000000001' };
  assert.deepEqual(syncProfileFormValues({ firstName: 'Meera', lastName: 'Rao', phone: '+919000000001', email: '' }, previous, next), { firstName: 'Meera', lastName: 'Rao', phone: '+919000000001', email: '' });
});

test('syncProfileFormValues replaces a pristine email after the customer email changes', () => {
  const previous = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'asha@example.com' };
  const next = { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'anu@example.com' };
  assert.deepEqual(syncProfileFormValues({ firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'asha@example.com' }, previous, next), { firstName: 'Asha', lastName: 'Rao', phone: '+919000000001', email: 'anu@example.com' });
});

test('changedProfile reports unchanged when every field matches', () => {
  const current = { firstName: 'Asha', lastName: null, phone: null };
  const result = changedProfile(current, { firstName: ' Asha ', lastName: '', phone: '' });
  assert.equal(result.unchanged, true);
  assert.deepEqual(result.data, {});
});

test('profile validation rejects long names, invalid phones and empty patches', () => {
  assert.ok(validateProfilePatch({ firstName: 'a'.repeat(81) }).errors.firstName);
  assert.ok(validateProfilePatch({ lastName: 'a'.repeat(81) }).errors.lastName);
  assert.equal(validateProfilePatch({ phone: '555' }).errors.phone, 'Use an international number, for example +14155552671.');
  assert.equal(validateProfilePatch({}).errors.form, 'Provide a first name, last name, phone number, or email.');
});

const { handleProfile } = require('../lib/auth/profile-proxy.ts');
const { getUsersApiBaseUrl, API } = require('../backend-api/endpoints.ts');
const token = 'a'.repeat(64);
const user = { id: 'fixture-id', userCode: 'TEST001', firstName: 'Test', lastName: null, email: 'test@example.invalid', phone: null, role: 'customer', status: 'active', emailVerified: false };
const origin = 'https://store.example.invalid';
const profileHttp = (body, headers = {}, method = 'PATCH') => new Request(`${origin}/api/users/profile`, {
  method, headers: { origin, 'content-type': 'application/json', cookie: `__Host-label-anaya-session=${token}`, ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

test('profile proxy forwards only allowed fields with the cookie bearer token', async () => {
  let outgoing;
  const response = await handleProfile(profileHttp({ firstName: 'Anu', lastName: null, phone: '+919000000002', email: 'anu@example.com' }), {
    production: true,
    fetch: async (url, options) => {
      outgoing = { url, method: options.method, headers: new Headers(options.headers), body: JSON.parse(options.body) };
      return Response.json({ user: { ...user, firstName: 'Anu', lastName: null, phone: '+919000000002', email: 'anu@example.com', token: 'must never return' } });
    },
  });
  assert.equal(outgoing.url.endsWith('/api/users/profile'), true);
  assert.equal(outgoing.method, 'PATCH');
  assert.equal(outgoing.headers.get('authorization'), `Bearer ${token}`);
  assert.deepEqual(outgoing.body, { firstName: 'Anu', lastName: null, phone: '+919000000002', email: 'anu@example.com' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.has('set-cookie'), false);
  assert.deepEqual(await response.json(), { user: { ...user, firstName: 'Anu', lastName: null, phone: '+919000000002', email: 'anu@example.com' } });
});

test('profile proxy maps a verified-email rejection and a duplicate email', async () => {
  const verified = await handleProfile(profileHttp({ email: 'anu@example.com' }), {
    production: true,
    fetch: async () => Response.json({ code: 'EMAIL_VERIFIED', error: 'Verified email cannot be changed.' }, { status: 403 }),
  });
  assert.equal(verified.status, 403);
  assert.deepEqual(await verified.json(), { error: 'Verified email cannot be changed.' });
  const duplicate = await handleProfile(profileHttp({ email: 'taken@example.com' }), {
    production: true,
    fetch: async () => Response.json({ error: 'Email already registered.' }, { status: 409 }),
  });
  assert.equal(duplicate.status, 409);
  assert.deepEqual(await duplicate.json(), { error: 'This email is already registered.' });
});

test('profile proxy rejects cross-origin, missing session, empty body and extra keys before fetch', async () => {
  const fetch = () => { throw new Error('must not call upstream'); };
  assert.equal((await handleProfile(profileHttp({ firstName: 'Anu' }, { origin: 'https://evil.invalid' }), { fetch, production: true })).status, 403);
  assert.equal((await handleProfile(profileHttp({ firstName: 'Anu' }, { cookie: '' }), { fetch, production: true })).status, 401);
  assert.equal((await handleProfile(profileHttp({}), { fetch, production: true })).status, 400);
  assert.equal((await handleProfile(profileHttp({ firstName: 'Anu', email: 'not-an-email' }), { fetch, production: true })).status, 400);
  assert.equal((await handleProfile(profileHttp({ userId: 'other' }), { fetch, production: true })).status, 400);
  assert.equal((await handleProfile(profileHttp({ role: 'admin' }), { fetch, production: true })).status, 400);
});

test('profile proxy rejects GET, clears cookie on 401, and rejects a malformed user', async () => {
  const method = await handleProfile(profileHttp(undefined, {}, 'GET'), { production: true, fetch: () => { throw new Error('must not call upstream'); } });
  assert.equal(method.status, 405);
  assert.equal(method.headers.get('allow'), 'PATCH');
  const expired = await handleProfile(profileHttp({ firstName: 'Anu' }), { production: true, fetch: async () => Response.json({ error: 'Valid session required.' }, { status: 401 }) });
  assert.equal(expired.status, 401);
  assert.match(expired.headers.get('set-cookie'), /Max-Age=0/);
  const malformed = await handleProfile(profileHttp({ firstName: 'Anu' }), { production: true, fetch: async () => Response.json({ user: { firstName: 'Anu' } }) });
  assert.equal(malformed.status, 502);
});

test('users API base uses the runtime auth backend override', () => {
  const previous = process.env.AUTH_API_BASE_URL;
  try {
    process.env.AUTH_API_BASE_URL = 'http://localhost:5000';
    assert.equal(getUsersApiBaseUrl(), 'http://localhost:5000/api/users');
    assert.equal(API.products.endsWith('/api/products'), true);
  } finally {
    if (previous === undefined) delete process.env.AUTH_API_BASE_URL;
    else process.env.AUTH_API_BASE_URL = previous;
  }
});

test('profileRequest PATCHes /api/users/profile and returns the user', async t => {
  const { profileRequest } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/users/profile');
    assert.equal(options.method, 'PATCH');
    assert.equal(options.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(options.body), { firstName: 'Anu' });
    return Response.json({ user: { ...user, firstName: 'Anu' } });
  });
  assert.deepEqual(await profileRequest({ firstName: 'Anu' }), { user: { ...user, firstName: 'Anu' } });
});

test('a 401 profile save dispatches session-expired', async t => {
  const { profileRequest } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 }));
  const prior = globalThis.window;
  let dispatched = false;
  globalThis.window = { dispatchEvent: event => { dispatched = event.type === 'label-anaya:session-expired'; } };
  try { await assert.rejects(profileRequest({ firstName: 'Anu' })); assert.equal(dispatched, true); }
  finally { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; }
});

test('a profile save waits for an in-flight session read', async t => {
  const { authRequest, profileRequest } = require('../lib/auth/client.ts');
  const calls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (String(url).endsWith('/me')) await gate;
    return Response.json({ user });
  });
  const read = authRequest('me');
  const save = profileRequest({ firstName: 'Anu' });
  await new Promise(resolve => setTimeout(resolve, 10));
  const beforeRelease = [...calls];
  release();
  await Promise.all([read, save]);
  assert.deepEqual(beforeRelease, ['/api/auth/me']);
  assert.deepEqual(calls, ['/api/auth/me', '/api/users/profile']);
});
