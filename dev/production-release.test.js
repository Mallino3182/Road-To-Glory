/* Production release checks. Run: node dev/production-release.test.js */
const fs=require("node:fs"),assert=require("node:assert/strict"),path=require("node:path");
const root=path.join(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const s=read("index.html").replace('<link rel="stylesheet" href="./rtg-core-0722.css">',()=>"<style>"+read("rtg-core-0722.css")+"</style>"),legacy=read("legacy-v0.6.18.html"),sw=read("sw.js");
for(const m of s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Function(m[1]);new Function(sw);
const release=s.match(/<title>RTG \| Road to Glory v(\d+\.\d+\.\d+)<\/title>/)?.[1];assert(release);assert(s.includes("const UI64='"+release+"'"));assert(sw.includes("rtg-pwa-"+release.replace(/\./g,"")+"-"));assert(s.includes("const STORE='rtg-v070-save'"));assert(legacy.includes("const STORE='rtg-v060-save'"));assert(s.includes("legacy-v0.6.18.html"));assert(s.includes("(function install71()"));
const data=JSON.parse(read("assets/portraits/index.json"));for(const a of data.entries)if(a.local){const p=path.resolve(root,a.local);assert(p.startsWith(path.resolve(root,"assets/portraits")+path.sep));const bytes=fs.readFileSync(p);assert(bytes.subarray(0,4).toString()==="RIFF"&&bytes.subarray(8,12).toString()==="WEBP");if(a.sha256)assert.equal(require("node:crypto").createHash("sha256").update(bytes).digest("hex"),a.sha256)}
const fake=new Map([["rtg-v060-save","legacy"],["rtg07-synergy-preview-save",JSON.stringify({version:"0.6.3",S:{coachMode07:true},roster:Array(5).fill(null)})]]);const mig=[...s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes("function migrateRTG070"));assert(mig);new Function("localStorage",mig[1])({getItem:k=>fake.get(k)??null,setItem:(k,v)=>fake.set(k,v)});assert.equal(fake.get("rtg-v060-save"),"legacy");assert.equal(fake.get("rtg-v070-save"),fake.get("rtg07-synergy-preview-save"));
console.log("Production HTML, legacy storage, and "+data.entries.filter(a=>a.local).length+" WebP hashes verified.");

// Presentation version and save schema must remain independent. Test actual strategy helpers.
assert(s.includes("const V='0.6.3'"));assert(s.includes("const STORE='rtg-v070-save'"));
const helperStart=s.indexOf("function validManagerTactic09("),helperEnd=s.indexOf("let marketPinned09",helperStart);assert(helperStart>=0&&helperEnd>helperStart);
const tacticSource=s.match(/const TACTIC_NAMES=([^;]+);/)[1];const logic=new Function("const TACTIC_NAMES="+tacticSource+";"+s.slice(helperStart,helperEnd)+";return {effectiveManagerTactic09,migrateManagerTactic09}")();
const base={resource:2,tempo:"balance",objective:"balance",fight:"balance"},manual={...base,resource:0,tempo:"early"},coach={...base,resource:3,objective:"dragon"};assert.deepEqual(logic.effectiveManagerTactic09(null,coach,base),coach);assert.deepEqual(logic.effectiveManagerTactic09(manual,coach,base),manual);assert.deepEqual(logic.effectiveManagerTactic09(manual,{...coach,tempo:"late"},base),manual);const oldState={base,matchTactic:manual};logic.migrateManagerTactic09(oldState);assert.deepEqual(oldState.managerTactic09,manual);assert(s.includes("STORE+'-last-load-backup'"));assert(s.includes("if(!restored&&!recovery09)reset()"));assert(s.includes("marketPinned09"));console.log("Persistent manual tactics and non-destructive startup guards verified.");

 // New sets use three bans per side; existing saves without the new field retain two bans.
 const banLimitSrc=s.match(/function banLimit14\(\)\{[^}]+\}/)[0];
 const banSideSrc=s.match(/function banSide63\(i\)\{[^}]+\}/)[0];
 const draftGroupsSrc=s.split('// DRAFT11 CORE START')[1].split('// DRAFT11 CORE END')[0];
 const draft14=new Function("let cross;"+banLimitSrc+banSideSrc+draftGroupsSrc+";return {set:v=>cross=v,limit:banLimit14,side:banSide63,groups:draftGroups11}")();
 let orderCases14=0;
 for(const first of [0,1])for(const limit of [4,6]){
   draft14.set({choice63:{first},...(limit===6?{banLimit14:6}:{})});
   assert.equal(draft14.limit(),limit);
   const order=Array.from({length:limit},(_,i)=>draft14.side(i));
   assert.equal(order[0],first);assert.equal(order.filter(x=>x===0).length,limit/2);assert.equal(order.filter(x=>x===1).length,limit/2);
   for(let done=0;done<=limit;done++){const groups=draft14.groups(order,done);assert.equal(groups.reduce((n,g)=>n+g.done,0),done);assert.equal(groups.filter(g=>g.current).length,done<limit?1:0);orderCases14++}
 }
 assert(s.includes("cross={rules63:V,banLimit14:6,choice63:"));assert(!/cross\.banTurn\s*(<|>=)\s*4\b/.test(s));
 assert(s.includes("board14side")&&s.includes("cross.picks[s][r]")&&s.includes("sideBonus14")&&s.includes("flagInfo14"));
 console.log("Legacy/new ban rules, "+orderCases14+" turn cases, and two-sided draft integration verified.");

const mode15=new Function(s.split('// DRAFT15 CORE START')[1].split('// DRAFT15 CORE END')[0]+";return draftBoardMode15")();
assert.deepEqual(mode15(false,false,844,true,false,true),{layout:'lanes',pin:true});
assert.deepEqual(mode15(false,true,844,true,false,true),{layout:'mirror',pin:false});
assert.deepEqual(mode15(true,false,844,true,false,true),{layout:'full',pin:false});
assert.equal(mode15(false,false,640,true,false,true).pin,false);
assert.equal(mode15(false,false,844,true,false,false).pin,false);
assert.equal(mode15(false,false,844,false,false,true).pin,false);
assert.equal(mode15(false,false,844,true,true,true).pin,false);
assert(s.includes('let boardExpanded78=false;')&&s.includes('boardExpanded78=false;return resetBefore78()'));
assert(s.includes('grid-template-rows:14px 40px 40px')&&s.includes('repeat(5,58px)'));
console.log('Compact default, desktop/mobile layout, short viewport and pin policy verified.');

const desktop16=s.match(/<style id="desktopFluid16">([\s\S]*?)<\/style>/)[1];
assert(desktop16.includes('@media(min-width:701px)'));
assert(desktop16.includes('html:not(.mobile63) body>main,html:not(.mobile63) body>footer'));
assert(desktop16.includes('width:100%;max-width:100%;margin-inline:auto;padding-inline:var(--desktopGutter16)'));
assert(desktop16.includes('repeat(auto-fill,minmax(clamp(88px,5.6vw,144px),1fr))'));
assert(desktop16.includes('repeat(auto-fill,minmax(clamp(158px,10vw,220px),1fr))'));
assert([...desktop16.matchAll(/^([^\n{}]+)\{/gm)].filter(m=>!m[1].startsWith('@')).every(m=>m[1].split(/,(?![^()]*\))/).every(x=>x.trim().startsWith('html:not(.mobile63)'))));
console.log('Fluid desktop width, adaptive grids and mobile preview isolation verified.');

const comfort17=s.match(/<style id="desktopComfort17">([\s\S]*?)<\/style>/)[1];
assert(comfort17.includes('@media(min-width:701px)'));
assert([...comfort17.matchAll(/^([^\n{}]+)\{/gm)].filter(m=>!m[1].startsWith('@')).every(m=>m[1].split(/,(?![^()]*\))/).every(x=>x.trim().startsWith('html:not(.mobile63)'))));
assert(comfort17.includes('grid-template-rows:18px var(--draftCard17) var(--draftCard17)'));
assert(comfort17.includes('grid-template-columns:repeat(6,minmax(0,1fr))'));
assert(comfort17.includes('@media(min-width:701px) and (max-width:900px)'));
const cap17=(min,v,max)=>Math.min(max,Math.max(min,v));
for(const w of [768,900,1024,1366,1920,2560,3440]){
 const h=cap17(50,w*.03,64),icon=cap17(32,w*.0215,46),market=cap17(43,w*.027,56);
 assert(h>=50&&h<=64&&icon+8<=h&&market>=43&&market<=56);
 const available=w-2*cap17(12,w*.0115,32)-64;
 assert((available-8*4)/5>=100);
}
console.log('Desktop draft/market responsive size bounds, six-slot grid and mobile isolation verified.');

const type18=s.match(/<style id="responsiveTypography18">([\s\S]*?)<\/style>/)[1];
const typeCore18=new Function(s.split('// TYPE18 CORE START')[1].split('// TYPE18 CORE END')[0]+";return {normalizeType18,typeOptions18}")();
assert.deepEqual(typeCore18.typeOptions18.map(x=>x[0]),['auto','100','125','150']);
assert.equal(typeCore18.normalizeType18(null),'auto');assert.equal(typeCore18.normalizeType18('bad'),'auto');assert.equal(typeCore18.normalizeType18('150'),'150');
assert(type18.includes(':root{--rtgTextScale18:1}'));
assert([...type18.matchAll(/^([^\n{}]+)\{/gm)].filter(m=>!m[1].startsWith('@')&&m[1]!==':root').every(m=>m[1].split(/,(?![^()]*\))/).every(x=>x.trim().startsWith('html:not(.mobile63)'))));
assert((s.match(/font-size:\s*calc\(\d+(?:\.\d+)?px \* var\(--rtgTextScale18,1\)\)/g)||[]).length>700);
assert(s.includes("localStorage.setItem('rtg-pc-type18',typeMode18)"));
assert(s.includes('data-rtg-type18="125"')&&s.includes('data-rtg-type18="150"'));
const breaks18=[...type18.matchAll(/@media\(min-width:(\d+)px\)\{html:not\(\.mobile63\)\{--rtgAutoScale18:([\d.]+)\}\}/g)].map(m=>[+m[1],+m[2]]);
assert.deepEqual(breaks18,[[1200,1.2],[1600,1.3],[2200,1.42],[3000,1.5]]);
for(const [w,expected] of [[390,1],[768,1.12],[1366,1.2],[1920,1.3],[2560,1.42],[3840,1.5]]){
 const scale=w<701?1:breaks18.filter(a=>a[0]<=w).at(-1)?.[1]??1.12;assert.equal(scale,expected);
 const h=Math.max(50,Math.min(64,w*.03),48*scale),font=Math.max(13,Math.min(17,w*.0082),14*scale),sub=Math.max(11,Math.min(14,w*.0066),11*scale);
 if(w>=701)assert(font*1.15+sub*1.1+10<=h);
}
console.log('Responsive typography, manual preference normalization, draft text fit and mobile isolation verified.');

const pin19=new Function(s.split('// PIN19 CORE START')[1].split('// PIN19 CORE END')[0]+";return pinRoom19")();
for(const [view,top,panel,bottom,want] of [[1080,70,400,70,true],[768,70,350,65,true],[720,70,385,75,false],[600,65,350,60,false],[1440,90,510,95,true],[900,120,500,80,false],[1080,70,850,70,false],[0,0,0,0,false],[1080,70,-1,70,false],[1080,NaN,350,70,false]]){
 assert.equal(pin19(view,top,panel,bottom),want);
}
const scroll19=s.match(/<style id="scrollComfort19">([\s\S]*?)<\/style>/)[1];
assert(scroll19.includes('max-height:none!important;overflow:visible!important;overscroll-behavior:auto!important'));
assert(scroll19.includes('grid-column:3;grid-row:1;justify-self:end;align-self:center'));
assert(scroll19.includes('html:not(.mobile63) #miniRoster76 .budgetLine79>button'));
assert(scroll19.includes('overscroll-behavior-y:auto'));
assert(s.includes('active=!desktop||marketPinned09&&fits'));
assert(s.includes('const active=mode.pin&&fits'));
assert(s.includes('new ResizeObserver(syncDraftPin19)'));
console.log('Scroll chaining, team shortcut alignment, measured sticky-panel safety and pin preference verified.');


// Balance24: deterministic limited coach market, pressure order, individual roles.
const balance24=new Function(s.split('// BALANCE24 CORE START')[1].split('// BALANCE24 CORE END')[0].replace(/^.*\n/,'')+';return {market24,pressure24,mental24,skillProfile24,resourceEffect24,PROMOTIONS24}')();
const coachStart24=s.indexOf("const RTGCoach07=(function makeCoachCore07(){"),coachEnd24=s.indexOf('if(typeof module!=="undefined"&&module.exports){module.exports=RTGCoach07');
const coach24=new Function(s.slice(coachStart24,coachEnd24)+";return RTGCoach07")();
for(let i=0;i<1000;i++){const a=balance24.market24("market"+i,coach24.coaches),b=balance24.market24("market"+i,coach24.coaches);assert.equal(a.length,24);assert.equal(new Set(a.map(c=>c.name.toLowerCase())).size,24);assert.deepEqual(a.map(c=>c.id),b.map(c=>c.id));assert.deepEqual([a.filter(c=>c.cost<=6).length,a.filter(c=>c.cost>=7&&c.cost<=9).length,a.filter(c=>c.cost>=10&&c.cost<=12).length,a.filter(c=>c.cost>=13).length],[6,8,7,3]);}
assert.equal(balance24.pressure24({stage:3,sub:1,bo:5,score:[0,0]}),85);
assert.equal(balance24.pressure24({world:true,round:0,sw:[0,0],bo:1,score:[0,0]}),55);
assert.equal(balance24.pressure24({world:true,round:3,bo:5,score:[2,2],results:{a:true,b:true,c:true,d:true,e:true}}),125);
const ps24={lane:80,farm:80,fight:80,play:80,macro:80,vision:80,adapt:80,stable:80,low:80,resource:1};
const bengi24=balance24.skillProfile24({name:'Bengi',year:2016,role:1,rating:80},ps24),uzi24=balance24.skillProfile24({name:'Uzi',year:2018,role:3,rating:96},ps24);
assert(bengi24.macro>uzi24.macro&&bengi24.low>uzi24.low&&bengi24.resource<uzi24.resource);
assert(balance24.resourceEffect24(bengi24,1,3)>balance24.resourceEffect24(uzi24,1,3));
assert.equal(balance24.PROMOTIONS24.length,4);
assert(s.includes('!coachAvailable24(c)||!canNeg23()'));
assert(s.includes('d.S.balance24=on'));
console.log('Balance24: 1,000 seeded markets, pressure hierarchy, roles, and save/contract guards verified.');

// A team's simulation index does not change when it drafts on the red side.
// Exercise the production HUD and gold history with both sides and both pick orders.
{
 const section=(from,to)=>{
  const a=s.indexOf(from),b=s.indexOf(to,a+from.length);
  assert(a>=0&&b>a);
  return s.slice(a,b);
 };
 const functions=[
  section('function sideView29(', 'function hiddenReport('),
  section('function series62(){','const oldShow62='),
  section('function renderHud44(', 'window.renderGame=function(){origGame()'),
  section('function paintChart(', 'function drawChart(')
 ].join('\n');
 const draw=new Function('game','cross','run','$',`
  const esc=String,labelTeam=t=>t.name,ROLES=['TOP'],stamp=()=>'15:30';
  const champion=String,dragonMark=String,objectiveClock=String,activeBuff=String,objectiveIcon51=String;
  const chartMarkup=h=>h;
  ${functions}
  const headless=true;
  series62();renderHud44();paintChart('chart');
  return sideView29();
 `);
 const run={name:'DREAM TEAM',opponent:{name:'2026 G2'},score:[0,1],bo:3,label:'First Stand'};
 const top=(name,gold)=>[{name,gold,cs:150,damage:2000,k:0,d:0,a:1,champ:'Test'}];
 const game={players:[top('Smeb',5650),top('BrokenBlade',4782)],tick:31,history:[0,-2682],
  gold:[24218,26900],kills:[1,9],tower:[1,2],grubs:[2,1],herald:[0,0],soul:[0,0],
  dragonTypes:[['Ocean'],['Infernal','Cloud']],dragonOrder:[],drag:[1,2]};
 const elements={},get=id=>elements[id]??={classList:{add(){}},setAttribute(){},getBoundingClientRect(){return {width:600}}};
 for(const blue of [0,1])for(const first of [0,1]){
  game.blueTeam63=blue;
  const before=JSON.stringify(game),view=draw(game,{choice63:{blue,first}},run,get);
  const hud=get('broadcastHud').innerHTML,lanes=get('broadcastMatchups').innerHTML;
  assert(hud.includes('DREAM TEAM')&&hud.includes('2026 G2'));
  assert.equal(hud.indexOf('DREAM TEAM')>hud.indexOf('2026 G2'),blue===1);
  const series=get('rtgSeries62').innerHTML;
  assert.equal(get('matchTitle').textContent,'First Stand · DREAM TEAM vs 2026 G2');
  assert(series.indexOf('DREAM TEAM')<series.indexOf('<strong>0 : 1</strong>'));
  assert(series.indexOf('<strong>0 : 1</strong>')<series.indexOf('2026 G2'));
  assert(!/blue63|red63|규칙/.test(series));
  assert.equal((series.match(/class="won32"/g)||[]).length,1);
  assert.equal((series.match(/<i[ >]/g)||[]).length,4);
  assert(hud.includes('GAME 2')&&!hud.includes('BO3 · '));
  assert(hud.includes('<b>'+(blue?9:1)+'</b><span>'+(blue?'26.9':'24.2')+'K G</span>'));
  assert.equal(lanes.indexOf('Smeb')>lanes.indexOf('BrokenBlade'),blue===1);
  assert(lanes.includes(blue?'-868G':'+868G'));
  assert.equal(view.gap(game.gold),blue?2682:-2682);
  assert.equal(get('chart').innerHTML.at(-1),view.gap(game.gold));
  assert.equal(JSON.stringify(game),before);
 }
 run.bo=5;run.score=[1,0];game.blueTeam63=1;
 draw(game,{choice63:{blue:1,first:0}},run,get);
 const series=get('rtgSeries62').innerHTML;
 assert(series.includes('<strong>1 : 0</strong>'));
 assert.equal((series.match(/<i[ >]/g)||[]).length,6);
 assert(series.indexOf('won32')<series.indexOf('<strong>'));
 assert(!s.includes('rtgPhotoBuild20'));
 console.log('Blue-left and red-right HUD, matchups, series score and gold chart verified.');
}

// Check that team condition enters the revised engine once, while old sets keep their original inputs.
{
 const core=s.split('// BALANCE24 CORE START')[1].split('// BALANCE24 CORE END')[0].replace(/^.*\n/,'');
 const {individual24,staffBlend24}=new Function(core+';return {individual24,staffBlend24}')();
 const player={role:2,year:2026,name:'MID',skills:{resource:1}}, coach={id:'test',name:'test'};
 const condition=(form,modern)=>individual24(player,coach,{form},55,[0,0],0,'qa',90,90,80,2,false,modern).condition;
 assert.equal(condition(1,true),condition(0,true));
 assert(Math.abs(condition(1,false)-condition(0,false)-.37)<1e-9);
 assert.equal(staffBlend24({form:1,meta:0,series:0},coach,55,0,false,0).form,.37);
 const best=new Function('clamp',s.slice(s.indexOf('function bestPickChance30('),s.indexOf('function pickOne27('))+';return bestPickChance30')((v,l,h)=>Math.min(h,Math.max(l,v)));
 assert.equal(best(80,true,true),.76);
 assert.equal(best(80,true,false),.88);
 for(let skill=45;skill<=100;skill++){
  assert(best(skill,true,true)<best(skill,true,false));
  assert.equal(best(skill,false,true),best(skill,false,false));
 }
 console.log('Coach condition, draft difficulty and legacy picks verified.');
}

// Run the shipped review and commit functions with a controlled confirm dialog.
(async function testTransfers(){
 const part=(from,to)=>{
  const start=s.indexOf(from),end=s.indexOf(to,start);
  assert(start>=0&&end>start,from);return s.slice(start,end);
 };
 const market=part('function marketOpen32()', 'function coachOVR32(');
 const projection=part('function transferProjection32(', 'window.transferCandidates60=');
 const review=part('window.reviewTransfer32=', 'transferValid=function(p,m)');
 const commit=part('window.commitTransfer60=', '// Automatic play yields');
 const fixture=new Function('assert',`return async function(){
  const window={},run={},S={pendingTransfer:true,transferUsed:false},ROLES=['TOP'];
  const old={name:'Siwoo',year:2026,team:'DK',rating:85,price:9,role:0};
  const candidate={name:'Doran',year:2023,team:'GEN',rating:86,price:8,role:0};
  const roster=[old],transfer={old,m:'replace',ps:[candidate]},recruited=new Set();
  const SY08={calc:ps=>({total:ps[0]===old?1.25:.75})},id=p=>p.name;
  const playerCap07=()=>48,total=ps=>39+ps[0].price,transferValid=()=>true;
  const persist=()=>{},dialog={open:true,close(){this.open=false}},$=()=>dialog;
  let answer=false,cash=0,builds=0;
  const buildChoices=()=>builds++,ask73=async (title,body)=>{
   assert(body.includes('2026 DK · Siwoo → 2023 GEN · Doran'));return answer;
  };
  ${market}
  ${projection}
  ${commit}
  const commitTransfer60=window.commitTransfer60;
  ${review}
  assert.deepEqual(transferProjection32(old,candidate),{ovr:1,left:1,synergy:-.5});
  await window.reviewTransfer32(0);
  assert.equal(roster[0],old);assert(S.pendingTransfer&&!S.transferUsed&&dialog.open);
  answer=true;
  await Promise.all([window.reviewTransfer32(0),window.reviewTransfer32(0)]);
  assert.equal(roster[0],candidate);assert(!S.pendingTransfer&&S.transferUsed&&!dialog.open);
  assert.equal(cash,1);assert.equal(builds,1);
 }`)(assert);
 await fixture();
 console.log('Transfer comparison, cancellation and a single confirmed swap verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
