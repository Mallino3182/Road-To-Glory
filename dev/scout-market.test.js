/* Run: node dev/scout-market.test.js */
const fs=require('node:fs'),path=require('node:path');

async function runScoutTests(html){
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 const equal=(a,b,msg)=>assert(JSON.stringify(a)===JSON.stringify(b),msg);
 const core=html.split('/* SCOUT10 CORE START */')[1]?.split('/* SCOUT10 CORE END */')[0];assert(core,'core markers');
 const scout=new Function(core+';return RTGScout10')();
 equal(scout.weights.focus,[0,0,0,25,32,28,10,4,1],'focus weights');equal(scout.weights.deep,[0,0,0,3,7,15,42,26,7],'deep weights');
 assert(scout.rules.focus.charge===2&&scout.rules.deep.charge===4,'charges unchanged');
 assert(scout.rules.focus.size===5&&scout.rules.deep.size===5,'both scouting modes show five target-role candidates');
 assert(scout.rules.focus.affordable===1&&scout.rules.deep.affordable===2&&scout.rules.deep.premium===2,'guarantees unchanged');
 assert(html.includes('2회 · 실매물 1+ / 5명')&&!html.includes('지정 포지션 2명')&&!html.includes('집중 · 2회 / 2명'),'focus UI count matches core');
 assert(html.includes('const TIER=[3,6,12,21,26,22,6,3,1]')&&html.includes("const STORE='rtg-v070-save'")&&html.includes("const V='0.6.3'"),'regular odds and save versions unchanged');
 const start=html.indexOf('const RTGSynergy08='),end=html.indexOf('if(typeof module!=="undefined"&&module.exports)',start);
 const syn=new Function(html.slice(start,end)+';return RTGSynergy08')();
 const raw=html.match(/const RAW=\x60([\s\S]*?)\x60;/)[1],reserves=JSON.parse(html.match(/const RESERVES=(\[[^\n]*?\]);RTGSynergy08/)[1]);
 const db=raw.split('\n').filter(Boolean).map(l=>{const [year,region,team,names,ratings]=l.split('|');return {year:+year,region,team,players:names.split(',').map((name,role)=>({name,year:+year,region,team,role,rating:+ratings.split(',')[role]}))}});
 syn.rebalance(db,reserves);
 const all=db.flatMap(t=>t.players).concat(reserves).map(p=>({...p,cost:syn.cost(p),price:syn.cost(p)}));assert(all.length===894,'actual roster');
 const key=p=>p.year+'|'+p.name.trim().toLowerCase(),pools=Array.from({length:5},(_,r)=>all.filter(p=>p.role===r));
 let seed=20261210,rolls=0;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const summary={focus:{rolls:0,high:0,aff:0},deep:{rolls:0,high:0,aff:0}};
 for(const mode of ['focus','deep'])for(let role=0;role<5;role++)for(let budget=4;budget<=12;budget++){
  const rule=scout.rules[mode],canBuy=p=>p.price<=budget;
  const plan=scout.plan({mode,role,pool:pools[role],key,canBuy});
  for(let i=0;i<500;i++){
   const r=scout.roll(plan,rng);
   assert(r.target.length===rule.size,'full pool offer count');
   assert(r.target.every(p=>p.role===role&&p.price<=p.cost&&p.price>=4&&p.cost===syn.cost(p)),'role and real price');
   assert(new Set(r.target.map(key)).size===r.target.length,'no duplicate cards');
   assert(r.affordable>=Math.min(rule.affordable,plan.availableAffordable),'affordability guarantee');
   assert(r.premium>=Math.min(rule.premium,plan.availablePremium),'premium guarantee');
   assert(r.target.filter(p=>p.scoutSlot10==='affordable').every(p=>p.price===p.cost),'no forced discounts');
   if(role===3)assert(r.target.every(p=>p.cost!==12),'ADC no invented 12 cost');
   if(budget===8){summary[mode].rolls++;summary[mode].high+=r.premium;summary[mode].aff+=r.affordable}
   rolls++;
  }
 }
 const canBuy=p=>p.price<=8,top=pools[0],star=top.find(p=>p.cost===12),foreign=pools[2].find(p=>p.cost===12);
 for(const [mode,lock] of [['focus',star],['deep',star],['focus',foreign],['deep',foreign]]){
  const p=scout.plan({mode,role:0,pool:top.concat(top[0]),lock,key,canBuy}),r=scout.roll(p,rng);
  assert(r.target.length===p.rule.size&&r.offers.length===p.rule.size+Number(lock.role!==0),'lock counts');
  assert(r.offers.filter(x=>key(x)===key(lock)).length===1,'lock retained exactly once');
  assert(r.offers.find(x=>key(x)===key(lock))===lock,'locked original price and identity');
  assert(r.affordable>=p.rule.affordable&&r.premium>=p.rule.premium,'lock compatible guarantees');
 }
 const tiny=top.filter(p=>p.cost===7).slice(0,1).concat(top.filter(p=>p.cost>=10).slice(0,2));
 const shortage=scout.plan({mode:'deep',role:0,pool:tiny,key,canBuy});assert(shortage.warnings.length>=2,'shortage preflight');const limited=scout.roll(shortage,()=>.5);assert(limited.target.length===3&&limited.affordable===1&&limited.premium===2,'shortage no fake cards');
 const empty=scout.plan({mode:'deep',role:0,pool:[],key,canBuy});assert(!empty.newCount&&empty.warnings.length,'empty pool');
 const live=html.split('// SCOUT10 LIVE START')[1].split('// SCOUT10 LIVE END')[0];
 const setup=[
 "let S={counter:0,coach:null,autoRecruit62:false},run=null,running=false,restoring=false,shopMode='all',rerolls=10,focusRole=0,shop=[foreign],lockedKey=key(foreign),recruited=new Set(),roster=Array(5).fill(null),message='',calls=0,ask=0,render=0,save=0,allow=false,current=top;",
 "const window={},ROLES=['TOP','JGL','MID','ADC','SUP'],available=()=>current,baseCost=p=>p.cost,canBuy=p=>p.price<=8;",
 "function key(p){return p.year+'|'+p.name.trim().toLowerCase()}",
 "const stream=fn=>{S.counter++;return fn()},notify73=()=>{calls++},ask73=async()=>{ask++;return allow},renderDraft=()=>{render++},persist=()=>{save++};"
 ].join('\n');
 const mk=new Function('RTGScout10','RTGSynergy08','top','foreign',setup+live+";return {scout:window.scout,setPool:p=>{current=p},setAllow:v=>{allow=v},state:()=>({rerolls,counter:S.counter,ask,render,save,calls,shop,lockedKey,shopMode})};");
 const m=mk(scout,syn,top,foreign);
 m.setPool(tiny);await m.scout(true);let a=m.state();assert(a.ask===1&&a.rerolls===10&&a.counter===0&&a.shop.length===1,'cancel costs and RNG unchanged');
 m.setPool([]);await m.scout(true);a=m.state();assert(a.rerolls===10&&a.counter===0&&a.calls===1,'empty costs unchanged');
 m.setPool(top);await m.scout(true);a=m.state();assert(a.rerolls===6&&a.counter===1&&a.shop.length===6&&a.lockedKey===key(foreign)&&a.shopMode==='deep','live deep charges once, foreign lock extra');
 await m.scout(false);a=m.state();assert(a.rerolls===4&&a.counter===2&&a.shop.length===6&&a.shop.filter(p=>p.role===0).length===5,'live focus charges once and shows five plus foreign lock');
 m.setPool(tiny);m.setAllow(true);await m.scout(true);a=m.state();assert(a.rerolls===0&&a.counter===3&&a.shop.length===4&&a.ask===2,'confirmed shortage charges once');
 await m.scout(true);assert(m.state().counter===3,'insufficient rolls no charge');
 return {rolls,actualRoster:all.length,budget8:Object.fromEntries(Object.entries(summary).map(([m,x])=>[m,{affordable:x.aff/x.rolls,premium:x.high/x.rolls,rolls:x.rolls}]))};
}

runScoutTests(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')).then(r=>console.log('Scout market QA passed:',JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1});
