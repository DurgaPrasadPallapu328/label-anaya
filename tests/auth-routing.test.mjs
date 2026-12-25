import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const customer = { id: 'fixture-customer', userCode: 'TEST001', firstName: 'Test', lastName: null, email: 'test@example.invalid', phone: null, role: 'customer', status: 'active', emailVerified: false };
const token = 'a'.repeat(64);
const storefront = 'http://storefront.example.invalid';

function withBase(base) {
  const previous = process.env.NEXT_PUBLIC_API_BASE_URL;
  try {
    if (base === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = base;
    for (const file of ['../api/endpoints.ts', '../lib/auth/proxy.ts']) delete require.cache[require.resolve(file)];
    return { ...require('../lib/auth/proxy.ts'), ...require('../api/endpoints.ts') };
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = previous;
  }
}

function request(action, method, data) {
  return new Request(`${storefront}/api/auth/${action}`, {
    method,
    headers: { Origin: storefront, 'Content-Type': 'application/json', Cookie: `label-anaya-session=${token}` },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
}

test('a runtime auth backend overrides a catalog-only public backend without changing catalog URLs', async () => {
  const previous = process.env.AUTH_API_BASE_URL;
  try {
    delete process.env.AUTH_API_BASE_URL;
    // Import with the same catalog-only origin that produced the incident's 404.
    const { handleAuth, API } = withBase('https://catalog-only.example.invalid');
    // Hosting supplies server-only configuration after the public URL is built.
    for (const base of ['http://localhost:5000', ' http://localhost:5000/api/api/// ', 'http://127.0.0.1:55000/api/']) {
      process.env.AUTH_API_BASE_URL = base;
      const expectedOrigin = base.includes('55000') ? 'http://127.0.0.1:55000' : 'http://localhost:5000';
      let outgoing;
      const response = await handleAuth(request('register', 'POST', { firstName: 'Test', email: customer.email, password: 'test password12' }), 'register', {
        production: false,
        fetch: async (url, options) => {
          outgoing = { url, method: options.method };
          return url === `${expectedOrigin}/api/auth/register`
            ? Response.json({ user: customer, verification: 'sent' }, { status: 201 })
            : Response.json({ error: 'Route not found' }, { status: 404 });
        },
      });
      assert.deepEqual(outgoing, { url: `${expectedOrigin}/api/auth/register`, method: 'POST' });
      assert.equal(response.status, 201);
      assert.equal((await response.json()).user.id, customer.id);
      assert.equal(API.products, 'https://catalog-only.example.invalid/api/products');
    }
  } finally {
    if (previous === undefined) delete process.env.AUTH_API_BASE_URL;
    else process.env.AUTH_API_BASE_URL = previous;
  }
});

test('a runtime auth backend also overrides the users API origin without changing catalog URLs', () => {
  const previous = process.env.AUTH_API_BASE_URL;
  try {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'https://catalog-only.example.invalid';
    for (const file of ['../api/endpoints.ts']) delete require.cache[require.resolve(file)];
    const { getUsersApiBaseUrl, API } = require('../api/endpoints.ts');
    process.env.AUTH_API_BASE_URL = 'http://localhost:5000';
    assert.equal(getUsersApiBaseUrl(), 'http://localhost:5000/api/users');
    assert.equal(API.products, 'https://catalog-only.example.invalid/api/products');
  } finally {
    if (previous === undefined) delete process.env.AUTH_API_BASE_URL;
    else process.env.AUTH_API_BASE_URL = previous;
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  }
});

test('the checkout environment template sends registration to the local auth-capable backend', async () => {
  // This reproduces the incident: a healthy catalog-only remote origin returned
  // Express 404, while the auth-capable backend was running on localhost:5000.
  const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const base = /^NEXT_PUBLIC_API_BASE_URL=(.*)$/m.exec(template)?.[1].trim();
  const { handleAuth } = withBase(base);
  const response = await handleAuth(request('register', 'POST', { firstName: 'Test', email: customer.email, password: 'test password12' }), 'register', {
    production: false,
    fetch: async (url, options) => {
      if (url === 'http://localhost:5000/api/auth/register' && options.method === 'POST') return Response.json({ user: customer, verification: 'sent' }, { status: 201 });
      return Response.json({ error: 'Route not found' }, { status: 404 });
    },
  });
  assert.equal(response.status, 201, 'a new local checkout must reach the backend with auth routes, rather than forwarding Express 404 from staging');
  assert.equal((await response.json()).user.id, customer.id);
});

test('the default and supported API suffixes map all ten actions to the exact Express URL and verb', async () => {
  const cases = [
    ['register', 'POST', { firstName: 'Test', email: customer.email, password: 'test password12' }, 201, { user: customer, verification: 'sent' }],
    ['login', 'POST', { email: customer.email, password: 'test password12' }, 200, { user: customer, token, expiresAt: new Date(Date.now() + 86400000).toISOString() }],
    ['me', 'GET', undefined, 200, { user: customer }],
    ['logout', 'POST', undefined, 204, null],
    ['change-password', 'PATCH', { currentPassword: 'old password123', newPassword: 'new password123' }, 200, { message: 'Updated' }],
    ['forgot-password', 'POST', { email: customer.email }, 200, { message: 'generic', expiresIn: 300, resendAfter: 60 }],
    ['verify-reset-otp', 'POST', { email: customer.email, otp: '012345' }, 200, { verified: true, resetToken: 'r'.repeat(43), expiresIn: 600 }],
    ['reset-password', 'POST', { token: 'r'.repeat(43), newPassword: 'new password123' }, 200, { message: 'Updated' }],
    ['verify-email', 'POST', { token }, 200, { emailVerified: true }],
    ['send-verification-email', 'POST', undefined, 200, { verification: 'sent' }],
  ];
  for (const base of [undefined, 'http://localhost:5000', 'http://localhost:5000/', 'http://localhost:5000/api', 'http://localhost:5000/api/', ' http://localhost:5000/api/api/// ']) {
    const { handleAuth } = withBase(base);
    for (const [action, method, data, status, body] of cases) {
      let calls = 0;
      const response = await handleAuth(request(action, method, data), action, {
        production: false,
        fetch: async (url, options) => {
          calls++;
          assert.equal(url, `http://localhost:5000/api/auth/${action}`);
          assert.equal(options.method, method);
          return status === 204 ? new Response(null, { status }) : Response.json(body, { status });
        },
      });
      assert.equal(response.status, status, `${base ?? 'default'} ${action}`);
      assert.equal(calls, 1, `${action} must make one upstream request without retries`);
    }
  }
});

test('an upstream Express 404 is preserved and is distinct from an undiscovered proxy action', async () => {
  const { handleAuth } = withBase('https://catalog-only.example.invalid');
  let calls = 0;
  const options = { production: false, fetch: async () => { calls++; return Response.json({ error: 'Route not found' }, { status: 404 }); } };
  const upstream404 = await handleAuth(request('register', 'POST', { firstName: 'Test', email: customer.email, password: 'test password12' }), 'register', options);
  assert.equal(upstream404.status, 404);
  assert.equal(calls, 1);
  const unknown = await handleAuth(request('unknown', 'POST'), 'unknown', options);
  assert.equal(unknown.status, 404);
  assert.equal(calls, 1, 'unknown actions never reach Express');
  assert.notDeepEqual(await upstream404.json(), await unknown.json());
});

test('auth fixtures refuse wrong upstream origins and duplicated API paths without live fallback', async () => {
  const original = globalThis.fetch;
  const previous = process.env.NEXT_PUBLIC_API_BASE_URL;
  let liveFallbackCalls = 0;
  try {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:5000';
    globalThis.fetch = async () => { liveFallbackCalls++; throw new Error('live networking forbidden'); };
    delete require.cache[require.resolve('./helpers/auth-fixture.cjs')];
    require('./helpers/auth-fixture.cjs');
    for (const url of ['https://wrong-backend.example.invalid/api/auth/register', 'http://localhost:5000/api/api/auth/register']) {
      await assert.rejects(globalThis.fetch(url, { method: 'POST', body: JSON.stringify({ firstName: 'Test', email: customer.email, password: 'test password12' }) }));
    }
    assert.equal(liveFallbackCalls, 0);
  } finally {
    globalThis.fetch = original;
    if (previous === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = previous;
  }
});
