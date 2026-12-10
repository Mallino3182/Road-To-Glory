/* Production release checks. Run: node dev/production-release.test.js */
const fs=require("node:fs"),assert=require("node:assert/strict"),path=require("node:path");
const root=path.join(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const s=read("index.html"),legacy=read("legacy-v0.6.18.html"),sw=read("sw.js");
for(const m of s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Function(m[1]);new Function(sw);
assert(s.includes("<title>RTG | Road to Glory v0.7.0</title>"));assert(s.includes("const STORE='rtg-v070-save'"));assert(legacy.includes("const STORE='rtg-v060-save'"));assert(s.includes("legacy-v0.6.18.html"));assert(s.includes("(function install71()"));
const data=JSON.parse(read("assets/portraits/index.json"));for(const a of data.entries)if(a.local){const p=path.resolve(root,a.local);assert(p.startsWith(path.resolve(root,"assets/portraits")+path.sep));const bytes=fs.readFileSync(p);assert(bytes.subarray(0,4).toString()==="RIFF"&&bytes.subarray(8,12).toString()==="WEBP");if(a.sha256)assert.equal(require("node:crypto").createHash("sha256").update(bytes).digest("hex"),a.sha256)}
const fake=new Map([["rtg-v060-save","legacy"],["rtg07-synergy-preview-save",JSON.stringify({version:"0.6.3",S:{coachMode07:true},roster:Array(5).fill(null)})]]);const mig=[...s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes("function migrateRTG070"));assert(mig);new Function("localStorage",mig[1])({getItem:k=>fake.get(k)??null,setItem:(k,v)=>fake.set(k,v)});assert.equal(fake.get("rtg-v060-save"),"legacy");assert.equal(fake.get("rtg-v070-save"),fake.get("rtg07-synergy-preview-save"));
console.log("Production HTML, legacy storage, and "+data.entries.filter(a=>a.local).length+" WebP hashes verified.");
