/* Run with node dev/portrait-sources.test.js. Execute the actual resolver for every card. */
const fs=require("node:fs"),assert=require("node:assert/strict"),path=require("node:path");
const s=fs.readFileSync(path.join(__dirname,"../synergy-preview.html"),"utf8");
const code=s.slice(s.indexOf("const MAYHEM_PHOTOS="),s.indexOf("function historical(p)"));
const api=new Function(code+"\nreturn {staticPhotos09,VERIFIED_2026};")();
const raw=s.match(/const RAW=`([\s\S]*?)`;/)[1];
const players=raw.split("\n").filter(Boolean).flatMap(l=>{const [year,region,team,names]=l.split("|");return names.split(",").map((name,role)=>({name,year:+year,region,team,role}))}).concat(JSON.parse(s.match(/const RESERVES=(\[[^\n]*?\]);RTGSynergy08/)[1]));
let matched=0;for(const p of players){const a=api.staticPhotos09(p);assert(Array.isArray(a));if(a.length)matched++}
assert(Object.keys(api.VERIFIED_2026).length>=30);
assert(api.staticPhotos09({name:"Kiin",year:2026,team:"GEN",region:"LCK"}).some(a=>a.label.includes("2026")));
assert(matched>players.length*.6,"unexpected portrait-source coverage regression");
const a=s.indexOf("const RTGCoach07="),b=s.indexOf('if(typeof module!=="undefined"&&module.exports)',a);
const core=new Function(s.slice(a,b)+"\nreturn RTGCoach07")();
for(const c of core.coaches)assert(Array.isArray(api.staticPhotos09({...c,coachPhoto:true})));
console.log("Portrait resolver checked",players.length,"player cards,",core.coaches.length,"coach cards;",matched,"players with static source candidates");
