import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { launchBrowser } from './helpers/chromium.mjs';

const id = '22222222-2222-4222-8222-222222222222';
const user = { id:'fixture', firstName:'Test', lastName:'Customer', email:'test@example.invalid', role:'customer', status:'active', emailVerified:true };
const address = { id,addressType:'home',recipientName:'Test Customer',phone:'+919876543210',addressLine1:'Test Street',city:'Hyderabad',state:'Telangana',postalCode:'500001',country:'IN',isDefault:true };
const work = {...address,id:'33333333-3333-4333-8333-333333333333',addressType:'work',isDefault:false};
const product = { productId:'product',name:'Test dress',size:'M',unitPriceMinor:149900,currency:'INR',availability:{status:'available',maxQuantity:5} };
const cart = { items:[{id,quantity:1,lineTotalPaise:149900,needsAttention:false,product}],itemCount:1,subtotalPaise:149900,currency:'INR' };
const preview = {...cart,address,addressId:id,previewId:'a'.repeat(64),shippingPaise:0,discountPaise:0,totalPaise:149900};
const order = {...preview,id,orderNumber:'LA-TEST',paymentMethod:'razorpay_test',paymentStatus:'paid',fulfillmentStatus:'processing',createdAt:new Date().toISOString()};
const script = `window.Razorpay=class {
  constructor(options){window.qa=options}
  on(name,fn){window.failed=fn}
  open(){window.opens=(window.opens||0)+1}
  close(){}
}`;
const b = await launchBrowser();
const dev = process.argv.includes("--dev");
const server = dev ? null : spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3432'],{windowsHide:true,stdio:'ignore'});
const base = dev ? 'http://localhost:3000' : 'http://127.0.0.1:3432';
let reserved=true, releases=0, creates=0, verifies=0, legacy=0, refreshed=false, empty=false;
const requests = new Set();
const paidSelections = [];
const button = label => `Array.from(document.querySelectorAll('button')).find(el=>el.innerText.trim().startsWith('${label}')&&!el.disabled)`;
const wait = expression => b.waitFor(expression,dev ? 20000 : 6000);
async function click(label) {
  await wait(button(label));
  await b.evaluate(button(label)+'.click()');
}
async function visit(path) {
  await b.send('Page.navigate',{url:base+path});
  await wait('location.pathname==='+JSON.stringify(path.split("?")[0])+' && document.readyState==="complete"');
}
try {
  for(let i=0;i<60;i++){
    if(await fetch(base+'/checkout').catch(()=>null)) break;
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  b.on('Fetch.requestPaused',async ({requestId,request})=>{
    const url=new URL(request.url);
    const path=url.pathname;
    requests.add(path);
    const js=url.hostname==='checkout.razorpay.com';
    let status=200, data={data:[],items:[]};
    if(path==='/api/auth/me') data={user};
    if(path==='/api/users/addresses') data={addresses:[address,work]};
    if(path==='/api/users/cart'){
      if(verifies>=3) refreshed=true;
      data=empty||refreshed?{items:[],itemCount:0,subtotalPaise:0,currency:'INR'}:cart;
    }
    if(path==='/api/checkout/preview') {
      data=JSON.parse(request.postData).addressId===work.id
        ? {...preview,address:work,addressId:work.id,shippingPaise:10000,totalPaise:159900}
        : preview;
    }
    if(path==='/api/payments/razorpay/release') {
      releases++;
      data={released:true};
    }
    if(path==='/api/payments/razorpay/order'){
      paidSelections.push(JSON.parse(request.postData).cartItemIds);
      if(reserved) {
        status=409;
        data={code:'STOCK_RESERVED',error:'The requested quantity is temporarily reserved. Please try again in a few minutes.'};
      } else {
        creates++;
        data={keyId:'rzp_test_example',amount:149900,orderId:'order_example',currency:'INR',mode:'test',reservationSeconds:300};
      }
    }
    if(path==='/api/payments/razorpay/verify'){
      verifies++;
      if(verifies===1) return b.send('Fetch.failRequest',{requestId,errorReason:'ConnectionReset'});
      status=verifies===2?202:200;
      data=status===202?{state:'awaiting_capture'}:{state:'paid',order};
    }
    if(path==='/api/orders'){
      if(request.method==='POST') legacy++;
      data={orders:[order]};
    }
    if(path.endsWith('/cancel')) Object.assign(order,{fulfillmentStatus:'Cancelled',refund:{status:'Pending',amountPaise:149900,simulated:true}});
    if(path.startsWith('/api/orders/')) data={order};
    await b.send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:js?'application/javascript':'application/json'}],body:Buffer.from(js?script:JSON.stringify(data)).toString('base64')});
  });
  await b.send('Fetch.enable',{patterns:[{urlPattern:'*/api/*'},{urlPattern:'https://checkout.razorpay.com/*'}]});
  await b.viewport(390,844);
  await visit('/checkout?source=bag&items='+id);
  await wait(button('Pay '));
  await b.evaluate('document.querySelector("main button[aria-haspopup=dialog]").click()');
  await b.evaluate('document.querySelectorAll("input[name=checkout-address]")[1].click()');
  await wait("document.querySelector('main').innerText.replaceAll(',', '').includes('1599')");
  await b.evaluate('document.querySelector("main button[aria-haspopup=dialog]").click()');
  await b.evaluate('document.querySelectorAll("input[name=checkout-address]")[0].click()');
  await wait(button('Pay '));
  for(const [width,height] of [[320,568],[375,667],[768,1024],[1280,800]]){
    await b.viewport(width,height);
    assert.ok(await b.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'Checkout width '+width);
  }
  await b.viewport(375,667);
  assert.equal(creates,0);
  await click('Pay ');
  await wait("document.body.innerText.includes('temporarily reserved')");
  assert.equal(await b.evaluate('window.opens || 0'),0);
  reserved=false;
  await b.evaluate(`{const btn=${button('Pay ')};btn.click();btn.click()}`);
  await wait('window.opens===1');
  assert.equal(creates,1);
  assert.equal(await b.evaluate('qa.timeout'),300);
  await b.evaluate('qa.modal.ondismiss()');
  await click('Pay ');
  await wait('window.opens===2');
  await b.evaluate("failed({});qa.modal.ondismiss()");
  await wait("document.body.innerText.includes('Payment could not')");
  await click('Pay ');
  await wait('window.opens===3');
  await b.evaluate(`{const result={razorpay_payment_id:'pay_example',razorpay_order_id:'order_example',razorpay_signature:'b'.repeat(64)};qa.handler(result);qa.handler(result);qa.modal.ondismiss()}`);
  await wait("document.body.innerText.includes('Verifying Payment')");
  await wait("document.body.innerText.includes('Payment Successful')");
  assert.equal(verifies,3);
  assert.equal(releases,2);
  assert.deepEqual(paidSelections,[[id],[id],[id],[id]]);
  assert.equal(creates,3);
  assert.equal(await b.evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  await b.viewport(1280,900);
  await visit('/account/orders');
  await wait("document.body.innerText.includes('LA-TEST')");
  assert.ok(refreshed);
  order.address = {...address, addressLine1:'Street'.repeat(20)};
  await visit('/account/orders/'+id);
  await wait('document.querySelector(".order-address")?.textContent.includes("Street".repeat(20))');
  for (const width of [320, 375, 1280]) {
    await b.viewport(width,900);
    assert.ok(await b.evaluate(`(() => {
      const address = document.querySelector('.order-address');
      return address.scrollWidth <= address.clientWidth &&
        address.parentElement.scrollWidth <= address.parentElement.clientWidth;
    })()`), 'Delivery address should wrap at '+width+'px');
  }
  await click('Cancel order');
  await b.evaluate("document.querySelector('textarea[name=reason]').value='Test only'");
  await click('Confirm cancellation');
  await wait("document.body.innerText.includes('Refund status: Processing')");
  assert.equal(order.fulfillmentStatus,'Cancelled');
  order.refund.status='Refunded';
  await click('Refresh refund status');
  await wait("document.body.innerText.includes('Refund status: Refunded')");
  refreshed=false;
  verifies=0;
  empty=true;
  await visit('/checkout?source=bag');
  await wait("document.body.innerText.includes('Your cart is empty')");
  empty=false;
  cart.items[0].needsAttention=true;
  await visit('/checkout?source=bag');
  await wait("document.body.innerText.includes('insufficient stock')");
  cart.items[0].needsAttention=false;
  user.emailVerified=false;
  await visit('/checkout?source=bag');
  await wait("document.querySelector('main button[aria-haspopup=dialog]') && /verify/i.test(document.body.innerText)");
  assert.equal(await b.evaluate('Boolean('+button('Pay ')+')'),false);
  assert.equal(creates,3);
  assert.equal(legacy,0);
  order.fulfillmentStatus='Delivered';
  order.items=[{...cart.items[0],canReview:true}];
  await visit('/account/orders/'+id);
  await click('Write a Review');
  for(const [width,height] of [[320,568],[375,667],[768,1024],[1280,800]]){
    await b.viewport(width,height);
    assert.ok(await b.evaluate(`(() => {
      const d=document.querySelector('dialog[open]');
      const submit=d.querySelector('button[type=submit]');
      submit.scrollIntoView({block:'end',behavior:'instant'});
      return d.scrollWidth<=d.clientWidth && d.getBoundingClientRect().bottom<=innerHeight &&
        submit.getBoundingClientRect().bottom<=innerHeight && d.querySelector('button').getBoundingClientRect().top>=0;
    })()`), 'Review form width '+width);
  }
  console.log('Checkout, retry, duplicate callbacks, delayed capture, cart refresh, orders and cancellation passed');
} catch(error) {
  console.error([...requests],await b.evaluate('document.body.innerText.slice(0,650)'));
  throw error;
} finally {
  server?.kill();
  await b.close();
}
