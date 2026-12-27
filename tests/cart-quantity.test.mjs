import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import React from 'react';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { cartActions, useCart } = require('../lib/cart/store.ts');
const { cartService } = require('../lib/cart/service.ts');

function bag(a=1,b=1) {
  const items=[a,b].map((quantity,index)=>({
    id:String(index),quantity,lineTotalPaise:quantity*100,needsAttention:false,
    product:{productId:String(index),name:'Dress',currency:'INR',unitPriceMinor:100,
      availability:{status:'available',maxQuantity:6}},
  }));
  return {items,itemCount:a+b,subtotalPaise:100*(a+b),currency:'INR'};
}

test('quantity edits update totals immediately, coalesce taps and isolate stale responses',async t=>{
  globalThis.window={localStorage:{getItem:()=>null}};
  t.after(()=>{delete globalThis.window;});
  t.mock.method(React,'useSyncExternalStore',(_subscribe,snapshot)=>snapshot());
  t.mock.method(globalThis,'fetch',async()=>Response.json({success:false}));
  t.mock.method(cartService,'fetchCart',async()=>bag());
  const first=Promise.withResolvers();
  const started=Promise.withResolvers();
  const calls=[];
  t.mock.method(cartService,'updateQuantity',async(id,value)=>{
    calls.push([id,value]);
    if(calls.length===1){started.resolve();return first.promise;}
    if(id==='1')return bag(4,value);
    if(value===5)throw new Error('Stock changed');
    return bag(value);
  });
  await cartActions.setAccount('first');
  const initial=cartActions.setQuantity('0',2);
  cartActions.setQuantity('0',3);
  assert.equal(useCart().itemCount,4);
  assert.equal(useCart().subtotalPaise,400);
  assert.equal(useCart().pending,true);
  assert.deepEqual(calls,[]);
  await started.promise;
  assert.deepEqual(calls,[['0',3]]);
  const newer=cartActions.setQuantity('0',4);
  const other=cartActions.setQuantity('1',2);
  first.resolve(bag(3));
  await initial;
  assert.deepEqual(useCart().items.map(i=>i.quantity),[4,2]);
  assert.equal(useCart().subtotalPaise,600);
  cartActions.flushQuantities();
  await Promise.all([newer,other]);
  assert.equal(useCart().pending,false);
  assert.deepEqual(calls,[['0',3],['0',4],['1',2]]);
  cartActions.setQuantity('0',3);
  const reverted=cartActions.setQuantity('0',4);
  cartActions.flushQuantities();
  await reverted;
  assert.equal(calls.length,3);
  const rejected=cartActions.setQuantity('0',5);
  cartActions.flushQuantities();
  await assert.rejects(rejected,/Stock changed/);
  assert.equal(useCart().items[0].quantity,4);
  assert.equal(useCart().error,'Stock changed');
  assert.equal(useCart().pending,false);
  const abandoned=cartActions.setQuantity('0',2);
  await cartActions.setAccount('second');
  await abandoned;
  assert.equal(calls.length,4);
  assert.equal(useCart().itemCount,2);
});

test('guest reductions persist, update totals and never increase after restocking',async t=>{
  let saved;
  globalThis.window={localStorage:{getItem:()=>saved,setItem:(_,value)=>{saved=value;}}};
  t.after(()=>{delete globalThis.window;});
  t.mock.method(React,'useSyncExternalStore',(_subscribe,snapshot)=>snapshot());
  const readSnapshot = useCart; // useSyncExternalStore is mocked above.
  let stock=10;
  t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,data:[{
    id:'dress',name:'Dress',price:100,sizes:[{variantId:'m',size:'M',enabled:stock>0,maxQuantity:stock}],
  }]}));
  await cartActions.setAccount(null);
  await cartActions.addItem({productId:'dress',variantId:'m',name:'Dress',unitPriceMinor:10000,currency:'INR'},10);
  for(const [available,expected] of [[7,7],[3,3],[1,1],[0,1],[15,1]]){
    stock=available;
    await cartActions.refreshCatalog();
    assert.equal(readSnapshot().itemCount,expected);
    assert.equal(readSnapshot().subtotalPaise,expected*10000);
    assert.equal(JSON.parse(saved).items[0].quantity,expected);
    assert.equal(readSnapshot().items[0].product.availability.maxQuantity,available);
  }
});

test('stock labels use the actual count and hide unknown or sold-out counts',()=>{
  const {StockMessage}=require('../components/shop/stock-message.tsx');
  const {renderToStaticMarkup}=require('react-dom/server');
  const label=stock=>renderToStaticMarkup(React.createElement(StockMessage,{stock,size:'M'}));
  for(const n of [0,null,undefined])assert.equal(label(n),'');
  for(const n of [1,5])assert.match(label(n),/text-red-800.*Hurry! Only .* left for size M/);
  for(const n of [6,10])assert.match(label(n),/text-amber-800.*Only .* left in stock/);
  assert.match(label(11),/text-green-800.*11 in stock/);
});

test('sync only when stock is positive and below the saved quantity',async t=>{
  const calls=[];
  let current=bag(1);
  current.items[0].needsAttention=true;
  t.mock.method(globalThis,'fetch',async(path)=>{
    calls.push(path);
    return Response.json(path.endsWith('/sync')?bag(6):current);
  });
  await cartService.fetchCart();
  current.items[0].product.availability.maxQuantity=0;
  await cartService.fetchCart();
  current=bag(10);
  assert.equal((await cartService.fetchCart()).items[0].quantity,6);
  assert.deepEqual(calls,['/api/users/cart','/api/users/cart','/api/users/cart','/api/users/cart/sync']);
});
