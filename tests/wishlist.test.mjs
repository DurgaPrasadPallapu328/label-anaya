import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { rememberRegistration } = require('../lib/guest-transfer.ts');
const { connectWishlist, toggleWishlist, clearWishlist, fetchWishlist, wishlistSnapshot: read } = require('../lib/wishlist.ts');
const key = 'label-anaya:wishlist:v1';
const data = new Map();
Object.defineProperty(globalThis, 'localStorage', {value: {
  getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k)
}});
test('guest persistence, removal and clear use unique product IDs', async () => {
  const id = randomUUID();
  await connectWishlist('guest');
  await toggleWishlist(id);
  await connectWishlist('');
  await connectWishlist('guest');
  assert.deepEqual(Array.from(read().ids), [id]);
  await toggleWishlist(id);
  assert.equal(read().ids.size, 0);
  await toggleWishlist(id);
  await clearWishlist();
  assert.equal(data.has(key), false);
});
test('registration imports favourites in batches and retries only unfinished IDs', async t => {
  const ids = Array.from({length:501}, () => randomUUID());
  const existing = randomUUID();
  data.set(key, JSON.stringify([...ids, ids[0]]));
  rememberRegistration('a');
  const batches = [];
  t.mock.method(globalThis,'fetch', async (url, init) => {
    if (url.endsWith('/merge')) {
      const batch = JSON.parse(init.body).productIds;
      batches.push(batch.length);
      if (batches.length === 2) throw Error();
      return Response.json({addedCount:batch.length, skippedProductIds:[]});
    }
    return Response.json({productIds:read().owner === 'a' ? [existing,...ids.slice(0,batches.length === 2 ? 500 : 501)] : [],items:[]});
  });
  await connectWishlist('a');
  assert.deepEqual(JSON.parse(data.get(key)), [ids[500]]);
  assert.ok(read().error);
  await fetchWishlist();
  assert.equal(read().ids.size,502);
  assert.deepEqual(batches,[500,1,1]);
  assert.equal(data.has(key),false);
});
test('existing accounts keep only server favourites and logout starts empty', async t => {
  const existing = randomUUID();
  const methods = [];
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    methods.push(init.method);
    return Response.json({ productIds: read().owner === 'returning' ? [existing] : [], items: [] });
  });
  await connectWishlist('guest');
  await toggleWishlist(randomUUID());
  await connectWishlist('returning');
  assert.deepEqual([...read().ids], [existing]);
  assert.equal(data.has(key), false);
  data.set(key, JSON.stringify([randomUUID()]));
  await connectWishlist('guest');
  assert.equal(read().ids.size, 0);
  assert.equal(data.has(key), false);
  await toggleWishlist(randomUUID());
  rememberRegistration('different');
  await connectWishlist('empty');
  assert.equal(read().ids.size, 0);
  await connectWishlist('different');
  assert.deepEqual(methods, ['GET', 'GET', 'GET']);
});
test('wishlist feedback starts before a slow save, with rollback on failure and no replay on confirmation or removal', async t => {
  const id = randomUUID();
  const feedback = t.mock.fn();
  let saved = false;
  const pending = Promise.withResolvers();
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    if (init.method === 'GET') return Response.json({ productIds: saved ? [id] : [], items: [] });
    if (++attempts === 1) return pending.promise;
    saved = init.method === 'POST';
    return saved ? Response.json({ productId: id, added: true }) : new Response(null, { status: 204 });
  });
  await connectWishlist('feedback');
  const saving = toggleWishlist(id, feedback);
  assert.equal(feedback.mock.callCount(), 1);
  assert.ok(read().busy && read().ids.has(id));
  pending.resolve(new Response(null, { status: 503 }));
  await saving;
  assert.ok(!read().ids.has(id) && read().error);
  await Promise.all([toggleWishlist(id, feedback), toggleWishlist(id, feedback)]);
  assert.equal(feedback.mock.callCount(), 2);
  await toggleWishlist(id, feedback);
  assert.equal(feedback.mock.callCount(), 2);
});
test('duplicate saves succeed, network failures roll back and 204 deletes require no JSON', async t => {
  const id = randomUUID();
  let saves = 0;
  t.mock.method(globalThis,'fetch',async (url,init) => {
    if (init.method === 'GET') return Response.json({productIds:saves ? [id] : [],items:[]});
    if (init.method === 'POST') {
      saves++;
      assert.deepEqual(JSON.parse(init.body),{productId:id});
      return Response.json({productId:id,added:false});
    }
    if (saves === 1) throw Error();
    return new Response(null,{status:204});
  });
  await connectWishlist('c');
  const feedback = t.mock.fn();
  await Promise.all([toggleWishlist(id,feedback),toggleWishlist(id,feedback)]);
  assert.equal(feedback.mock.callCount(),1);
  assert.equal(saves,1);
  await toggleWishlist(id);
  assert.ok(read().ids.has(id) && read().error);
  saves++;
  await toggleWishlist(id);
  assert.equal(read().ids.size,0);
  await fetchWishlist();
  await clearWishlist();
  assert.equal(read().ids.size,0);
  assert.equal(data.has(key),false);
});
test('stale responses are ignored and active 401 expires the session', async t => {
  const started = Promise.withResolvers();
  const response = Promise.withResolvers();
  globalThis.window = new EventTarget();
  let expired = false;
  window.addEventListener('label-anaya:session-expired',()=>{expired=true;});
  t.mock.method(globalThis,'fetch', async () => { started.resolve(); return response.promise; });
  const loading = connectWishlist('d');
  await started.promise;
  await connectWishlist('guest');
  response.resolve(new Response(null,{status:401}));
  await loading;
  assert.equal(expired,false);
  await connectWishlist('e');
  assert.equal(expired,true);
});
test('wishlist proxy forwards bearer auth, strips account fields and handles empty deletes', async t => {
  const route = require('../app/api/users/wishlist/[[...parts]]/route.ts');
  const id = randomUUID();
  const token = 'f'.repeat(64);
  const calls = [];
  t.mock.method(globalThis,'fetch', async (url, init) => {
    calls.push({url, ...init});
    return init.method === 'DELETE' ? new Response(null,{status:204}) : Response.json({productId:id,added:true},{status:201});
  });
  function send(method, parts, body) {
    const origin = 'http://localhost:3000';
    return route[method](new Request(origin + '/api/users/wishlist', {
      method, headers:{origin, cookie:'label-anaya-session='+token,'content-type':'application/json'},
      body:JSON.stringify(body)
    }), {params:Promise.resolve({parts})});
  }
  assert.equal((await send('POST',[],{productId:id,userId:randomUUID()})).status,201);
  assert.deepEqual(JSON.parse(calls[0].body),{productId:id});
  assert.equal(calls[0].headers.Authorization,'Bearer '+token);
  assert.equal((await send('DELETE',[id])).status,204);
  assert.ok(calls[1].url.endsWith('/api/users/wishlist/'+id));
  assert.equal((await send('DELETE',[])).status,204);
  assert.equal((await send('POST',['merge'],{productIds:Array(501).fill(id)})).status,400);
  assert.equal(calls.length,3);
});
test('account transfers are idempotent, owner scoped and report failed writes', async t => {
  const { setWishlistSaved } = require('../lib/wishlist.ts');
  const id = randomUUID();
  const owner = 'transfer-test';
  let saved = false;
  let fail = true;
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.method === 'GET') return Response.json({ productIds: saved ? [id] : [], items: [] });
    writes.push(init.method);
    if (fail) return new Response(null, { status: 503 });
    saved = init.method === 'POST';
    return saved ? Response.json({ added: true, productId: id }) : new Response(null, { status: 204 });
  });
  await connectWishlist(owner);
  assert.equal(await setWishlistSaved(id, true, 'other'), false);
  assert.equal(await setWishlistSaved(id, true, owner), false);
  assert.equal(read().ids.has(id), false);
  fail = false;
  assert.equal(await setWishlistSaved(id, true, owner), true);
  assert.equal(await setWishlistSaved(id, true, owner), true);
  fail = true;
  assert.equal(await setWishlistSaved(id, false, owner), false);
  assert.equal(read().ids.has(id), true);
  fail = false;
  assert.equal(await setWishlistSaved(id, false, owner), true);
  assert.equal(await setWishlistSaved(id, false, owner), true);
  assert.deepEqual(writes, ['POST', 'POST', 'DELETE', 'DELETE']);
});
