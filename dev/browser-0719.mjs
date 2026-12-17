// Run with Playwright and Chrome. Only the in-memory test copy exposes fixtures.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const styles=await readFile('rtg-core-0722.css','utf8');
const src=(await readFile('index.html','utf8')).replace('<link rel="stylesheet" href="./rtg-core-0722.css">',()=>'<style>'+styles+'</style>');
const anchor='ensureFreshState();let restored=';
assert(src.includes(anchor));
const html=src.replace(anchor,`
window.begin30=(blue)=>{
 document.querySelectorAll('dialog[open]').forEach(d=>d.close());
 reset();ensureFreshState('layout30');
 roster=ROLES.map((_,i)=>({...ALL.find(p=>p.role===i&&baseCost(p)===9),price:9}));
 S.coach=CC07.coaches.find(c=>c.cost===9);cash=6;
 requestSubmit();$('manual27').click();
 run.name='DREAM TEAM';run.score=[0,0];
 autoDraft();cross.choice63.blue=blue;
 nextGame();clearInterval(timer);game.tick=31;
 game.gold=[24218,26900];game.kills=[1,9];renderGame();series62();
};
window.finish30=()=>{
 design69.motion='full';
 while(!game.done)step(true);
};
`+anchor);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const [width,height,blue,scale] of [[360,780,1,'auto'],[390,844,0,'auto'],[320,640,1,'auto'],[1366,768,1,'100'],[1920,1080,1,'150'],[1536,864,0,'125']]){
  const context=await browser.newContext({viewport:{width,height},isMobile:width<600,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
  await page.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({contentType:'text/html; charset=utf-8',body:html}):route.abort());
  await page.goto('https://rtg.test/');
  await page.waitForTimeout(450);
  await page.evaluate(([b,s])=>{setType18(s);begin30(b)},[blue,scale]);
  await page.waitForTimeout(300);
  const live=await page.evaluate(()=>{
   const rect=q=>document.querySelector(q).getBoundingClientRect();
   const t=rect('.hud-mid b'),box=rect('.hud-mid'),names=[...document.querySelectorAll('.hud-main .team29')].map(e=>e.textContent);
   const range=document.createRange();range.selectNodeContents(document.querySelector('.hud-mid b'));const ink=range.getBoundingClientRect();
   return {names,ours:document.querySelector('.series-score62 b').textContent,time:range.toString(),fits:ink.left>=box.left-1&&ink.right<=box.right+1&&ink.height<=t.height*1.4,
    clock:[t.width,box.width],recordsTop:rect('.battle-details h3').top,seriesBottom:rect('#rtgSeries62').bottom,
    leftTop:rect('.battle-pinhead').top,overflow:document.documentElement.scrollWidth-innerWidth};
  });
  console.log(width,JSON.stringify(live));
  assert.equal(live.names[blue],'DREAM TEAM');assert.equal(live.ours,'DREAM TEAM');
  assert.equal(live.time,'15:30');assert(live.fits);
  assert(live.leftTop>=live.seriesBottom-1);assert(live.overflow<=2);
  if(width>=1001)assert(live.recordsTop>=live.seriesBottom && live.recordsTop<height);
  await page.evaluate(()=>finish30());
  await page.waitForTimeout(250);
  const end=await page.evaluate(()=>{
   const score=window.RTG60.snapshot().run.score;
   const el=document.querySelector('#rtgAwards74');
   return {score,hero:document.querySelector('.resulthero p').textContent,
    pog:el.open&&!!el.querySelector('[data-award69="pog"]'),nav:document.querySelector('#navStatus68').textContent}
  });
  console.log(width,JSON.stringify(end));
  assert.notEqual(end.score[0],end.score[1]);const expected=end.score.join(' : ');
  assert(end.hero.includes(expected));assert(end.pog);
  if(width<600)assert(end.nav.includes(expected));
  await page.evaluate(()=>{document.querySelector('#awardSkip74').click();document.querySelector('#setResult .draftfooter .primary').click()});
  await page.waitForTimeout(100);
  assert(await page.locator('#draftScreen').isVisible());
  assert.deepEqual(errors,[]);
  await context.close();
 }
 console.log('PASS: six layouts, red/blue score, time, records, POG and next set');
}finally{await browser.close()}

