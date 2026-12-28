import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';

const base = 'http://localhost:3000';
const products = (await (await fetch(base+'/api/products')).json()).data;
const selected = products.find(p => (!process.env.TEST_PRODUCT_SLUG || p.slug === process.env.TEST_PRODUCT_SLUG) && p.available !== false && p.sizes?.some(s => s.enabled && s.maxQuantity >= 2));
const variant = selected.sizes.find(s => s.enabled && s.maxQuantity >= 2);
const id = '22222222-2222-4222-8222-222222222222';
const user = { id, firstName:'Test', lastName:'Customer', email:'test@example.invalid', role:'customer', status:'active', emailVerified:true };
const address = { id,addressType:'home',recipientName:'Test Customer',phone:'+919876543210',addressLine1:'Test Street',city:'Hyderabad',state:'Telangana',postalCode:'500001',country:'IN',isDefault:true };
const bagItems = ['Bag dress','Bag kurti','Bag saree','Bag top','Bag jeans','Bag skirt'].map((name,i)=>({id:crypto.randomUUID(),quantity:1,lineTotalPaise:10000,product:{name,productId:'bag-'+i,unitPriceMinor:10000,currency:'INR',availability:{status:'available',maxQuantity:4}}}));
const bag = {items:bagItems,itemCount:bagItems.length,subtotalPaise:bagItems.length*10000,currency:'INR'};
const b = await launchBrowser();
const previews=[], writes=[];
let slowSave=false;
const wait = expr => b.waitFor(expr,20000);
const click = async selector => {
  const el='document.querySelector('+JSON.stringify(selector)+')';
  await wait(el+' && !'+el+'.disabled');
  await b.evaluate(el+'.click()');
};
const visit = path => b.send('Page.navigate',{url:base+path});
try {
  b.on('Fetch.requestPaused',async ({requestId,request})=>{
    const path=new URL(request.url).pathname;
    let data={data:[],items:[],reviews:[],pagination:{totalPages:0}};
    if(path==='/api/auth/me') data={user};
    if(path==='/api/products') data={success:true,data:products};
    if(path.startsWith('/api/users/cart')){
      if(request.method!=='GET') writes.push(path);
      if(request.method==='PATCH'||path.endsWith('/sync')) {
        const sync=path.endsWith('/sync');
        const quantity=sync?bagItems[0].product.availability.maxQuantity:JSON.parse(request.postData).quantity;
        if(sync) bagItems[0].adjustedFrom=bagItems[0].quantity;
        if(slowSave) await new Promise(resolve=>setTimeout(resolve,800));
        bagItems[0].quantity=quantity;
        bag.itemCount=bagItems.reduce((n,item)=>n+item.quantity,0);
        bag.subtotalPaise=bag.itemCount*10000;
        bagItems[0].needsAttention=false;
      }
      data=bag;
    }
    if(path==='/api/users/addresses') data={addresses:[address]};
    if(path==='/api/checkout/preview'){
      const {buyNow,cartItemIds}=JSON.parse(request.postData);
      previews.push(buyNow ?? cartItemIds);
      const items=buyNow?[{id:buyNow.requestId,quantity:buyNow.quantity,product:{...buyNow,name:selected.name,size:variant.size,unitPriceMinor:10000}}]:bagItems.filter(item=>cartItemIds.includes(item.id));
      const itemCount=buyNow?.quantity ?? items.length;
      data={...bag,items,itemCount,subtotalPaise:itemCount*10000,address,addressId:id,previewId:'a'.repeat(64),shippingPaise:0,discountPaise:0,totalPaise:itemCount*10000};
    }
    await b.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(data)).toString('base64')}).catch(error=>{
      // Navigation can cancel an intercepted request before the fixture responds.
      if(!error.message.includes('Invalid InterceptionId')) throw error;
    });
  });
  await b.send('Fetch.enable',{patterns:[{urlPattern:'*/api/*'}]});
  async function preview(quantity, expected=bagItems){
    if (!quantity) await wait('new URLSearchParams(location.search).get("source")==="bag" && document.querySelector("main")?.innerText.includes('+JSON.stringify(expected[0].product.name)+')');
    await wait('document.querySelector("a[href*=returnTo][href*=addresses]")');
    assert.ok(await b.evaluate('new URL(document.querySelector("a[href*=returnTo][href*=addresses]").href).searchParams.get("returnTo")===location.pathname+location.search'));
    assert.ok(await b.evaluate('document.querySelector("main").innerText.includes("Order preview") && document.querySelector("main button[aria-haspopup=dialog]") && ![...document.querySelectorAll("main button")].some(e=>e.innerText==="Next")'));
    await wait('document.querySelector("main").innerText.includes("Final total") && [...document.querySelectorAll("button")].some(e=>e.innerText.startsWith("Pay ")&&!e.disabled)');
    const text=await b.evaluate('document.querySelector("main").innerText');
    const selection=previews.at(-1);
    if(quantity){
      assert.equal(selection.productId,selected.id);
      assert.equal(selection.variantId,variant.variantId);
      assert.equal(selection.quantity,quantity);
      assert.ok(text.includes(selected.name)&&bagItems.every(item=>!text.includes(item.product.name)));
    }else{
      assert.deepEqual(selection,expected.map(item=>item.id));
      assert.ok(bagItems.every(item=>text.includes(item.product.name)===expected.includes(item)));
    }
    assert.deepEqual(writes,[]);
    assert.equal(await b.evaluate('document.querySelector("[data-cart-badge]").textContent'),String(bagItems.length));
    console.log('Passed',quantity?'Buy Now quantity '+quantity:'bag checkout');
  }
  await visit('/products/'+selected.slug);
  await wait('document.querySelector("[data-cart-badge]")');
  const quantityInput = 'document.querySelector("input[name=quantity]")';
  assert.equal(await b.evaluate(quantityInput+'.value'),'1');
  assert.equal(await b.evaluate(quantityInput+'.disabled'),true);
  assert.equal(await b.evaluate('document.querySelectorAll("button[aria-label$=quantity]:disabled").length'),2);
  const selectSize = async size => {
    await click('input[name=size][value="'+size+'"]');
    await wait(quantityInput+'.value==="1" && !'+quantityInput+'.disabled');
  };
  await selectSize(variant.size);
  const typeQuantity = value => b.evaluate(`(() => {
    const input=${quantityInput};
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
    input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await typeQuantity("48");
  assert.equal(await b.evaluate(quantityInput+'.valueAsNumber'),Math.min(48,variant.maxQuantity));
  await typeQuantity("999");
  assert.ok(await b.evaluate('document.querySelector(\'button[aria-label="Increase quantity"]\').disabled'));
  const other=selected.sizes.find(s=>s.enabled && s.size!==variant.size);
  if(other){
    await selectSize(other.size);
    await selectSize(variant.size);
  }else{
    await typeQuantity('1');
  }
  console.log('Passed size-first quantity controls and stock cap');
  await click('button[aria-label="Increase quantity"]');
  await click('button[value=buy-now]');
  await preview(2);
  await visit('/shop');
  await wait('location.pathname==="/shop" && document.readyState==="complete"');
  const card='document.querySelector(\'article a[href="/products/'+selected.slug+'"]\')?.closest("article")';
  await wait(card);
  assert.equal(await b.evaluate(card+'?.querySelector("select,button[type=submit]")===null'),true);
  await b.evaluate(card+'.querySelector("a").click()');
  await wait('location.pathname==='+JSON.stringify('/products/'+selected.slug)+' && '+quantityInput);
  await selectSize(variant.size);
  await click('button[value=buy-now]');
  await preview(1);
  await click('[data-cart-flight-target]');
  await click('.cart-drawer-footer button.cart-drawer-primary');
  await preview(0);

  await b.viewport(375,850);
  await click('[data-cart-flight-target]');
  await wait('document.querySelector(".cart-drawer-selection input:enabled")');
  assert.equal(await b.evaluate('document.querySelectorAll(".cart-drawer-select-item input:checked").length'),6);
  await click('.cart-drawer-selection input');
  await wait('document.querySelector(".cart-drawer-footer button").disabled');
  for(const n of [2,4,5]) await click('.cart-drawer-item:nth-child('+n+') input');
  await wait('document.querySelector(".cart-drawer-selection span").innerText==="3 of 6 selected"');
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-selection input").indeterminate'),true);
  assert.ok(await b.evaluate('document.querySelector(".cart-drawer-total").innerText.includes("300")'));
  await click('.cart-drawer-footer button.cart-drawer-primary');
  await wait('location.search.split(",").length===3 && document.querySelector("input[name=checkout-address]")');
  await preview(0,[bagItems[1],bagItems[3],bagItems[4]]);
  console.log('Passed selective checkout and selected subtotal');

  await b.evaluate('history.back()');
  await wait('location.search.split(",").length!==3 && !document.querySelector(".cart-drawer-panel").open');
  const expectFreshBag = async () => {
    await click('[data-cart-flight-target]');
    await wait('document.querySelector(".cart-drawer-panel[open] .cart-drawer-selection input:enabled")');
    assert.equal(await b.evaluate('document.querySelectorAll(".cart-drawer-select-item input:checked").length'),6);
    assert.ok(await b.evaluate('document.querySelector(".cart-drawer-total").innerText.includes("600")'));
    await click('.cart-drawer-item input');
    await wait('document.querySelectorAll(".cart-drawer-select-item input:checked").length===5');
    await click('[aria-label="Close shopping bag"]');
    await wait('!document.querySelector(".cart-drawer-panel").open');
  };
  await expectFreshBag();
  await expectFreshBag();
  console.log('Passed fresh selection after leaving unpaid checkout and reopening the drawer');

  // Simulate the one-time return from guest sign-in with two selected products.
  const guestKeys = bagItems.slice(1,3).map(item=>JSON.stringify([item.product.productId,null]));
  await b.evaluate('sessionStorage.setItem("label-anaya:guest-checkout-selection",'+JSON.stringify(JSON.stringify(guestKeys))+')');
  await visit('/?resumeBag=1&restoreSelection=1');
  await wait('location.pathname==="/" && !location.search && document.querySelector(".cart-drawer-panel[open] .cart-drawer-selection input:enabled")');
  assert.equal(await b.evaluate('document.querySelectorAll(".cart-drawer-select-item input:checked").length'),2);
  await click('[aria-label="Close shopping bag"]');
  await wait('!document.querySelector(".cart-drawer-panel").open');
  await expectFreshBag();
  console.log('Passed one-time guest selection restoration');

  await click('[data-cart-flight-target]');
  await wait('document.querySelector(".cart-drawer-quantity button:last-child:enabled")');
  slowSave=true;
  await b.evaluate(`(async()=>{
    const group=document.querySelector('.cart-drawer-quantity');
    for(const action of ['last','last','last','first']) {
      group.querySelector('button:'+action+'-child').click();
      await new Promise(resolve=>setTimeout(resolve,30));
    }
  })()`);
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-quantity output").value'),'3');
  assert.equal(await b.evaluate('document.querySelector("[data-cart-badge]").textContent'),'8');
  assert.ok(await b.evaluate('document.querySelector(".cart-drawer-total").innerText.includes("800")'));
  assert.equal(bagItems[0].quantity,1);
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-footer button").disabled'),true);
  await wait('!document.querySelector(".cart-drawer-footer button").disabled');
  assert.equal(bagItems[0].quantity,3);
  assert.deepEqual(writes.splice(0),['/api/users/cart/items/'+bagItems[0].id]);
  slowSave=false;
  await click('[aria-label="Close shopping bag"]');
  console.log('Passed four rapid taps with one delayed save');

  // The bag kept five units, but another purchase left only two available.
  Object.assign(bagItems[0],{quantity:5,needsAttention:true});
  bagItems[0].product.availability={status:'available',stockQuantity:2,maxQuantity:2};
  await click('[data-cart-flight-target]');
  await wait('document.querySelector(".cart-drawer-item").innerText.includes("Quantity updated from 5 to 2")');
  await wait('document.querySelector(".cart-drawer-item").innerText.includes("Hurry! Only 2 left")');
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-quantity button:last-child").disabled'),true);
  await wait('!document.querySelector(".cart-drawer-footer button").disabled');
  assert.equal(bagItems[0].quantity,2);
  assert.deepEqual(writes,['/api/users/cart/sync']);
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-footer button").disabled'),false);
  console.log('Passed stock refresh and quantity correction');

  await click('[aria-label="Close shopping bag"]');
  Object.assign(bagItems[0].product,{
    productId:selected.id,name:selected.name,imageUrl:selected.image,size:'M',
    availability:{status:'unavailable',maxQuantity:0,stockQuantity:0},
  });
  await click('[data-cart-flight-target]');
  await wait('document.querySelector(".cart-drawer-sizes-link") && document.querySelector(".cart-drawer-selection input:enabled")');
  assert.equal(await b.evaluate('document.querySelectorAll(".cart-drawer-select-item input:checked").length'),5);
  assert.ok(await b.evaluate('document.querySelector("[data-unavailable] input:disabled:not(:checked)") !== null'));
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-selection input").checked'),true);
  assert.equal(await b.evaluate('document.querySelector(".cart-drawer-unavailable").textContent'),'OUT OF STOCK');
  assert.equal(await b.evaluate('document.querySelector("[data-unavailable] .cart-drawer-size").textContent'),'Size M is out of stock');
  for(const width of [320,375,1280]){
    await b.viewport(width,850);
    for (const selector of ['.cart-drawer-photo', '.cart-product-image']) {
      const style = await b.evaluate(`(() => {
        const image = getComputedStyle(document.querySelector('[data-unavailable] ${selector}'));
        return [image.filter, image.opacity];
      })()`);
      assert.deepEqual(style, ['none', '1']);
    }
    assert.ok(await b.evaluate(`(() => {
      const ribbon = document.querySelector('.cart-drawer-unavailable');
      const photo = ribbon.parentElement.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(ribbon);
      const text = range.getBoundingClientRect();
      return text.top >= photo.top && text.right <= photo.right && text.left >= photo.left &&
        text.bottom <= photo.bottom && text.y + text.height/2 < photo.y + photo.height/2 &&
        text.x + text.width/2 > photo.x + photo.width/2 &&
        new DOMMatrix(getComputedStyle(ribbon).transform).b > 0;
    })()`), 'Diagonal ribbon text fits inside the upper-right corner');
    assert.equal(await b.evaluate('document.querySelector(".cart-drawer-sizes-link").href===document.querySelector("a.cart-drawer-photo").href'),true);
    assert.equal(await b.evaluate('document.querySelector(".cart-drawer-footer button").disabled'),false);
  }
  await click('.cart-drawer-unavailable');
  await wait('location.pathname==='+JSON.stringify('/products/'+selected.slug)+' && !location.search && !document.querySelector(".cart-drawer-panel").open');
  await click('input[name=size][value="'+variant.size+'"]');
  assert.equal(await b.evaluate('document.querySelector("input[name=size]:checked").value'),variant.size);
  assert.deepEqual(writes,['/api/users/cart/sync']);
  console.log('Passed unavailable photo, size navigation and unchanged bag');
} catch(e) {
  console.log(await b.evaluate('[location.pathname,document.querySelector("main")?.innerText.slice(0,280)]'));
  throw e;
} finally { await b.close(); }
