import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';

const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');
 const file=u.pathname==='/'?'index.html':u.pathname.slice(1);
 const path=resolve(file);
 if(!path.startsWith(process.cwd()+'/')){res.writeHead(403).end();return}
 const body=await readFile(path);
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
 res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
 }catch(e){res.writeHead(404).end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
await mkdir('qa-results',{recursive:true});
const results=[];
async function check(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS',name)}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL',name,e.stack)}}
const snap=p=>p.evaluate(()=>window.RTG60.snapshot());
const settle=p=>p.waitForTimeout(150);
async function closeWelcome(p){await p.waitForTimeout(400);const name=p.locator('#rtgTeamDialog61');if(await name.isVisible()){await name.locator('#rtgTeamInput61').fill('RTG QA');await name.locator('button[type=submit]').click()}await p.waitForTimeout(800);let w=p.locator('#rtgWelcomeDismiss71');if(await w.isVisible())await w.click();await p.waitForTimeout(150);assert.equal(await p.locator('dialog[open]').count(),0,'first-run dialogs dismissed')}
async function init(w,h,mobile){let ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});const page=await ctx.newPage();page.setDefaultTimeout(8000);const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)});
 await page.route('**/*',route=>{const url=route.request().url();return url.startsWith(origin)?route.continue():route.abort()});
 await page.goto(origin,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.RTG60&&document.querySelector('#picks .cardplayer'));await closeWelcome(page);await settle(page);return {ctx,page,errors};}
async function screenshot(p,name){await p.screenshot({path:'qa-results/'+name+'.png',fullPage:false})}
async function noOverflow(p){let size=await p.evaluate(()=>({vw:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth}));assert.ok(size.doc<=size.vw+2&&size.body<=size.vw+2,JSON.stringify(size))}
async function closeInfo(p){await p.evaluate(()=>document.querySelector('#rtgInfo').close())}
try{
 const {ctx,page:p,errors}=await init(360,780,true);
 await check('mobile initial market, no duplicate budget/roster',async()=>{
  assert.equal((await snap(p)).shop.length,5);assert.equal(await p.locator('#draft>.budget').isVisible(),false);assert.equal(await p.locator('#roster').isVisible(),false);assert.equal(await p.locator('#rtgBench').isVisible(),false);assert.ok(await p.locator('#picks .hirebtn').first().isVisible());await noOverflow(p);let rects=await p.locator('#picks .cardplayer').first().locator('.cardactions').evaluate(el=>Array.from(el.querySelectorAll('button'),b=>({x:b.getBoundingClientRect().x,y:b.getBoundingClientRect().y,w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height,visible:getComputedStyle(b).display!=='none'})));assert.ok(rects.every(r=>r.visible&&r.h>=38));assert.ok(rects.every(r=>Math.abs(r.y-rects[0].y)<2));assert.ok(rects[0].x+rects[0].w<=rects[1].x&&rects[1].x+rects[1].w<=rects[2].x);await p.locator('#picks .details76').first().click();assert.ok(await p.locator('#rtgInfo').isVisible());await closeInfo(p);await screenshot(p,'01-market-360');let sizes=await p.evaluate(()=>({dock:document.querySelector('#marketDock72').getBoundingClientRect().height,nav:document.querySelector('#rtgNav68').getBoundingClientRect().height,firstCard:document.querySelector('#picks .cardplayer').getBoundingClientRect().top,viewport:innerHeight}));console.log('MARKET_LAYOUT',JSON.stringify(sizes));assert.ok(sizes.dock<sizes.viewport/2);assert.ok(sizes.firstCard<sizes.viewport-sizes.nav);
 });
 await check('RTG.GG floating opens real data center',async()=>{await p.locator('#rtgFloat65').click();assert.ok(await p.locator('#rtgInfo').isVisible());await screenshot(p,'02-data');await closeInfo(p)});
 await check('focus 2 cards / two rerolls',async()=>{await p.locator('#marketTabs79 [data-role79="2"]').click();await p.locator('#focusRoll').click();await settle(p);let s=await snap(p);assert.equal(s.shopMode,'focus');assert.equal(s.rerolls,8);assert.equal(s.shop.length,2);assert.ok(s.shop.every(x=>x.role===2));await screenshot(p,'03-focus')});
 await check('locked card retained / deep 5 cards / four rerolls',async()=>{await p.locator('#picks .lockbtn').first().click();let a=(await snap(p)).lockedKey;assert.ok(a);await p.locator('#deepRoll').click();await settle(p);let s=await snap(p);assert.equal(s.rerolls,4);assert.equal(s.shop.length,5);assert.equal(s.lockedKey,a);assert.equal(new Set(s.shop.map(x=>x.year+'|'+x.name.toLowerCase())).size,5);assert.ok(s.shop.some(x=>x.year+'|'+x.name.toLowerCase()===a));await screenshot(p,'04-deep')});
 await check('scout help and roster dialog',async()=>{await p.locator('#rollHelp67').click();assert.match(await p.locator('#scoutGuide').innerText(),/지정 포지션 2명/);await p.locator('#rollHelp67').click();await p.locator('#navAux68').click();assert.ok(await p.locator('#rtgRoster76').isVisible());await screenshot(p,'05-roster');await p.locator('#rosterClose76').click()});
 await check('free roll on hire / valid salary / fill starters',async()=>{
  let attempts=0;while((await snap(p)).roster.some(x=>!x)&&attempts++<30){let s=await snap(p);let i=await p.evaluate(()=>{let s=RTG60.snapshot();return s.shop.map((x,i)=>({x,i})).filter(({x})=>!s.roster[x.role]&&RTG60.canMode(x,'replace')).sort((a,b)=>a.x.price-b.x.price)[0]?.i??-1});
   if(i>=0){const free=s.S.free62,paid=s.rerolls;await p.locator('#picks .cardplayer').nth(i).locator('.hirebtn').click();await settle(p);let next=await snap(p);assert.equal(next.S.free62,Math.max(0,free-1));assert.equal(next.rerolls,paid);assert.equal(next.cash,52-next.roster.reduce((n,x)=>n+(x?.price||0),0));}
   else if(s.S.free62>0)await p.locator('#freeRoll62').click();else if(s.rerolls>0)await p.locator('#reroll').click();else {await p.evaluate(()=>{void window.autoRecruit62()});await p.locator('#rtgConfirmOk73').click();await settle(p);break}
  }
  let s=await snap(p);assert.ok(s.roster.every(Boolean));assert.ok(await p.evaluate(()=>{let s=RTG60.snapshot();return RTG60.validSquad(s.roster,s.S.bench)}));await screenshot(p,'06-filled');
 });
 await check('sixth man scouting and sale refund',async()=>{
  let s=await snap(p);let r=await p.evaluate(()=>{let s=RTG60.snapshot();return s.roster.findIndex((x,i)=>RTG60.squadBudget(i)>=5)});
  assert.ok(r>=0,'no eligible bench in test roster')
  await p.locator('#navAux68').click();await p.locator('#rtgRoster76 .benchTabs79 button').nth(r).click();await settle(p);
  s=await snap(p);assert.equal(s.shopMode,'bench');let i=await p.evaluate(()=>RTG60.snapshot().shop.findIndex(x=>RTG60.canMode(x,'bench')));assert.ok(i>=0);
  await p.locator('#picks .cardplayer').nth(i).locator('.hirebtn').click();await p.locator('#rtgRecruit button[onclick*="\'bench\'"]').click();await settle(p);
  s=await snap(p);assert.ok(s.S.bench);let cost=s.S.bench.price,starter=s.cash,paid=s.rerolls,free=s.S.free62;await p.locator('#navAux68').click();await p.locator('#rtgRoster76 .benchSale78').click();await p.locator('#rtgConfirmOk73').click();await settle(p);let t=await snap(p);assert.equal(t.S.bench,null);assert.equal(t.cash,starter);assert.equal(t.rerolls,paid);assert.equal(t.S.free62,free);console.log('BENCH_REFUND',cost);await p.locator('#rosterClose76').click();
 });
 await check('reload keeps roster and rerolls',async()=>{let s=await snap(p);await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.RTG60&&document.querySelector('#picks .cardplayer'));await closeWelcome(p);let t=await snap(p);assert.deepEqual(t.roster,s.roster);assert.equal(t.rerolls,s.rerolls);assert.equal(t.S.free62,s.S.free62)});
 await check('submit roster and manual draft navigation',async()=>{
  await p.locator('#navMain68').click();await p.locator('#submitDialog .primary').click();await settle(p);
  let s=await snap(p);assert.ok(s.run&&!s.run.done);
  if(s.cross.choice63&&(s.cross.choice63.blue===null||s.cross.choice63.first===null)){await p.locator('#draftChoices button[onclick="coachChoice63()"]').click();await settle(p)}
  if((await snap(p)).cross.banTurn<4){
   await p.evaluate(()=>window.banRole73(2));await settle(p);assert.match(await p.locator('#draftDock .boardAction78').innerText(),/미드/);
   await p.locator('#banSpot73 button').click();await settle(p);
   if((await snap(p)).cross.banTurn<4)await p.evaluate(()=>window.autoBans60());
  }
  await settle(p);s=await snap(p);assert.equal(s.cross.banTurn,4);assert.ok(!s.cross.complete);
  const before=await p.locator('#draftDock').boundingBox();await p.locator('#draftDock .boardhead62 button').click();await settle(p);const expanded=await p.locator('#draftDock').boundingBox();assert.ok(expanded.height>before.height);await screenshot(p,'07-expanded-draft');await p.locator('#draftDock .boardhead62 button').click();await settle(p);assert.ok((await p.locator('#draftDock').boundingBox()).height<expanded.height);
  await p.locator('#draftChoices .pickTabs78 button:not([disabled])').last().click();await settle(p);s=await snap(p);let r=s.cross.focus;
  await p.locator('#navAux68').click();assert.ok(await p.locator('#rtgComp78').isVisible());assert.ok(!(await p.locator('#rtgComp78').innerText()).includes('NaN'));await screenshot(p,'08-composition');await p.locator('#compClose78').click();await p.locator('#navMain68').click();await settle(p);assert.ok((await snap(p)).cross.picks[0][r]);await noOverflow(p);await screenshot(p,'09-pick');
 });
 await check('auto draft and set result',async()=>{
  await p.evaluate(()=>window.autoDraft());await settle(p);let s=await snap(p);assert.ok(s.cross.complete);
  await p.locator('#navMain68').click();await settle(p);assert.ok((await snap(p)).game);
  await p.evaluate(()=>window.skipGame());await settle(p);s=await snap(p);assert.ok(s.game.done);assert.equal(s.S.records.length,1);
  await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await settle(p);await noOverflow(p);await screenshot(p,'10-result');
 });
 await check('whole season skip / final ledger and save',async()=>{
  await p.evaluate(()=>window.autoRun60('season'));await settle(p);let s=await snap(p);assert.ok(s.run.done);assert.ok(s.S.records.length>1);assert.equal(Object.keys(s.run.results).length,6);assert.equal(await p.locator('#result .eventRow77').count(),6);assert.equal(await p.locator('#rtgProgress77').isVisible(),false);assert.ok(s.S.records.every(x=>Number.isFinite(x.score)&&x.players.length===5));console.log('SEASON_RESULT',JSON.stringify({records:s.S.records.length,results:s.run.results,history:s.run.history.length,firstFailure:s.S.failed}));await noOverflow(p);await screenshot(p,'11-season');
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.RTG60?.snapshot().run?.done);assert.equal(await p.locator('#result .eventRow77').count(),6);
 });
 await check('mobile uncaught JavaScript errors',async()=>assert.deepEqual(errors,[]));await ctx.close();
 for(const [w,h,mobile] of [[430,932,true],[1280,900,false]]){await check('viewport '+w+' layout and market controls',async()=>{let {ctx,page:p,errors}=await init(w,h,mobile);try{await noOverflow(p);await p.locator('#focusRoll').click();await settle(p);assert.equal((await snap(p)).shop.length,2);assert.equal((await snap(p)).rerolls,8);await screenshot(p,'12-market-'+w);assert.deepEqual(errors,[])}finally{await ctx.close()}})}
}finally{await browser.close();server.close()}
console.log('QA_SUMMARY',JSON.stringify(results));
if(results.some(r=>!r.pass))process.exitCode=1;
