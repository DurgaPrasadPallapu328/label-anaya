import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { handleCart } = require('../lib/cart/proxy.ts');
const token = 'a'.repeat(64);
function request(path, method, body) {
  return new Request(`http://localhost:3000/api/users/cart${path}`, {
    method, headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json', cookie: `label-anaya-session=${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
const cart = { items: [], itemCount: 0, subtotalPaise: 0, currency: 'INR' };
test('cart proxy forwards only identity and quantity with the session bearer token', async () => {
  let sent;
  const response = await handleCart(request('/items', 'POST', { productId: 'product', variantId: 'variant', quantity: 2, userId: 'forged', price: 1 }), '/items', 'POST', async (url, init) => {
    sent = { url, init }; return Response.json(cart);
  });
  assert.equal(response.status, 200);
  assert.equal(sent.init.headers.Authorization, `Bearer ${token}`);
  assert.deepEqual(JSON.parse(sent.init.body), { productId: 'product', variantId: 'variant', quantity: 2 });
  assert.match(sent.url, /\/api\/users\/cart\/items$/);
});
test('cart proxy rejects missing session, invalid quantity and cross-origin mutations', async () => {
  const noSession = request('', 'GET'); noSession.headers.delete('cookie');
  assert.equal((await handleCart(noSession)).status, 401);
  assert.equal((await handleCart(request('/items/id', 'PATCH', { quantity: 0 }), '/items/id', 'PATCH')).status, 400);
  const crossOrigin = request('', 'DELETE'); crossOrigin.headers.set('origin', 'https://other.test');
  assert.equal((await handleCart(crossOrigin)).status, 403);
});
