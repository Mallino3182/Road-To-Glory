/* RTG v0.7 coach development core.
   Not linked to index.html; current production seasons remain untouched.
   Run unit tests with: node dev/coach-core.js
   Before launch: verify historical affiliations, implement mandatory registration and
   shared reroll accounting, migrate legacy saves, attach real/custom portraits,
   integrate both-side draft/tactics/combat, then run full season QA.
   Coach effect magnitudes and premium bonuses are initial tuning, not measured win rates.
   Broadcast background reference (not endorsement or actual coaching skill ratings):
   https://www.osen.co.kr/article/G1111872558
   https://m.inven.co.kr/webzine/wznews.php?idx=280667
   https://v.daum.net/v/20220825171243777?s=print_news
   https://www.khgames.co.kr/news/articleView.html?idxno=118218
   https://www.playforum.net/news/articleView.html?idxno=634978
   https://rallyt.kr/event/%EB%A9%B8%EB%A7%9D%EC%A0%84
   https://rallyt.kr/category/chzzk/League_of_Legends
   https://www.semorank.kr/ranking/chzzk-lol */
const RTGCoach07=(function makeCoachCore07(){
"use strict";
// Development only: not imported by the production index.html.
// Historical affiliations are draft reference metadata; verify individually before release.
// All COST, OVR, traits and effects are fictional game-design values.
const PLAYER_CAP=52,TOTAL_CAP=60,MIN_COST=4,MAX_COST=14,DEFAULT_SELF_COST=8;
const STAT_NAMES=["밴픽","메타 분석","전술 설계","경기 운영","팀 관리","다전제"];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),avg=a=>a.length?a.reduce((n,v)=>n+v,0)/a.length:0;
const styleRows=[
["balanced","균형형",[0,0,0,0,0,0],[4,"balance","balance","balance"],[25,15,20,25,15],["stable","adapt","macro"],"균형의 설계","안정성 및 적응력과 팀워크"],
["meta","메타 분석형",[5,11,5,-4,-8,-9],[4,"balance","balance","balance"],[20,30,15,20,15],["adapt","farm","lane"],"메타 해석","높은 적응력으로 메타 활용"],
["combo","조합 설계형",[9,4,10,-10,-5,-8],[2,"balance","balance","balance"],[20,20,15,35,10],["adapt","fight","macro"],"조합의 설계자","완성도 높은 조합 활용"],
["attack","초반 공격형",[-4,-3,7,11,-8,-3],[1,"early","top","aggressive"],[25,15,30,15,15],["lane","play","fight"],"초반 주도권","초반 갱킹 및 주도권"],
["protect","후반 한타형",[-4,-5,5,10,6,-12],[3,"late","dragon","safe"],[25,10,20,35,10],["farm","fight","stable"],"캐리 보호","후반 성장 및 교전"],
["macro","운영 전문가",[-6,-3,5,13,3,-12],[4,"balance","balance","safe"],[20,15,25,25,15],["macro","vision","stable"],"오브젝트 설계","시야 및 오브젝트 운영"],
["side","사이드 운영형",[-2,2,11,7,-10,-8],[0,"balance","top","split"],[20,15,35,15,15],["lane","farm","macro"],"사이드 압박","사이드와 공성"],
["manager","선수 중심형",[-7,-6,-2,3,16,-4],[4,"balance","balance","safe"],[40,10,20,20,10],["stable","adapt","low"],"선수 활용","저자원 선수 및 팀워크"],
["series","다전제 대응형",[0,0,2,-6,-7,11],[4,"balance","balance","balance"],[20,15,15,20,30],["adapt","stable","macro"],"다전제 적응","직전 세트 패배 후 대응"],
["flex","유연한 밴픽",[8,8,3,-7,-6,-6],[4,"balance","balance","balance"],[20,25,20,15,20],["adapt","play","farm"],"변칙 전략","유연한 챔피언 선택"]
];
const styles=Object.fromEntries(styleRows.map(([id,label,offset,[resource,tempo,objective,fight],draft,fit,name,desc])=>[id,{label,offset,base:{resource,tempo,objective,fight},draft,fit,trait:[name,desc]}]));
const statBudget=cost=>Math.round(6*(80+1.5*(clamp(cost,4,14)-4)));
function normalStats(cost,style,variation=[]){
 const center=statBudget(cost)/6,vals=styles[style].offset.map((v,i)=>clamp(Math.round(center+v+(variation[i]||0)),64,99));
 let delta=statBudget(cost)-vals.reduce((a,b)=>a+b,0);
 while(delta){let order=vals.map((_,i)=>i).sort((a,b)=>delta>0?vals[a]-vals[b]:vals[b]-vals[a]),i=order.find(i=>delta>0?vals[i]<99:vals[i]>64);if(i===undefined)break;vals[i]+=Math.sign(delta);delta-=Math.sign(delta)}
 return vals;
}
function budgetStats(cost,weights){
 const out=Array(6).fill(64),w=weights.map(v=>clamp(Number(v)||0,0,100)+1),target=statBudget(cost);
 while(out.reduce((a,b)=>a+b,0)<target){let ix=-1,best=-Infinity;for(let i=0;i<6;i++)if(out[i]<99){let q=w[i]/(out[i]-63);if(q>best){best=q;ix=i}}if(ix<0)break;out[ix]++}
 return out;
}
const rows=[
[2015,"kkOma","SKT",14,"balanced","왕조의 설계자","coach",[3,1,1,-1,1,3]],
[2023,"Homme","JDG",14,"protect","완성된 시스템","coach",[0,1,3,4,2,0]],
[2024,"kkOma","T1",14,"series","왕좌의 귀환","coach",[2,-1,1,0,2,4]],
[2017,"Edgar","SSG",13,"macro","철벽의 운영","coach",[0,-2,1,3,3,1]],
[2020,"Daeny","DWG",13,"meta","메타의 해석자","coach",[2,3,4,1,-2,0]],
[2020,"Zefa","DWG",13,"balanced","담원의 완성","coach",[2,0,1,4,0,1]],
[2018,"Kim","IG",12,"attack","라인전의 지배자","coach",[2,0,2,1,-1,1]],
[2021,"Maokai","EDG",12,"macro","용의 지휘","coach",[1,0,2,2,0,0]],
[2022,"Ssong","DRX",12,"series","언더독의 반격","coach",[0,1,0,0,1,4]],
[2014,"Homme","SSW",12,"macro","백색 왕조","coach",[0,0,1,3,0,0]],
[2023,"Tom","T1",12,"combo","밴픽의 재구성","coach",[4,1,2,0,-1,1]],
[2019,"GrabbZ","G2",11,"flex","자유로운 밴픽","coach",[3,2,0,-1,0,1]],
[2019,"WarHorse","FPX",11,"attack","불사조의 진격","coach",[0,0,2,3,0,1]],
[2021,"kkOma","DK",11,"manager","선수단의 중심","coach",[0,-1,1,0,4,2]],
[2024,"Tom","T1",11,"meta","패치의 재해석","coach",[3,3,1,0,-1,0]],
[2021,"KenZhu","EDG",11,"series","시리즈 설계","coach",[1,0,1,1,0,4]],
[2020,"Chashao","SN",10,"side","사이드의 균열","coach",[1,0,4,1,0,0]],
[2018,"Mafa","IG",10,"attack","상체 연계","coach",[0,0,2,3,1,-1]],
[2022,"Mowgli","DRX",10,"attack","정글의 변수","coach",[0,1,2,3,0,1]],
[2017,"RapidStar","SKT",10,"combo","조합의 연결고리","coach",[2,2,3,-1,0,0]],
[2015,"NoFe","KOO",10,"attack","주도권의 전술","coach",[0,1,4,2,0,0]],
[2019,"Duffman","G2",9,"meta","데이터의 시선","coach",[1,4,1,0,-1,0]],
[2015,"Ssong","KOO",9,"protect","장기전 설계","coach",[0,0,2,1,1,0]],
[2021,"PoohManDu","DK",9,"manager","팀워크의 연결","coach",[1,0,0,1,4,0]],
[2024,"Roach","T1",9,"side","포지션 활용","coach",[0,1,3,1,1,0]],
[2021,"CorGi","EDG",9,"balanced","보좌의 기술","coach",[0,1,1,2,1,0]],
[2026,"Mallino","RTG",8,"combo","쵸비는 증명한다","creator",[]],
[null,"CloudTemplar","CREATOR",8,"macro","정글의 해설","creator",[0,2,0,-4,1,1]],
[null,"LS","CREATOR",8,"meta","이론과 메타","creator",[3,4,2,-2,-2,0]],
[null,"강퀴","CREATOR",9,"side","탑의 해석","creator",[1,2,3,-2,-1,-3]],
[null,"빛돌","CREATOR",8,"meta","승부처 분석","creator",[3,3,0,-2,-2,-2]],
[null,"포니","CREATOR",8,"combo","조합의 연결","creator",[3,1,3,-2,-3,-2]],
[null,"GorillA","CREATOR",9,"manager","서포터의 시선","creator",[1,0,0,0,3,-4]],
[null,"Helios","CREATOR",8,"macro","정글 동선 해설","creator",[0,2,2,-3,0,-1]],
[null,"Huni","CREATOR",9,"attack","탑 주도권","creator",[0,0,3,2,-3,-2]],
[null,"CptJack","CREATOR",8,"protect","원딜 생존 설계","creator",[1,1,1,-2,1,-2]],
[null,"Ambition","CREATOR",10,"series","베테랑의 복기","creator",[0,0,1,1,-3,1]],
[null,"Wolf","CREATOR",9,"combo","한타의 연결고리","creator",[2,0,0,1,0,-3]],
[null,"MadLife","CREATOR",9,"attack","메이킹의 미학","creator",[1,0,2,2,-3,-2]],
[null,"Dopa","CREATOR",10,"side","미드의 시간표","creator",[0,3,3,-1,-3,-2]],
[null,"김민교","CREATOR",7,"manager","멸망전 팀빌딩","creator",[0,-2,0,-1,4,-1]],
[null,"이상호","CREATOR",7,"balanced","스크림 조율","creator",[0,0,0,-1,2,-1]],
[null,"저라뎃","CREATOR",8,"attack","정글의 첫 수","creator",[-1,0,3,1,-2,-1]],
[null,"괴물쥐","CREATOR",7,"protect","바텀 성장 플랜","creator",[0,1,1,0,-1,-1]],
[null,"파카","CREATOR",8,"flex","솔로랭크 변수","creator",[2,2,0,-1,-2,-1]],
[2020,"Helper","SN",8,"manager","훈련의 디테일","coach",[0,1,1,0,4,0]],
[2019,"Despa1r","FPX",7,"combo","교전의 조합","coach",[2,0,4,1,-1,0]],
[2022,"Shine","DRX",7,"series","백스테이지의 전략","coach",[0,0,2,-1,1,4]],
[2020,"Fury","SN",7,"attack","초반의 설계","coach",[1,0,3,2,0,0]],
[2020,"Dian","SN",7,"balanced","균형 있는 분석","coach",[1,1,2,0,0,0]],
[null,"Vanguard","RTG",6,"attack","초반 집중","fictional",[]],
[null,"Meridian","RTG",6,"macro","시야 관리","fictional",[]],
[null,"Zenith","RTG",6,"protect","성장 보호","fictional",[]],
[null,"Cipher","RTG",5,"meta","패치 연구","fictional",[]],
[null,"Rook","RTG",5,"side","사이드 압박","fictional",[]],
[null,"Aster","RTG",5,"series","세트 리뷰","fictional",[]],
[null,"Lumen","RTG",4,"combo","조합 분석","fictional",[]],
[null,"Vesper","RTG",4,"protect","캐리 보좌","fictional",[]],
[null,"Atlas","RTG",4,"macro","오브젝트 보좌","fictional",[]],
[null,"Cinder","RTG",4,"attack","초반 보좌","fictional",[]],
[null,"Rune","RTG",4,"manager","선수단 보좌","fictional",[]],
[null,"Nox","RTG",4,"flex","챔피언 연구","fictional",[]]
];
// CREATOR card roles describe public broadcast backgrounds; mechanics are fictional.
const creatorSpecials={"CloudTemplar":["해설·분석",1,"vision","objective","mid",85,0.7,"정글러 시야 능력 85 이상이면 중반 오브젝트 보정."],"LS":["해설·분석",null,"adapt","draftQuality",null,85,0.65,"선수단 평균 적응력 85 이상이면 밴픽 평가 보정."],"강퀴":["해설·분석",0,"lane","siege","mid",85,0.8,"탑 라인전 85 이상이면 중반 사이드·공성 보정."],"빛돌":["해설·분석",null,"adapt","draftQuality",null,85,0.65,"팀 평균 적응력 85 이상이면 밴픽 분석 보정."],"포니":["해설·분석",null,"fight","draftQuality",null,85,0.7,"팀 평균 한타 85 이상, 조합 평가 72 이상이면 밴픽 보정."],"GorillA":["해설·분석",4,"vision","teamwork",null,85,0.8,"서포터 시야 85 이상이면 팀워크 보정."],"Helios":["해설·분석",1,"play","gank","early",85,0.8,"정글러 메이킹 85 이상이면 초반 갱킹 보정."],"Huni":["해설·분석",0,"lane","gank","early",85,0.8,"탑 라인전 85 이상이면 초반 주도권 보정."],"CptJack":["해설·분석",3,"stable","fight","late",85,0.8,"원딜 안정성 85 이상이면 후반 교전 보정."],"Ambition":["전직 프로",1,"macro","adapt",null,85,0.8,"정글러 운영 85 이상일 때 직전 세트 패배 후 대응 보정."],"Wolf":["전직 프로",4,"play","fight","mid",85,0.8,"서포터 메이킹 85 이상, 조합 평가 72 이상이면 중반 교전 보정."],"MadLife":["전직 프로",4,"play","fight","early",85,0.8,"서포터 메이킹 85 이상이면 초반 교전 보정."],"Dopa":["스트리머",2,"farm","siege","mid",85,0.8,"미드 성장 능력 85 이상이면 중반 사이드·공성 보정."],"김민교":["스트리머",null,"low","teamwork",null,82,0.75,"평균 저자원 능력 82 이상인 선수단에서 팀워크 보정."],"이상호":["스트리머",null,"stable","teamwork",null,83,0.7,"평균 안정성 83 이상인 선수단에서 팀워크 보정."],"저라뎃":["스트리머",1,"play","gank","early",85,0.8,"정글러 메이킹 85 이상이면 초반 갱킹 보정."],"괴물쥐":["스트리머",3,"farm","fight","late",85,0.8,"원딜 성장 능력 85 이상이면 후반 교전 보정."],"파카":["스트리머",null,"adapt","draftQuality",null,85,0.65,"팀 평균 적응력 85 이상이면 변칙 밴픽 보정."]};
const coaches=rows.map(([year,name,team,cost,style,trait,kind,variant])=>{
 const mallino=name==="Mallino",stats=mallino?[94,91,96,76,84,87]:normalStats(cost,style,variant),s=styles[style],special=creatorSpecials[name];
 return {id:[year??"special",name.toLowerCase(),team].join("|"),year,name,team,cost,price:cost,style,kind,stats,ovr:Math.round(avg(stats)),trait,traitText:mallino?"선발 Chovy 등록 시 감독 능력치 증폭. 조합 설계 강점과 순간 교전 약점 유지.":special?special[7]:s.trait[1],creatorType:mallino?"제작자":special?.[0]||null,weakness:mallino?"전투 디테일 부족":null,base:{...s.base},draft:[...s.draft],premium:cost>=13,historicalVerification:kind==="coach"?"pending":null};
});
const coachBudget=(spent,reserve=0)=>clamp(Math.floor(TOTAL_CAP-Math.max(0,spent)-Math.max(0,reserve)),0,MAX_COST);
const playerBudget=cost=>Math.min(PLAYER_CAP,TOTAL_CAP-clamp(Number(cost)||MIN_COST,MIN_COST,MAX_COST));
const validBudget=(spent,cost,reserve=0)=>[spent,cost,reserve].every(Number.isInteger)&&spent>=0&&reserve>=0&&cost>=MIN_COST&&cost<=MAX_COST&&spent+reserve<=PLAYER_CAP&&spent+reserve+cost<=TOTAL_CAP;
function seeded(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>{h=(h+0x6D2B79F5)|0;let t=Math.imul(h^h>>>15,h|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const tierWeights=[3,5,8,11,17,17,14,10,8,5,2];
function market(cap,seed,count=5,excluded=[]){
 cap=clamp(Math.floor(Number(cap)||0),0,MAX_COST);const rng=typeof seed==="function"?seed:seeded(seed),omit=new Set(excluded);
 let pool=coaches.filter(c=>c.cost<=cap&&!omit.has(c.id)),out=[];
 while(pool.length&&out.length<count){const tiers=[...new Set(pool.map(c=>c.cost))];let z=rng()*tiers.reduce((s,t)=>s+tierWeights[t-4],0),tier=tiers.at(-1);for(const t of tiers){z-=tierWeights[t-4];if(z<0){tier=t;break}}const group=pool.filter(c=>c.cost===tier),p=group[Math.min(group.length-1,Math.floor(rng()*group.length))];out.push(p);pool=pool.filter(c=>c.id!==p.id)}
 return out.map(c=>({...c,stats:[...c.stats],base:{...c.base},draft:[...c.draft]}));
}
function profileScore(team,k){return avg(team.map(p=>{let v=p.skills?.[k]??p.profile?.[k]??p[k]??p.rating??80;return clamp(Number.isFinite(Number(v))?Number(v):80,55,100)}))}
function fit(coach,team=[]){
 const ps=team.filter(Boolean);if(!ps.length)return 50;
 const s=styles[coach.style]||styles.balanced,all=["lane","play","fight","macro","stable","adapt","farm","vision","low"],general=avg(all.map(k=>profileScore(ps,k))),specific=avg(s.fit.map(k=>profileScore(ps,k)));
 const teammate=coach.year&&coach.kind==="coach"?ps.filter(p=>p.year===coach.year&&String(p.team).toUpperCase()===coach.team).length:0;
 return Math.round(clamp(76+(specific-general)*2.1+(specific-80)*.28+Math.min(teammate,3)*2,45,99));
}
const isMallino=c=>c.kind==="creator"&&c.name==="Mallino";
const hasChovy=team=>team.some(p=>p&&String(p.name).trim().toLowerCase()==="chovy");
function statsFor(coach,team=[]){const boost=isMallino(coach)&&hasChovy(team);return coach.stats.map((v,i)=>clamp(v+(boost?[4,4,3,1,5,4][i]:0),64,99))}
function effect(coach,team=[],context={}){
 const s=statsFor(coach,team),chem=fit(coach,team),factor=.85+(chem-50)*.005,[draft,meta,tactics,ops,people,series]=s;
 const gain=v=>clamp((v-80)*.46*factor,-3,8),phase=context.phase||"mid",kind=coach.style;
 let trait=clamp((chem-74)/18,0,1)*(coach.cost<=8?1.35:.85)+(coach.premium?.38:0);
 let gank=gain(.65*tactics+.20*ops+.15*meta),fight=gain(.55*ops+.25*tactics+.20*people),objective=gain(.55*ops+.30*meta+.15*people),siege=gain(.50*tactics+.30*ops+.20*meta),teamwork=gain(.8*people+.2*tactics),draftQuality=gain(.6*draft+.25*meta+.15*tactics),adapt=gain(.7*series+.3*tactics);
 const special=coach.kind==="creator"?creatorSpecials[coach.name]:null;if(special)trait*=.7;
 if(kind==="attack"&&phase==="early")gank+=trait;
 if(kind==="protect"&&phase==="late")fight+=trait;
 if(kind==="macro"){objective+=trait;siege+=trait*.45}
 if(kind==="side")siege+=trait;
 if(kind==="manager")teamwork+=trait;
 if(kind==="meta"||kind==="flex")draftQuality+=trait;
 if(kind==="combo"&&Number(context.composition??75)>=72){draftQuality+=trait;siege+=trait*.35}
 if(kind==="series"&&context.previousLoss)adapt+=trait;
 if(kind==="balanced"){teamwork+=trait*.5;objective+=trait*.5}
 let specialActive=false;
 if(special){
  const [,role,skill,target,when,min,bonus]=special,ps=team.filter(Boolean),player=role===null?null:ps.find(p=>p.role===role)||(ps.length===5?ps[role]:null),score=role===null?(ps.length?profileScore(ps,skill):0):player?profileScore([player],skill):0;
  const needsComp=coach.name==="포니"||coach.name==="Wolf",eligible=score>=min&&(!when||phase===when)&&(!needsComp||Number(context.composition??75)>=72)&&(target!=="adapt"||context.previousLoss);
  if(eligible){specialActive=true;const b=bonus*clamp(.8+(chem-75)*.015,.6,1.15);switch(target){case "gank":gank+=b;break;case "fight":fight+=b;break;case "objective":objective+=b;break;case "siege":siege+=b;break;case "teamwork":teamwork+=b;break;case "draftQuality":draftQuality+=b;break;case "adapt":adapt+=b;break;}}
 }
 if(isMallino(coach))fight-=.85;
 const cap=x=>Math.round(clamp(x,-3,8)*100)/100;
 return {fit:chem,stats:s,ovr:Math.round(avg(s)),traitActive:isMallino(coach)?hasChovy(team):special?specialActive:trait>0,gank:cap(gank),fight:cap(fight),objective:cap(objective),siege:cap(siege),teamwork:cap(teamwork),draftQuality:cap(draftQuality),adapt:cap(adapt)};
}
function selfCoach({name="PLAYER",cost=DEFAULT_SELF_COST,style="balanced",weights}={}){
 cost=clamp(Math.round(Number(cost)||DEFAULT_SELF_COST),MIN_COST,MAX_COST);if(!Object.hasOwn(styles,style))style="balanced";
 const stats=Array.isArray(weights)&&weights.length===6?budgetStats(cost,weights):normalStats(cost,style),s=styles[style];
 const safe=Array.from(String(name??"").replace(/[\u0000-\u001f\u007f]/g,"").trim()).slice(0,24).join("")||"PLAYER";
 return {id:"self|"+safe.toLowerCase(),year:null,name:safe,team:"CUSTOM",cost,price:cost,style,kind:"self",stats,ovr:Math.round(avg(stats)),trait:s.trait[0],traitText:s.trait[1],base:{...s.base},draft:[...s.draft],premium:cost>=13};
}
function autoSelf(team,{name="PLAYER",cost=DEFAULT_SELF_COST}={}){return Object.keys(styles).map(style=>selfCoach({name,cost,style})).sort((a,b)=>fit(b,team)-fit(a,team)||b.ovr-a.ovr||a.style.localeCompare(b.style))[0]}
function presetAtCost(preset,cost){if(cost===preset.cost)return {...preset,stats:[...preset.stats],base:{...preset.base},draft:[...preset.draft]};return selfCoach({name:preset.name,cost,style:preset.style,weights:preset.stats?.map(v=>Math.max(1,v-63))})}
function suggestedTactic(coach,team,teamRecommendation={}){const s=statsFor(coach,team),base={...coach.base},compatibility=fit(coach,team);if(compatibility<84&&(s[1]+s[2])/2>=88)for(const k of ["resource","tempo","objective","fight"])if(teamRecommendation[k]!==undefined)base[k]=teamRecommendation[k];return base}
return {PLAYER_CAP,TOTAL_CAP,MIN_COST,MAX_COST,DEFAULT_SELF_COST,STAT_NAMES,styles,coaches,statBudget,coachBudget,playerBudget,validBudget,seeded,market,fit,statsFor,effect,selfCoach,autoSelf,presetAtCost,suggestedTactic};
})();
const runCoachCoreTests07=function runCoreTests(C){
let checks=0;function assert(ok,m){checks++;if(!ok)throw Error(m)}
assert(C.coaches.length===62,"card count");assert(new Set(C.coaches.map(x=>x.id)).size===62,"unique IDs");assert(C.coaches.filter(c=>c.kind==="creator").length===19,"creator count");
for(const c of C.coaches){assert(c.stats.length===6&&c.stats.every(v=>Number.isInteger(v)&&v>=64&&v<=99),"stat limits");assert(c.name==="Mallino"||c.stats.reduce((a,b)=>a+b,0)===C.statBudget(c.cost),"stat budget");assert(c.draft.reduce((a,b)=>a+b,0)===100,"draft weights")}
for(let cap=4;cap<=14;cap++)for(let i=0;i<100;i++){const a=C.market(cap,"test-"+i),b=C.market(cap,"test-"+i);assert(a.length===5&&a.every(c=>c.cost<=cap)&&new Set(a.map(c=>c.id)).size===5,"market");assert(JSON.stringify(a)===JSON.stringify(b),"seeded reproducibility")}
for(let cost=4;cost<=14;cost++){assert(C.validBudget(C.playerBudget(cost),cost),"shared budget");assert(!C.validBudget(C.playerBudget(cost)+1,cost),"budget ceiling");for(const style of Object.keys(C.styles)){const s=C.selfCoach({cost,style,weights:[99,80,70,0,20,42]});assert(s.stats.reduce((a,b)=>a+b,0)===C.statBudget(cost),"self stat budget");assert(s.stats.every(v=>v>=64&&v<=99),"self stat limits");assert(JSON.stringify(C.presetAtCost(s,cost).stats)===JSON.stringify(s.stats),"same-cost preset")}}
const m=C.coaches.find(c=>c.name==="Mallino"),ps=Array.from({length:5},(_,i)=>({name:i===2?"Chovy":"P"+i,rating:88}));
assert(C.statsFor(m,ps).join(",")==="98,95,99,77,89,91","creator synergy");
assert(C.statsFor(m,[]).join(",")===m.stats.join(","),"no Chovy");
assert(C.statsFor(C.selfCoach({name:"Mallino"}),ps).join(",")===C.selfCoach({name:"Mallino"}).stats.join(","),"self name cannot unlock creator trait");
assert(C.effect(m,ps).fight<C.effect(m,ps).draftQuality,"creator weakness");
assert(C.market(3,"x").length===0,"below minimum");
const full=Array.from({length:5},(_,role)=>({name:"P"+role,role,rating:90,skills:Object.fromEntries(["lane","play","fight","macro","stable","adapt","farm","vision","low"].map(k=>[k,90]))}));
const weak=full.map(p=>({...p,rating:70,skills:Object.fromEntries(Object.keys(p.skills).map(k=>[k,70]))}));
for(const c of C.coaches.filter(c=>c.kind==="creator"&&c.name!=="Mallino")){
 const phases=["early","mid","late"];
 assert(phases.some(phase=>C.effect(c,full,{phase,composition:90,previousLoss:true}).traitActive),"special can activate "+c.name);
 assert(phases.every(phase=>!C.effect(c,weak,{phase,composition:90,previousLoss:true}).traitActive),"special not unconditional "+c.name);
 for(const phase of phases)for(const team of [full,weak]){const e=C.effect(c,team,{phase,composition:90,previousLoss:true});assert(["gank","fight","objective","siege","teamwork","draftQuality","adapt"].every(k=>Number.isFinite(e[k])&&e[k]>=-3&&e[k]<=8),"bounded effects "+c.name)}
}

return {checks,seededDraws:1100,cardCount:C.coaches.length,creator:C.effect(m,ps)};
};
if(typeof module!=="undefined"&&module.exports){module.exports=RTGCoach07;if(typeof require!=="undefined"&&require.main===module)console.log(runCoachCoreTests07(RTGCoach07))}
if(typeof window!=="undefined")window.RTGCoach07=RTGCoach07;
