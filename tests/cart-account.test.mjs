import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { cartActions: cart } = require('../lib/cart/store.ts');
const { cartService } = require('../lib/cart/service.ts');
const { CART_STORAGE_KEY, readStoredCart } = require('../lib/cart/storage.ts');
const { rememberRegistration } = require('../lib/guest-transfer.ts');
const product = { productId: randomUUID(), name: 'Dress', currency: 'INR', unitPriceMinor: 100 };
const bag = quantity => ({
  items: quantity ? [{ id: 'line', product, quantity }] : [],
  itemCount: quantity, subtotalPaise: quantity * 100, currency: 'INR',
});

test('guest cart transfers only to the registration owner, once', async t => {
  const data = new Map();
  globalThis.window = new EventTarget();
  globalThis.localStorage = window.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const selection = 'label-anaya:guest-checkout-selection';
  globalThis.sessionStorage = globalThis.localStorage;
  t.after(() => { delete globalThis.window; delete globalThis.localStorage; delete globalThis.sessionStorage; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: false }));
  const saved = new Map([['A', 5], ['B', 2]]);
  const owner = () => cart.getSnapshot().accountId;
  const count = () => cart.getSnapshot().itemCount;
  t.mock.method(cartService, 'fetchCart', async () => bag(saved.get(owner()) ?? 0));
  const merge = t.mock.method(cartService, 'mergeGuestCart', async lines => {
    const quantity = lines.reduce((n, line) => n + line.quantity, 0);
    saved.set(owner(), quantity);
    return bag(quantity);
  });
  await cart.setAccount('A');
  assert.equal(count(), 5);
  data.set(CART_STORAGE_KEY, JSON.stringify({version: 1, items: bag(5).items}));
  await cart.setAccount(null);
  assert.equal(count(), 0);
  assert.equal(data.has(CART_STORAGE_KEY), false);
  await cart.addItem(product, 3);
  await cart.setAccount(null);
  assert.equal(readStoredCart().items[0].quantity, 3);
  data.set(selection, '["guest-line"]');
  await cart.setAccount('B');
  assert.equal(data.has(selection), false);
  assert.equal(count(), 2);
  assert.equal(data.has(CART_STORAGE_KEY), false);
  await cart.setAccount(null);
  await cart.addItem(product, 3);
  rememberRegistration('new');
  await cart.setAccount('existing-empty');
  assert.equal(count(), 0);
  await cart.setAccount('new');
  assert.equal(count(), 0);
  assert.equal(merge.mock.callCount(), 0);
  await cart.setAccount(null);
  await cart.addItem(product, 3);
  rememberRegistration('registered');
  data.set(selection, '["selected"]');
  await cart.setAccount('registered');
  assert.equal(data.has(selection), false);
  assert.equal(count(), 3);
  assert.equal(data.has(CART_STORAGE_KEY), false);
  await cart.mergeGuestCart();
  await cart.setAccount(null);
  assert.equal(data.has(selection), false);
  assert.equal(count(), 0);
  await cart.setAccount('registered');
  assert.equal(count(), 3);
  await cart.setAccount('A');
  assert.equal(count(), 5);
  assert.equal(merge.mock.callCount(), 1);
  await cart.setAccount(null);
  await cart.addItem(product, 3);
  rememberRegistration('failed');
  merge.mock.mockImplementationOnce(async () => { throw new Error('Offline'); });
  await assert.rejects(cart.setAccount('failed'), /Offline/);
  await cart.setAccount(null);
  assert.equal(count(), 0);
  assert.equal(data.has(CART_STORAGE_KEY), false);
  await cart.setAccount('B');
  assert.equal(count(), 2);
  assert.equal(merge.mock.callCount(), 2);
});
