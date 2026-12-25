import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { preferredCheckoutAddress } = require('../lib/checkout/address.ts');

test('checkout prefers the previously selected address, then the default, then the first saved address', () => {
  const addresses = [
    { id: 'home', isDefault: false },
    { id: 'work', isDefault: true },
    { id: 'other', isDefault: false },
  ];
  assert.equal(preferredCheckoutAddress(addresses, 'other'), 'other');
  assert.equal(preferredCheckoutAddress(addresses, 'missing'), 'work');
  assert.equal(preferredCheckoutAddress([{ id: 'home', isDefault: false }], ''), 'home');
  assert.equal(preferredCheckoutAddress([], 'home'), '');
});
