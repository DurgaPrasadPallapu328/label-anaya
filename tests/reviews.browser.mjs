import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';

const base = 'http://localhost:3000';
const {data:[product]} = await (await fetch(base+'/api/products')).json();
const b = await launchBrowser();
let count = 7;
try {
  b.on('Fetch.requestPaused',async ({requestId,request})=>{
    const query = new URL(request.url).searchParams;
    const limit = Number(query.get('limit'));
    const page = Number(query.get('page'));
    let reviews = Array.from({length:count},(_,i)=>({
      id:String(i),customerName:'Reviewer '+i,comment:'Review text',createdAt:'2026-12-01',
      rating:i%2?5:4,verifiedPurchase:true,
      images:Array.from({length:i===0?1:i===1?5:0},(_,n)=>({id:String(n),url:product.image})),
    }));
    if(query.has('rating')) reviews=reviews.filter(r=>r.rating===Number(query.get('rating')));
    if(query.has('withPhotos')) reviews=reviews.filter(r=>r.images.length);
    if(query.get('sort')==='highest') reviews.sort((a,b)=>b.rating-a.rating);
    const data={reviews:reviews.slice((page-1)*limit,page*limit),
      summary:{reviewCount:count,averageRating:count?4.5:null,breakdown:{4:Math.ceil(count/2),5:Math.floor(count/2)}},
      pagination:{page,total:reviews.length,totalPages:Math.ceil(reviews.length/limit)}};
    await b.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(data)).toString('base64')}).catch(error=>{
      if(!error.message.includes('Invalid InterceptionId')) throw error; // Aborted request during remount.
    });
  });
  await b.send('Fetch.enable',{patterns:[{urlPattern:'*/api/products/*/reviews*'}]});
  const visit=()=>b.send('Page.navigate',{url:base+'/products/'+product.slug});
  await visit();
  await b.waitFor('document.querySelector("#reviews button[aria-haspopup=dialog]")');
  const click=selector=>b.evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  for(const width of [1280,768,375,320]){
    await b.viewport(width,width===375?667:800);
    assert.equal(await b.evaluate(`(() => {
      const section=document.querySelector('#reviews');
      const summary=section.querySelector('aside').getBoundingClientRect();
      const card=section.querySelector('article').getBoundingClientRect();
      const second=section.querySelectorAll('article')[1];
      const photo=second.querySelector('img').getBoundingClientRect();
      const text=second.firstElementChild.getBoundingClientRect();
      if(second.querySelectorAll('button > img').length!==2 || !second.innerText.includes('+3')) return false;
      if(innerWidth>1000){
        if(summary.top!==card.top || Math.abs(summary.bottom-second.getBoundingClientRect().bottom)>1 || photo.left<text.right) return false;
      } else if(innerWidth>=640 ? photo.left<text.right : photo.top<text.bottom) return false;
      return section.querySelectorAll('article').length===2 && section.scrollWidth<=section.clientWidth &&
        (innerWidth>1000 ? summary.left>=card.right : summary.bottom<=card.top);
    })()`),true);
    const y=await b.evaluate('document.querySelector("#reviews").scrollIntoView({behavior:"instant"});scrollY');
    await click('#reviews button[aria-haspopup=dialog]');
    await b.waitFor('document.querySelectorAll("#reviews dialog[open] article").length===5');
    assert.equal(await b.evaluate(`(() => {
      const d=document.querySelector('#reviews dialog[open]');
      return d.scrollWidth<=d.clientWidth && (innerWidth>=640 ? d.clientWidth<innerWidth : d.clientWidth===innerWidth);
    })()`),true);
    await click('#reviews dialog[open] article:nth-child(2) button:nth-child(2)');
    await b.waitFor('document.querySelector("article dialog[open]")?.innerText.includes("Photo 2 of 5")');
    assert.ok(await b.evaluate(`(() => {
      const d=document.querySelector("article dialog[open]");
      return d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight && d.getBoundingClientRect().bottom<=innerHeight;
    })()`));
    await b.evaluate('document.querySelector("article dialog[open] button:last-child:not([aria-label])").click()');
    await b.waitFor('document.querySelector("article dialog[open]").innerText.includes("Photo 3 of 5")');
    await click('article dialog[open] button');
    await b.evaluate('[...document.querySelectorAll("#reviews dialog[open] button")].find(x=>x.textContent==="Next" && !x.closest("article")).click()');
    await b.waitFor('document.querySelector("#reviews dialog[open]").innerText.includes("Reviewer 6")');
    await b.evaluate('var sort=document.querySelector("#reviews select:last-of-type");sort.value="highest";sort.dispatchEvent(new Event("change",{bubbles:true}))');
    await b.waitFor('document.querySelector("#reviews dialog[open] article strong")?.textContent==="Reviewer 1"');
    await b.evaluate('var rating=document.querySelector("#reviews select");rating.value="4";rating.dispatchEvent(new Event("change",{bubbles:true}))');
    await b.waitFor('document.querySelectorAll("#reviews dialog[open] article").length===4');
    await click('#reviews input[type=checkbox]');
    await b.waitFor('document.querySelectorAll("#reviews dialog[open] article").length===1');
    await click('#reviews dialog[open] button');
    await b.waitFor('!document.querySelector("#reviews dialog[open]") && document.querySelectorAll("#reviews article").length===2');
    assert.equal(await b.evaluate('scrollY'),y);
  }
  for(count of [2,1,0]){
    await b.send("Page.navigate",{url:"about:blank"});
    await b.waitFor('location.href==="about:blank"');
    await visit();
    await b.waitFor(count?'document.querySelectorAll("#reviews article").length==='+count:'document.body?.innerText.includes("No reviews yet")');
    assert.equal(await b.evaluate('document.querySelectorAll("#reviews button[aria-haspopup=dialog]").length'),0);
  }
  console.log('Review layouts, popup, paging, sort, photos filter, scroll restoration and preview thresholds passed');
} finally { await b.close(); }
