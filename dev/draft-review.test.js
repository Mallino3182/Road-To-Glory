// Run from the repository root with node dev/draft-review.test.js
const fs = require('node:fs');
const assert = require('node:assert/strict');
const source = fs.readFileSync('index.html', 'utf8');
function between(start, stop) {
  const a = source.indexOf(start), b = source.indexOf(stop, a);
  assert(a !== -1 && b > a, start);
  return source.slice(a, b);
}
const model = between('const draftData28=', 'const fitBefore28=');
const reviews = between('function stats31(', '// 관전 모드 owns');
const { odds28, pool, stats31, seasonReport31 } = new Function('mean', 'esc',
  model + between('function band31(', 'function cells31(') +
  between('function cells31(', 'function setReport31(') + reviews +
  'return {odds28,pool:draftData28.pool,stats31,seasonReport31}'
)(a => a.reduce((v, n) => v+n, 0) / a.length, s => s.replaceAll('<', '&lt;'));
assert.equal(odds28([[], []]), 50);
for (let i=0; i<50; i++) {
  const a = pool.map(p => p[i % p.length]), b = pool.map(p => p[(i+7) % p.length]);
  assert.equal(odds28([a,b],0), odds28([a,b],1));
  assert(Math.abs(100-odds28([a,b])-odds28([b,a]))<1e-7);
}
const row = (odds, win=true, manual=false, coach='cvMax') => ({win,review31:{odds,manual,coach,key:coach}});
const records = [row(55),row(61,false),row(57),row(45),row(50)];
assert.equal(stats31(records).grade,'S');
assert.equal(stats31(records.slice(0,4)).grade,'집계 중');
for (const [v,grade] of [[55,'A'],[54.9,'B'],[45.1,'B'],[45,'C']]) {
  assert.equal(stats31([row(v),...Array(4).fill(row(50))]).grade,grade);
}
const html = seasonReport31([...records,row(57,true,true),row(45,false,false,'<staff>'),{}]);
for(const label of ['밴픽 S','66.7%','1승 0패','2승 1패','&lt;staff','직접 참여','해당 세트 없음','이전 세트 1개']) {
  assert(html.includes(label), label);
}
assert(!html.includes('NaN') && !html.includes('<staff>'));
assert.equal(seasonReport31([{}]),'');
console.log('Draft side symmetry, ratings, manual play, transfers and legacy records verified.');
