import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { handleCommerce } = require('../lib/checkout/proxy.ts');
const { parsePreview, parseOrder, parseOrders, parseOrderPage } = require('../lib/checkout/service.ts');
const token = 'a'.repeat(64);
function request(path, method, body) {
  return new Request(`http://localhost:3000/api/${path}`, { method, headers: {
    host: 'localhost:3000', origin: 'http://localhost:3000', cookie: `label-anaya-session=${token}`, 'content-type': 'application/json',
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
const addressId = '550e8400-e29b-41d4-a716-446655440000';
const previewId = 'b'.repeat(64);
const gateway = { keyId: 'rzp_test_fixture', orderId: 'order_fixture', amount: 149900, currency: 'INR', mode: 'test', reservationSeconds: 300 };
const receipt = { razorpay_order_id: gateway.orderId, razorpay_payment_id: 'pay_fixture', razorpay_signature: 'c'.repeat(64) };
const paymentPath = 'payments/razorpay/order';
const verifyPath = 'payments/razorpay/verify';

test('preview and payment proxy forward only the allowed fields with bearer authentication', async () => {
  const sent = [];
  const fetcher = async (url, init) => { sent.push({ url, init }); return Response.json(gateway); };
  assert.equal((await handleCommerce(request('checkout/preview', 'POST', { addressId, price: 1 }), 'checkout/preview', fetcher)).status, 200);
  assert.equal((await handleCommerce(request(paymentPath, 'POST', { addressId, previewId, total: 1, paymentMethod:'dummy_online' }), paymentPath, fetcher)).status, 200);
  assert.deepEqual(JSON.parse(sent[0].init.body), { addressId });
  assert.deepEqual(JSON.parse(sent[1].init.body), { addressId, previewId });
  assert.equal(sent[1].init.headers.Authorization, 'Bearer ' + token);
  assert.ok(sent[1].url.endsWith('/api/' + paymentPath));
});
test('commerce proxy rejects missing authentication, legacy order writes and cross origin writes', async () => {
  const noSession = request(paymentPath, 'POST', {}); noSession.headers.delete('cookie');
  assert.equal((await handleCommerce(noSession, paymentPath)).status, 401);
  assert.equal((await handleCommerce(request('orders', 'POST', { addressId, previewId, paymentMethod: 'dummy_online' }), 'orders')).status, 405);
  const foreign = request(verifyPath, 'POST', receipt); foreign.headers.set('origin', 'https://other.test');
  assert.equal((await handleCommerce(foreign, verifyPath)).status, 403);
  assert.equal((await handleCommerce(request(paymentPath,'POST',{addressId:'bad',previewId}),paymentPath)).status,400);
});
test('commerce proxy preserves verification state, HTTP status and only the three callback fields', async () => {
  for (const [status, payload] of [[202,{state:'awaiting_capture'}],[409,{state:'refund_pending',code:'PAYMENT_REVERSED',error:'Check refund'}],[503,{code:'GATEWAY_UNAVAILABLE',error:'Unavailable'}]]) {
    const response = await handleCommerce(request(verifyPath, 'POST', {...receipt, amount:1}), verifyPath, async (_,init) => {
      assert.deepEqual(JSON.parse(init.body),receipt);
      return Response.json(payload,{status});
    });
    assert.equal(response.status,status);
    assert.deepEqual(await response.json(),payload);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
  }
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
test('a timed-out verification is retried with the identical receipt', async t => {
  const { verifyWithBackoff } = require('../lib/checkout/razorpay.ts');
  const bodies = [];
  t.mock.method(globalThis,'fetch',async (url,init) => {
    assert.equal(url,'/api/' + verifyPath);
    bodies.push(init.body);
    if (bodies.length === 1) throw new Error('timeout');
    return Response.json({ state:'awaiting_capture' },{status:202});
  });
  assert.equal(await verifyWithBackoff(receipt,new AbortController().signal,[0,0]),null);
  assert.equal(bodies.length,3);
  assert.equal(new Set(bodies).size,1);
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

test('Buy Now forwards the same validated selection to preview and payment, never a client price', async () => {
  const buyNow = { requestId: addressId, productId: addressId, variantId: null, quantity: 2 };
  for (const [path, fields] of [['checkout/preview', { addressId }], [paymentPath, { addressId, previewId }]]) {
    const body = { ...fields, buyNow };
    let sent;
    const res = await handleCommerce(request(path, 'POST', body), path, async (_, init) => {
      sent = JSON.parse(init.body);
      return Response.json(gateway);
    });
    assert.equal(res.status, 200);
    assert.deepEqual(sent, body);
    for (const invalid of [null, {...buyNow, price:1}, {...buyNow, quantity:0}, {...buyNow, variantId:'invalid'}]) {
      const bad = request(path, 'POST', { ...fields, buyNow:invalid });
      assert.equal((await handleCommerce(bad, path, async () => Response.json(gateway))).status, 400);
    }
  }
});

test('guest Buy Now returns to the selected product checkout after login', () => {
  const { buyNowPath } = require('../lib/checkout/buy-now.ts');
  const { safeReturnTo } = require('../lib/auth/validation.ts');
  const login = new URL(buyNowPath({productId:addressId, variantId:null}, 2, false), 'http://localhost');
  const destination = new URL(safeReturnTo(login.searchParams.get('returnTo')), login);
  assert.equal(login.pathname, '/login');
  assert.equal(destination.pathname, '/checkout');
  assert.equal(destination.searchParams.get('source'), 'buy-now');
  assert.equal(destination.searchParams.get('productId'), addressId);
  assert.equal(destination.searchParams.get('quantity'), '2');
});

test('reservation release forwards only a gateway order ID and requires authentication', async () => {
  const path = 'payments/razorpay/release';
  const input = { orderId: gateway.orderId, userId: addressId, quantity: 1 };
  let sent;
  const response = await handleCommerce(request(path,'POST',input),path,async (_,init)=>{
    sent = JSON.parse(init.body);
    return Response.json({released:true});
  });
  assert.equal(response.status,200);
  assert.deepEqual(sent,{orderId:gateway.orderId});
  const guest=request(path,'POST',input);
  guest.headers.delete('cookie');
  assert.equal((await handleCommerce(guest,path)).status,401);
  assert.equal((await handleCommerce(request(path,'POST',{orderId:'bad'}),path)).status,400);
});

test('selected bag lines are preserved for preview and payment and cannot be mixed with Buy Now', async () => {
  const cartItemIds = [addressId, '22222222-2222-4222-8222-222222222222'];
  for (const path of ['checkout/preview',paymentPath]) {
    const fields = path === paymentPath ? {addressId,previewId} : {addressId};
    const body = {...fields,cartItemIds};
    let sent;
    const forward = async (_,init) => {sent=JSON.parse(init.body);return Response.json(gateway);};
    assert.equal((await handleCommerce(request(path,'POST',body),path,forward)).status,200);
    assert.deepEqual(sent,body);
    for(const invalid of [[],['bad'],[addressId,addressId],null]) {
      assert.equal((await handleCommerce(request(path,'POST',{...fields,cartItemIds:invalid}),path,forward)).status,400);
    }
    const mixed={...body,buyNow:{requestId:addressId,productId:addressId,variantId:null,quantity:1}};
    assert.equal((await handleCommerce(request(path,'POST',mixed),path,forward)).status,400);
  }
});
