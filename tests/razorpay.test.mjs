import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { handleCommerce } = require('../lib/checkout/proxy.ts');
const { checkoutService, parseOrder, CheckoutError } = require('../lib/checkout/service.ts');
const { createCheckout, verifyWithBackoff, checkoutIssue } = require('../lib/checkout/razorpay.ts');
const { gatewayOrder, inr, refundMessages } = require('../lib/checkout/payment-contract.ts');
const id = '550e8400-e29b-41d4-a716-446655440000';
const order = { id, orderNumber:'LA-TEST', paymentMethod:'razorpay_test', paymentStatus:'paid', fulfillmentStatus:'processing', totalPaise:149900, currency:'INR' };
const gateway = { keyId:'rzp_test_example',amount:149900,orderId:'order_example',currency:'INR',mode:'test',reservationSeconds:300 };
const receipt = { razorpay_order_id:gateway.orderId, razorpay_payment_id:'pay_example', razorpay_signature:'b'.repeat(64) };
const preview = { currency:'INR', totalPaise:149900, address:{phone:'12345'} };

test('only INR test orders with integer amounts are accepted', () => {
  assert.equal(inr(149900),'₹1,499.00');
  for (const change of [{mode:'live'},{keyId:'other'},{orderId:id},{currency:'USD'},{amount:1.5},{amount:0},{reservationSeconds:0},{reservationSeconds:301}]) {
    assert.equal(gatewayOrder({...gateway,...change}),null);
  }
  assert.throws(() => createCheckout(null,{...gateway,amount:149901},preview,{},{}),{code:'CHECKOUT_CHANGED'});
});

test('popup forwards paise, limits payment time, stops retry on failure and ignores duplicate callbacks and late dismissal', t => {
  globalThis.window = {location:{origin:'http://localhost:3000'}};
  t.after(()=>{delete globalThis.window;});
  const events=[];
  class Gateway {
    constructor(options){this.options=options;}
    close(){this.options.modal.ondismiss();}
    on(event,handler){assert.equal(event,'payment.failed');this.fail=handler;}
  }
  const open=()=>createCheckout(Gateway,gateway,preview,{firstName:'Test',email:'test@example.invalid'},{
    verify:v=>events.push(v),dismiss:failed=>events.push(failed),
  });
  const first=open();
  assert.equal(first.options.config,undefined);
  window.matchMedia=()=>({matches:true});
  first.options.modal.ondismiss();
  assert.deepEqual(events,[false]);
  const second=open();
  assert.equal(second.options.config.display.preferences.show_default_blocks,true);
  assert.equal(second.options.amount,149900);
  assert.equal(second.options.order_id,gateway.orderId);
  assert.equal(second.options.prefill.contact,preview.address.phone);
  assert.equal(second.options.timeout,300);
  assert.equal(second.options.retry.enabled,false);
  second.fail();
  second.options.handler({...receipt,extra:1});
  second.options.handler(receipt);
  second.options.modal.ondismiss();
  assert.deepEqual(events,[false,true]);
  const retry=open();
  retry.options.handler(receipt);
  retry.options.handler(receipt);
  retry.options.modal.ondismiss();
  assert.deepEqual(events,[false,true,receipt]);
  open().options.handler({...receipt,razorpay_order_id:'order_wrong'});
  assert.equal(events.at(-1),null);
});

test('only HTTP 200 paid plus a validated store order returns success', async t=>{
  const paid={state:'paid',order};
  const fetch=t.mock.method(globalThis,'fetch');
  for(const [status,body] of [[202,paid],[201,paid],[200,{state:'paid'}],[200,{...paid,state:'awaiting_capture'}],
    [200,{...paid,order:{...order,id:gateway.orderId}}],[200,{...paid,order:{...order,paymentMethod:'dummy_online'}}]]) {
    fetch.mock.mockImplementation(async()=>Response.json(body,{status}));
    await assert.rejects(checkoutService.verifyPayment(receipt),CheckoutError);
  }
  let n=0;
  fetch.mock.mockImplementation(async()=>++n===1?Response.json({code:'GATEWAY_UNAVAILABLE'},{status:503}):n===2?
    Response.json({state:'awaiting_capture'},{status:202}):Response.json(paid));
  const result=await verifyWithBackoff(receipt,new AbortController().signal,[0,0]);
  assert.equal(result.id,id);
  assert.equal(n,3);
  assert.equal(result.paymentSimulated,true);
});

test('refund states are terminal for automatic verification and never place another order',async t=>{
  const fetch=t.mock.method(globalThis,'fetch');
  for (const state of Object.keys(refundMessages)) {
    fetch.mock.mockImplementation(async()=>Response.json({code:'PAYMENT_REVERSED',state},{status:409}));
    await assert.rejects(verifyWithBackoff(receipt,new AbortController().signal,[0,0]),{code:'PAYMENT_REVERSED',state});
  }
  assert.equal(fetch.mock.callCount(),3);
  for(const code of ['ITEM_UNAVAILABLE','EMPTY_CART','INSUFFICIENT_STOCK','MULTIPLE_ITEM_ERRORS'])assert.equal(checkoutIssue(code),'cart');
  assert.equal(checkoutIssue('CHECKOUT_CHANGED'),'preview');
  assert.equal(checkoutIssue('EMAIL_NOT_VERIFIED'),'email');
  assert.equal(checkoutIssue('CHECKOUT_COMPLETE'),'orders');
  assert.equal(checkoutIssue('ADDRESS_NOT_FOUND'),'address');
});

test('cancellation forwards reason and revision and keeps actual refund and payment states independent',async()=>{
  const path='orders/'+id+'/cancel';
  const request=new Request('http://localhost:3000/api/'+path,{method:'POST',headers:{
    'Content-Type':'application/json',origin:'http://localhost:3000',cookie:'label-anaya-session='+'a'.repeat(64)
  },body:JSON.stringify({reason:'Change size',expectedRevision:2,amount:10})});
  const res=await handleCommerce(request,path,async(url,init)=>{
    assert.ok(url.endsWith('/'+path));
    assert.deepEqual(JSON.parse(init.body),{reason:'Change size',expectedRevision:2});
    return Response.json({order:{...order,fulfillmentStatus:'Cancelled',refund:{status:'Pending',amountPaise:149900,simulated:true}}});
  });
  const pending=parseOrder(await res.json());
  assert.equal(pending.refund.status,'Pending');
  assert.equal(pending.paymentStatus,'paid');
  assert.equal(pending.status,'Cancelled');
});
