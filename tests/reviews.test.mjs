import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
require("./helpers/load-typescript.cjs");
const { handleReviews } = require("../lib/reviews/proxy.ts");
const { reviewValidation } = require("../lib/reviews/client.ts");
const { parseOrder } = require("../lib/checkout/service.ts");
const id = "550e8400-e29b-41d4-a716-446655440000";
const origin = "http://localhost:3000";
const token = "a".repeat(64);
const headers = { origin, cookie: "label-anaya-session=" + token };
const empty = () => Response.json({ reviews: [], pagination: { totalPages: 0 } });

test("product reviews allow guests and cannot request pending reviews", async () => {
  const res = await handleReviews(new Request(origin + "/?rating=5&withPhotos=true"), { product:id }, async (url, init) => {
    assert.equal(init.headers.has("authorization"),false);
    assert.ok(url.endsWith("/products/" + id + "/reviews?rating=5&withPhotos=true"));
    return empty();
  });
  assert.equal(res.status,200);
  assert.equal((await handleReviews(new Request(origin + "/?status=pending"),{product:id})).status,400);
  assert.equal((await handleReviews(new Request(origin),"mine")).status,401);
  assert.equal((await handleReviews(new Request(origin,{headers}),"mine",async (url,init) => {
    assert.equal(init.headers.get("authorization"),"Bearer " + token);
    assert.ok(url.endsWith("/users/reviews"));
    return empty();
  })).status,200);
});

test("personalized reads use the session cookie and keep the backend order, ownership and public summary", async () => {
  const payload = {
    reviews: [{ id:"second",isMine:true },{ id:"first",isMine:true },{ id:"public",isMine:false }],
    summary:{averageRating:4,reviewCount:1,breakdown:{4:1}}, pagination:{total:3,totalPages:1},
  };
  const res = await handleReviews(new Request(origin,{headers}),{product:id},async (_,init) => {
    assert.equal(init.headers.get("authorization"),"Bearer " + token);
    assert.equal(init.cache,"no-store");
    return Response.json(payload);
  });
  assert.equal(res.headers.get("cache-control"),"private, no-store");
  assert.equal(res.headers.get("vary"),"Cookie");
  assert.deepEqual(await res.json(),payload);
});

test("an invalid cookie allows only public reads", async () => {
  const bad = {origin,cookie:"label-anaya-session=invalid"};
  const res = await handleReviews(new Request(origin,{headers:bad}),{product:id},async (_,init) => {
    assert.equal(init.headers.has("authorization"),false);
    return empty();
  });
  assert.equal(res.status,200);
  for (const scope of ["mine","upload",{product:id}]) {
    const request = new Request(origin,{headers:bad,method:scope === "mine" ? "GET" : "POST"});
    assert.equal((await handleReviews(request,scope)).status,401);
  }
});

test("review submission forwards authenticated item and blocks moderation fields and cross-origin writes",async () => {
  const body = {orderItemId:id,rating:4,comment:"A very comfortable fit.",fit:"perfect",imageIds:[]};
  const send = (payload,source=origin) => handleReviews(new Request(origin,{ method:"POST",headers:{...headers,origin:source},body:JSON.stringify(payload) }),{product:id},async (url,init) => {
    assert.ok(url.endsWith("/products/" + id + "/reviews"));
    assert.equal(init.headers.get("authorization"),"Bearer " + token);
    assert.deepEqual(JSON.parse(init.body),body);
    return Response.json({ review:{id} },{status:201});
  });
  assert.equal((await send(body)).status,201);
  assert.equal((await send({...body,status:"approved"})).status,400);
  assert.equal((await send(body,"https://other.invalid")).status,403);
});

test("photo upload uses multipart image and enforces type and size",async () => {
  const send = (type,size) => {
    const body = new FormData();
    body.set("image",new Blob([new Uint8Array(size)],{type}),"photo");
    return handleReviews(new Request(origin,{method:"POST",headers,body}),"upload",async (url,init) => {
      assert.ok(url.endsWith("/users/reviews/images"));
      assert.equal(init.body.get("image").type,"image/png");
      assert.equal(init.headers.get("authorization"),"Bearer " + token);
      return Response.json({image:{id}},{status:201});
    });
  };
  assert.equal((await send("image/png",8)).status,201);
  assert.equal((await send("text/plain",8)).status,400);
  assert.equal((await send("image/jpeg",5242881)).status,400);
});

test("review validation and order eligibility respect backend limits and existing reviews",() => {
  assert.equal(reviewValidation(5,"1234567890",""),"");
  assert.ok(reviewValidation(0,"1234567890",""));
  assert.ok(reviewValidation(2,"  short  ",""));
  assert.ok(reviewValidation(5,"a".repeat(2001),""));
  assert.ok(reviewValidation(4,"1234567890","a".repeat(101)));
  const item = {id,productId:"product",canReview:true};
  const {items} = parseOrder({id,orderNumber:"order",items:[item,{...item,hasReviewed:true,reviewStatus:"pending"}]});
  assert.equal(items[0].canReview,true);
  assert.equal(items[0].productId,"product");
  assert.equal(items[1].canReview,false);
  assert.equal(items[1].reviewStatus,"pending");
});
