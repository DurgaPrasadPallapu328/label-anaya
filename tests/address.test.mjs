import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { validateAddressCreate, validateAddressPatch, changedAddress, safeAddress } = require('../lib/auth/address.ts');

test('address create trims fields and defaults type and country', () => {
  const result = validateAddressCreate({
    recipientName: '  Asha Rao  ', phone: ' +919000000001 ', addressLine1: ' Flat 101 ',
    addressLine2: ' Madhapur ', landmark: ' Near Metro ', city: ' Hyderabad ', state: ' Telangana ', postalCode: ' 500081 ',
  });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, {
    addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101',
    addressLine2: 'Madhapur', landmark: 'Near Metro', city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN',
  });
});

test('whitespace-only recipient name is rejected', () => {
  const result = validateAddressCreate({
    recipientName: '   ', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode: '500081',
  });
  assert.equal(result.errors.recipientName, 'Enter a recipient name of up to 120 characters.');
  assert.equal(result.data, null);
});

test('India PIN rejects 000000 and short values', () => {
  const base = { recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana' };
  assert.equal(validateAddressCreate({ ...base, postalCode: '000000' }).errors.postalCode, 'Enter a six-digit PIN code.');
  assert.equal(validateAddressCreate({ ...base, postalCode: '50008' }).errors.postalCode, 'Enter a six-digit PIN code.');
});

test('address create rejects unknown keys instead of dropping them', () => {
  const result = validateAddressCreate({
    recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode: '500081', userId: 'other',
  });
  assert.equal(result.errors.form, 'Provide only the address fields.');
  assert.equal(result.data, null);
});

test('changedAddress sends only fields that differ and clears optional details with null', () => {
  const current = {
    id: '22222222-2222-4222-8222-222222222222', addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001',
    addressLine1: 'Flat 101', addressLine2: 'Madhapur', landmark: 'Near Metro', city: 'Hyderabad', state: 'Telangana',
    postalCode: '500081', country: 'IN', isDefault: true, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
  };
  const result = changedAddress(current, { ...current, landmark: '', phone: '+919000000003' });
  assert.equal(result.unchanged, false);
  assert.deepEqual(result.data, { landmark: null, phone: '+919000000003' });
});

test('changedAddress reports unchanged when every field matches', () => {
  const current = {
    id: '22222222-2222-4222-8222-222222222222', addressType: 'work', recipientName: 'Asha Rao', phone: '+919000000001',
    addressLine1: 'Flat 101', addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana',
    postalCode: '500081', country: 'IN', isDefault: false, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
  };
  const result = changedAddress(current, { ...current, addressLine2: '', landmark: '' });
  assert.equal(result.unchanged, true);
  assert.deepEqual(result.data, {});
});

test('manual city and state cannot bypass delivery PIN validation', () => {
  for (const postalCode of ['999999', '473106']) {
    const input = { recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode };
    assert.equal(validateAddressCreate(input).data, null);
    assert.ok(validateAddressPatch(input).errors.postalCode);
  }
});

test('validateAddressPatch rejects isDefault and empty patches', () => {
  assert.equal(validateAddressPatch({ isDefault: true }).errors.form, 'Provide only the address fields.');
  assert.equal(validateAddressPatch({}).errors.form, 'Provide at least one address field.');
});

test('safeAddress keeps only the public address fields', () => {
  const address = safeAddress({
    id: '22222222-2222-4222-8222-222222222222', addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001',
    addressLine1: 'Flat 101', addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana',
    postalCode: '500081', country: 'IN', isDefault: true, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
    userId: 'must-not-return',
  });
  assert.equal(address.userId, undefined);
  assert.equal(address.recipientName, 'Asha Rao');
});

const { handleAddressCollection, handleAddressItem, handleAddressDefault } = require('../lib/auth/address-proxy.ts');
const token = 'a'.repeat(64);
const origin = 'https://store.example.invalid';
const address = {
  id: '22222222-2222-4222-8222-222222222222', addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001',
  addressLine1: 'Flat 101', addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana',
  postalCode: '500081', country: 'IN', isDefault: true, createdAt: '2026-12-23T11:00:00.000Z', updatedAt: '2026-12-23T11:00:00.000Z',
};
const addressRequest = (method, body, headers = {}, path = '') => new Request(`${origin}/api/users/addresses${path ? `/${path}` : ''}`, {
  method,
  headers: { origin, cookie: `__Host-label-anaya-session=${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

test('address proxy lists addresses with the cookie bearer token', async () => {
  let outgoing;
  const response = await handleAddressCollection(addressRequest('GET'), {
    production: true,
    fetch: async (url, options) => {
      outgoing = { url, method: options.method, headers: new Headers(options.headers) };
      return Response.json({ addresses: [{ ...address, userId: 'must never return' }] });
    },
  });
  assert.equal(outgoing.url.endsWith('/api/users/addresses'), true);
  assert.equal(outgoing.method, 'GET');
  assert.equal(outgoing.headers.get('authorization'), `Bearer ${token}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { addresses: [address] });
});

test('address proxy creates with allowed fields only', async () => {
  let outgoing;
  const body = {
    recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101',
    city: 'Hyderabad', state: 'Telangana', postalCode: '500081',
  };
  const response = await handleAddressCollection(addressRequest('POST', body), {
    production: true,
    fetch: async (url, options) => {
      outgoing = { url, method: options.method, body: JSON.parse(options.body) };
      return Response.json({ address }, { status: 201 });
    },
  });
  assert.equal(outgoing.method, 'POST');
  assert.equal(outgoing.body.country, 'IN');
  assert.equal(outgoing.body.userId, undefined);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { address });
});

test('address proxy rejects cross-origin, missing session, extra keys, and a bad id before fetch', async () => {
  const fetch = () => { throw new Error('must not call upstream'); };
  const body = { recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101', city: 'Hyderabad', state: 'Telangana', postalCode: '500081' };
  assert.equal((await handleAddressCollection(addressRequest('POST', body, { origin: 'https://evil.invalid' }), { fetch, production: true })).status, 403);
  assert.equal((await handleAddressCollection(addressRequest('POST', body, { cookie: '' }), { fetch, production: true })).status, 401);
  assert.equal((await handleAddressCollection(addressRequest('POST', { ...body, userId: 'other' }), { fetch, production: true })).status, 400);
  assert.equal((await handleAddressItem(addressRequest('PATCH', { isDefault: true }, {}, '22222222-2222-4222-8222-222222222222'), '22222222-2222-4222-8222-222222222222', { fetch, production: true })).status, 400);
  assert.equal((await handleAddressItem(addressRequest('GET', undefined, {}, 'not-a-uuid'), 'not-a-uuid', { fetch, production: true })).status, 400);
});

test('address proxy sets default, deletes with 204, clears cookie on 401, and rejects a malformed address', async () => {
  const id = '22222222-2222-4222-8222-222222222222';
  const marked = await handleAddressDefault(addressRequest('PATCH', undefined, {}, `${id}/default`), id, {
    production: true,
    fetch: async (url, options) => {
      assert.equal(String(url).endsWith(`/api/users/addresses/${id}/default`), true);
      assert.equal(options.method, 'PATCH');
      assert.equal(options.body, undefined);
      return Response.json({ address });
    },
  });
  assert.equal(marked.status, 200);
  const removed = await handleAddressItem(addressRequest('DELETE', undefined, {}, id), id, {
    production: true,
    fetch: async () => new Response(null, { status: 204 }),
  });
  assert.equal(removed.status, 204);
  const expired = await handleAddressCollection(addressRequest('GET'), {
    production: true, fetch: async () => Response.json({ error: 'Valid session required.' }, { status: 401 }),
  });
  assert.equal(expired.status, 401);
  assert.match(expired.headers.get('set-cookie'), /Max-Age=0/);
  const malformed = await handleAddressCollection(addressRequest('GET'), {
    production: true, fetch: async () => Response.json({ addresses: [{ recipientName: 'Asha Rao' }] }),
  });
  assert.equal(malformed.status, 502);
});

test('createAddress POSTs /api/users/addresses and returns the address', async t => {
  const { createAddress } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/users/addresses');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(JSON.parse(options.body).country, 'IN');
    return Response.json({ address }, { status: 201 });
  });
  assert.deepEqual(await createAddress({
    addressType: 'home', recipientName: 'Asha Rao', phone: '+919000000001', addressLine1: 'Flat 101',
    addressLine2: null, landmark: null, city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN',
  }), { address });
});

test('deleteAddress accepts 204 and a 401 address list dispatches session-expired', async t => {
  const { deleteAddress, listAddresses } = require('../lib/auth/client.ts');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 });
  });
  await deleteAddress('22222222-2222-4222-8222-222222222222');
  const prior = globalThis.window;
  let dispatched = false;
  globalThis.window = { dispatchEvent: event => { dispatched = event.type === 'label-anaya:session-expired'; } };
  try { await assert.rejects(listAddresses()); assert.equal(dispatched, true); }
  finally { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; }
});

test('an address list waits for an in-flight session read', async t => {
  const { authRequest, listAddresses } = require('../lib/auth/client.ts');
  const calls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (String(url).endsWith('/me')) await gate;
    return String(url).endsWith('/me') ? Response.json({ user: { id: 'fixture-id', userCode: 'TEST001', firstName: 'Test', lastName: null, email: 'test@example.invalid', phone: null, role: 'customer', status: 'active', emailVerified: false } }) : Response.json({ addresses: [address] });
  });
  const read = authRequest('me');
  const list = listAddresses();
  await new Promise(resolve => setTimeout(resolve, 10));
  const beforeRelease = [...calls];
  release();
  await Promise.all([read, list]);
  assert.deepEqual(beforeRelease, ['/api/auth/me']);
  assert.deepEqual(calls, ['/api/auth/me', '/api/users/addresses']);
});


