const fs=require('node:fs'),path=require('node:path');

async function uiTests11(html){
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 const code=html.split('// LOCK11 LIVE START')[1].split('// LOCK11 LIVE END')[0];
 const setup="let S={autoRecruit62:false},run=null,running=false,restoring=false,shopMode='all',scoutPending10=false,lockedKey=null,message='',allow=false,confirmDialog73={open:false},calls=[],saves=0;const window={},key=p=>p.year+'|'+p.name,shop=[{year:2025,name:'Chovy'},{year:2018,name:'TheShy'}];let askCount=0,feedback='';const renderDraft=()=>{},persist=()=>saves++,notify73=t=>feedback=t,ask73=async(...args)=>{askCount++;calls.push(args);return allow};";
 const m=new Function(setup+code+";return {toggle:window.toggleLock,allow:v=>allow=v,state:()=>({lockedKey,askCount,calls,saves,feedback})};")();
 await m.toggle(0);assert(m.state().lockedKey==='2025|Chovy'&&m.state().feedback.includes('1/1'),'first lock');
 await m.toggle(1);assert(m.state().lockedKey==='2025|Chovy'&&m.state().askCount===1&&m.state().saves===1,'cancel keeps old lock');
 m.allow(true);await m.toggle(1);assert(m.state().lockedKey==='2018|TheShy'&&m.state().feedback.includes('Chovy 잠금 해제'),'replace lock');
 await m.toggle(1);assert(m.state().lockedKey===null&&m.state().feedback.includes('0/1'),'unlock');
 const groups=new Function(html.split('// DRAFT11 CORE START')[1].split('// DRAFT11 CORE END')[0]+';return draftGroups11')();
 const order=[0,1,1,0,0,1,1,0,0,1];let checked=0;
 for(const first of [0,1])for(const a of [[0,1,0,1],order])for(let done=0;done<=a.length;done++){
  const o=a.map(x=>x^first),g=groups(o,done);assert(g.reduce((n,x)=>n+x.count,0)===a.length,'group size');assert(g.reduce((n,x)=>n+x.done,0)===done,'completed count');const c=g.filter(x=>x.current);assert(c.length===(done<a.length?1:0),'current step');if(c.length){assert(c[0].side===o[done]&&c[0].remaining===c[0].start+c[0].count-done,'actual remaining picks')};checked++;
 }
 assert(groups(order,1).find(g=>g.current).remaining===2&&groups(order,2).find(g=>g.current).remaining===1,'double pick progress');
 assert(html.includes('id="dockCoach11"')&&html.includes("$('dockRoster').textContent=t.n+'/5'")&&!html.includes("(t.n+t.b)+'/6'")&&html.includes("$('submitCoach11').innerHTML="),'separate coach totals');
 assert(!html.includes("old?'영입 방식 선택'")&&html.includes("roster[p.role]?'교체 영입':'영입'"),'hire copy');
 assert(html.includes("const STORE='rtg-v070-save'")&&html.includes("const V='0.6.3'"),'save version unchanged');
 return {lockTransitions:4,draftOrderCases:checked,registrationSeparate:true};
}

uiTests11(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')).then(r=>console.log('UX QA:',JSON.stringify(r))).catch(e=>{console.error(e);process.exitCode=1});
