import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { checkDelivery } = require('../lib/delivery.ts');
const { addressAreas } = require('../lib/address-areas.ts');

test('address autofill handles missing areas and older region results', () => {
  assert.deepEqual(addressAreas({ status: 'available' }), []);
  assert.deepEqual(addressAreas({ status: 'available', region: 'Hyderabad, Telangana' }),
    [{ district: 'Hyderabad', state: 'Telangana' }]);
});

test('PINs with a delivery office resolve even if other offices do not deliver', () => {
  assert.deepEqual(checkDelivery('500081').areas, [{ district: 'Hyderabad', state: 'Telangana' }]);
  assert.deepEqual(checkDelivery('509001').areas, [{ district: 'Mahabubnagar', state: 'Telangana' }]);
  assert.deepEqual(checkDelivery('501505').areas, [{ district: 'Ranga Reddy', state: 'Telangana' }]);
  assert.deepEqual(checkDelivery('632004').areas, [{ district: 'Vellore', state: 'Tamil Nadu' }]);
  assert.deepEqual(checkDelivery('504273').areas.map(area => area.district), ['Kumuram Bheem Asifabad', 'Mancherial']);
});

test('unlisted PINs and non-delivery offices never confirm delivery', () => {
  assert.equal(checkDelivery('473106').status, 'no-office');
  for (const pin of ['999999', '000000', '12345', '5000810', '50008x', '']) {
    assert.equal(checkDelivery(pin).status, 'unknown');
  }
});
