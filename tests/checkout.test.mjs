import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { handleCommerce } = require('../lib/checkout/proxy.ts');
const { parsePreview, parseOrder, parseOrders, parseOrderPage, checkoutService, CheckoutError } = require('../lib/checkout/service.ts');
const token = 'a'.repeat(64);
function request(path, method, body) {
  return new Request(`http://localhost:3000/api/${path}`, { method, headers: {
    host: 'localhost:3000', origin: 'http://localhost:3000', cookie: `label-anaya-session=${token}`, 'content-type': 'application/json',
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
test('preview and order proxy forward only the allowed fields with bearer authentication', async () => {
  const sent = [];
  const fetcher = async (url, init) => { sent.push({ url, init }); return Response.json({ ok: true }); };
  assert.equal((await handleCommerce(request('checkout/preview', 'POST', { addressId: 'address-1', price: 1 }), 'checkout/preview', fetcher)).status, 200);
  assert.equal((await handleCommerce(request('orders', 'POST', { addressId: 'address-1', previewId: 'preview-1', paymentMethod: 'dummy_online', total: 1 }), 'orders', fetcher)).status, 200);
  assert.deepEqual(JSON.parse(sent[0].init.body), { addressId: 'address-1' });
  assert.deepEqual(JSON.parse(sent[1].init.body), { addressId: 'address-1', previewId: 'preview-1', paymentMethod: 'dummy_online' });
  assert.equal(sent[1].init.headers.Authorization, `Bearer ${token}`);
  assert.match(sent[1].url, /\/api\/orders$/);
});
test('commerce proxy rejects missing authentication, wrong payment method and cross origin writes', async () => {
  const noSession = request('orders', 'GET'); noSession.headers.delete('cookie');
  assert.equal((await handleCommerce(noSession, 'orders')).status, 401);
  assert.equal((await handleCommerce(request('orders', 'POST', { addressId: 'a', previewId: 'p', paymentMethod: 'cod' }), 'orders')).status, 400);
  const foreign = request('orders', 'POST', { addressId: 'a', previewId: 'p', paymentMethod: 'dummy_online' }); foreign.headers.set('origin', 'https://other.test');
  assert.equal((await handleCommerce(foreign, 'orders')).status, 403);
});
test('commerce proxy preserves online payment unavailable code', async () => {
  const response = await handleCommerce(request('orders', 'POST', { addressId: 'a', previewId: 'p', paymentMethod: 'dummy_online' }), 'orders', async () => Response.json({ code: 'ONLINE_PAYMENT_UNAVAILABLE', message: 'Unavailable' }, { status: 409 }));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'ONLINE_PAYMENT_UNAVAILABLE');
});
test('preview and order parsing keep backend amounts, address and status history', () => {
  const address = { id: 'address-1', recipientName: 'Asha', addressLine1: 'Street 1', city: 'Hyderabad', state: 'Telangana', postalCode: '500001' };
  const preview = parsePreview({ previewId: 'preview-1', addressId: 'address-1', deliveryAddress: address, items: [{ id: 'line', name: 'Co-ord Set', size: 'M', quantity: 2, unitPricePaise: 199999, lineTotalPaise: 399998 }], subtotalPaise: 399998, shippingPaise: 5000, discountPaise: 1000, totalPaise: 403998 });
  assert.equal(preview.totalPaise, 403998);
  assert.equal(preview.items[0].size, 'M');
  const order = { id: 'order-1', orderNumber: 'LA-101', createdAt: '2026-12-25T00:00:00Z', status: 'PROCESSING', totalPaise: 403998, deliveryAddress: address, statusHistory: [{ status: 'PROCESSING', createdAt: '2026-12-25T00:00:00Z' }] };
  assert.equal(parseOrder(order).orderNumber, 'LA-101');
  assert.equal(parseOrders({ orders: [order] })[0].statusHistory[0].status, 'PROCESSING');
  assert.throws(() => parseOrder({ status: 'PROCESSING' }));
});
test('parses the current backend preview and order detail fields', () => {
  const address = { id: 'address-1', recipientName: 'Pavan', addressLine1: 'Street 1', city: 'Hyderabad', state: 'Telangana', postalCode: '500001' };
  const preview = parsePreview({ previewId: 'a'.repeat(64), address, items: [{ id: 'line-1', quantity: 1, product: { name: 'Ivory Printed Kurti', size: 'M', unitPriceMinor: 129900, imageUrl: null }, lineTotalPaise: 129900 }], itemCount: 1, subtotalPaise: 129900, shippingPaise: 0, discountPaise: 0, totalPaise: 129900 });
  assert.equal(preview.addressId, 'address-1');
  assert.equal(preview.items[0].name, 'Ivory Printed Kurti');
  const summary = parseOrders({ orders: [{ id: 'order-1', orderNumber: 'LA-ORD-1', amountPaise: 129900, fulfillmentStatus: 'Processing' }] });
  assert.equal(summary[0].totalPaise, 129900);
  const detail = parseOrder({ order: { id: 'order-1', orderNumber: 'LA-ORD-1', amountPaise: 129900, fulfillmentStatus: 'Processing', deliveryAddress: { recipientName: 'Pavan', line1: 'Street 1', city: 'Hyderabad' }, fulfillmentEvents: [{ status: 'Processing', createdAt: '2026-12-25T00:00:00Z' }] } });
  assert.equal(detail.address.lines[0], 'Street 1');
  assert.equal(detail.statusHistory[0].status, 'Processing');
});
test('order detail keeps purchase-time product, pricing, payment, and delivery snapshots', () => {
  const detail = parseOrder({ order: {
    id: 'order-1', orderNumber: 'LA-ORD-100004', createdAt: '2026-12-25T06:52:29Z', fulfillmentStatus: 'Processing',
    itemCount: 2, amountPaise: 279800, subtotalPaise: 289800, shippingPaise: 0, discountPaise: 10000,
    paymentStatus: 'Paid', paymentMethod: 'dummy_online', payment: { simulated: true },
    deliveryAddress: { recipientName: 'Pavan', phone: '+919000000001', line1: '101 Test Apartment', line2: 'Madhapur', city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN' },
    items: [{ id: 'item-1', productId: 'product-1', name: 'Ivory Printed Kurti', sku: 'LA-KURTI-02', size: 'M', quantity: 2, imageUrl: null, unitPricePaise: 144900, lineTotalPaise: 289800 }],
    fulfillmentEvents: [{ status: 'Processing', createdAt: '2026-12-25T06:52:29Z' }],
  } });
  assert.equal(detail.itemCount, 2);
  assert.equal(detail.items[0].sku, 'LA-KURTI-02');
  assert.equal(detail.items[0].unitPricePaise, 144900);
  assert.equal(detail.items[0].lineTotalPaise, 289800);
  assert.equal(detail.subtotalPaise, 289800);
  assert.equal(detail.discountPaise, 10000);
  assert.equal(detail.paymentStatus, 'Paid');
  assert.equal(detail.paymentSimulated, true);
  assert.deepEqual(detail.address.lines.slice(0, 2), ['101 Test Apartment', 'Madhapur']);
  const page = parseOrderPage({ orders: [{ id: 'order-1', orderNumber: 'LA-ORD-100004', itemCount: 2, amountPaise: 279800 }], pagination: { page: 2, totalPages: 3, total: 21 } });
  assert.equal(page.page, 2);
  assert.equal(page.totalPages, 3);
  assert.equal(page.orders[0].itemCount, 2);
});
test('cancelled order exposes the admin reason and simulated refund from the backend', () => {
  const order = parseOrder({ order: {
    id: 'order-1', orderNumber: 'LA-ORD-100004', fulfillmentStatus: 'Cancelled', paymentStatus: 'Refunded',
    cancellation: { reason: 'The requested fabric is unavailable', cancelledAt: '2026-12-25T11:00:00Z', actorRole: 'admin' },
    refund: { status: 'Completed', simulated: true, amountPaise: 499799, refundedAt: '2026-12-25T11:00:00Z' },
    fulfillmentEvents: [{ status: 'Processing', createdAt: '2026-12-25T06:52:29Z' }, { status: 'Cancelled', createdAt: '2026-12-25T11:00:00Z' }],
  } });
  assert.equal(order.cancellation.reason, 'The requested fabric is unavailable');
  assert.equal(order.cancellation.actorRole, 'admin');
  assert.equal(order.refund.simulated, true);
  assert.equal(order.refund.amountPaise, 499799);
  assert.equal(order.statusHistory.at(-1).status, 'Cancelled');
  assert.equal(parseOrder({ order: { id: 'order-2', orderNumber: 'LA-ORD-100005', fulfillmentStatus: 'Processing', cancellation: null } }).cancellation, null);
});
test('orders proxy forwards validated pagination without account filters', async () => {
  let target;
  const fetcher = async url => { target = url; return Response.json({ orders: [], pagination: { page: 2, totalPages: 2, total: 11 } }); };
  const paged = request('orders?page=2&limit=10', 'GET');
  assert.equal((await handleCommerce(paged, 'orders', fetcher)).status, 200);
  assert.match(target, /\/api\/orders\?page=2&limit=10$/);
  const invalid = request('orders?page=2&userId=someone-else', 'GET');
  assert.equal((await handleCommerce(invalid, 'orders', fetcher)).status, 400);
});
test('a timed-out order can be retried with the identical request body', async () => {
  const previous = global.fetch;
  const bodies = [];
  const body = { addressId: 'address-1', previewId: 'preview-1', paymentMethod: 'dummy_online' };
  global.fetch = async (_url, init) => {
    bodies.push(init.body);
    if (bodies.length === 1) throw new Error('timeout');
    return Response.json({ id: 'order-1', orderNumber: 'LA-101', status: 'PROCESSING' });
  };
  try {
    await assert.rejects(() => checkoutService.placeOrder(body), cause => cause instanceof CheckoutError && cause.uncertain);
    assert.equal((await checkoutService.placeOrder(body)).id, 'order-1');
    assert.equal(bodies[0], bodies[1]);
  } finally { global.fetch = previous; }
});

test('tracking displays courier-only actions, real milestones and conditional delivery information', () => {
  const { createElement } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { OrderTracking } = require('../components/shop/order-tracking.tsx');
  const base = { id: 'order-1', orderNumber: 'LA-1', fulfillmentStatus: 'Shipped',
    deliveryAddress: { phone: '+919999999999' }, customerSnapshot: { phone: '+919999999999' },
    fulfillmentEvents: [{ status: 'Confirmed', createdAt: '2026-12-25T11:00:00Z' }] };
  const render = (tracking, fulfillmentStatus = 'Shipped') => renderToStaticMarkup(createElement(OrderTracking, {
    order: parseOrder({ order: { ...base, tracking, fulfillmentStatus } }),
  }));
  const tracking = { provider: 'Carrier', reference: '001234', trackingUrl: 'https://carrier.example/001234',
    courierContactNumber: '+918888888888', estimatedDeliveryDate: '2026-12-30', shippedAt: '2026-12-26T11:00:00Z' };
  const html = render(tracking);
  assert.match(html, />Track on Courier Website<\/a>/);
  for (const value of ['Carrier', '001234', tracking.trackingUrl, 'noopener noreferrer', 'target="_blank"',
    'tel:+918888888888', '2026-12-25T11:00:00Z', '2026-12-30', 'aria-current="step"', 'Out For Delivery']) assert.ok(html.includes(value), value);
  assert.doesNotMatch(render({ trackingUrl: 'javascript:alert(1)' }), /Track on Courier Website|tel:|9999999999|Estimated delivery/);
  assert.match(render(null, 'Processing'), /once your order ships/);
  assert.doesNotMatch(render(tracking, 'Cancelled'), /Track on Courier Website|Call Courier|Order progress/);
  assert.match(render({ ...tracking, deliveredAt: '2026-12-28' }, 'Delivered'), /Delivered Successfully/);
  assert.equal(parseOrders({ orders: [{ ...base, tracking }] })[0].tracking.reference, '001234');
});

test('tracking route validates UUIDs and forwards authenticated requests to the order tracking API', async () => {
  const { GET } = require('../app/api/orders/[id]/tracking/route.ts');
  const id = '550e8400-e29b-41d4-a716-446655440000';
  const path = 'orders/' + id + '/tracking';
  const req = request(path, 'GET');
  assert.equal((await GET(req, { params: Promise.resolve({ id: 'invalid' }) })).status, 400);
  assert.equal((await GET(new Request(req.url), { params: Promise.resolve({ id }) })).status, 401);
  const response = await handleCommerce(req, path, async (url, init) => {
    assert.ok(url.endsWith('/' + path));
    assert.equal(init.headers.Authorization, 'Bearer ' + token);
    return Response.json({ order: { id, orderNumber: 'LA-1', tracking: null } });
  });
  assert.equal(response.status, 200);
});
