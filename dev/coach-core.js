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
const costCurve=[64,70,74,79,84,87,89,91,93,95,96];
const statBudget=cost=>6*costCurve[clamp(Math.round(cost),4,14)-4];
function normalStats(cost,style,variation=[]){
 const center=statBudget(cost)/6,vals=styles[style].offset.map((v,i)=>clamp(Math.round(center+v+(variation[i]||0)),45,99));
 let delta=statBudget(cost)-vals.reduce((a,b)=>a+b,0);
 while(delta){let order=vals.map((_,i)=>i).sort((a,b)=>delta>0?vals[a]-vals[b]:vals[b]-vals[a]),i=order.find(i=>delta>0?vals[i]<99:vals[i]>45);if(i===undefined)break;vals[i]+=Math.sign(delta);delta-=Math.sign(delta)}
 return vals;
}
function budgetStats(cost,weights){
 const floor=Math.max(45,costCurve[cost-4]-22),out=Array(6).fill(floor),w=weights.map(v=>clamp(Number(v)||0,0,100)+1),target=statBudget(cost);
 while(out.reduce((a,b)=>a+b,0)<target){let ix=-1,best=-Infinity;for(let i=0;i<6;i++)if(out[i]<99){let q=w[i]/(out[i]-floor+1);if(q>best){best=q;ix=i}}if(ix<0)break;out[ix]++}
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
,
[null,"Score","STAFF",13,"macro","정교한 동선","coach",[]],
[null,"Tabe","STAFF",13,"combo","밴픽의 문법","coach",[]],
[null,"Bengi","STAFF",12,"series","세트의 해답","coach",[]],
[null,"Reapered","STAFF",12,"flex","전술의 자유","coach",[]],
[null,"Dylan Falco","STAFF",12,"meta","메타의 지도","coach",[]],
[null,"Mata","STAFF",11,"macro","시야의 설계","coach",[]],
[null,"Cain","STAFF",11,"protect","후반의 완성","coach",[]],
[null,"Hirai","STAFF",11,"manager","선수단의 결속","coach",[]],
[null,"DanDy","STAFF",11,"attack","정글 설계","coach",[]],
[null,"YoungBuck","STAFF",11,"balanced","챔피언십 플랜","coach",[]],
[null,"cvMax","STAFF",10,"attack","원석의 발견","coach",[]],
[null,"Ryu","STAFF",10,"combo","미드의 연결","coach",[]],
[null,"Heart","STAFF",10,"manager","다섯 개의 심장","coach",[]],
[null,"Acorn","STAFF",10,"side","사이드의 해답","coach",[]],
[null,"OnAir","STAFF",10,"macro","운영의 기본","coach",[]],
[null,"cCarter","STAFF",10,"manager","왕조의 기반","coach",[]],
[null,"Easyhoon","STAFF",9,"meta","차분한 분석","coach",[]],
[null,"Museong","STAFF",9,"combo","조합 실험실","coach",[]],
[null,"Minit","STAFF",9,"flex","유연한 대응","coach",[]],
[null,"Reignover","STAFF",9,"attack","정글의 첫 설계","coach",[]],
[null,"Mithy","STAFF",9,"protect","바텀 보호망","coach",[]],
[null,"YamatoCannon","STAFF",9,"series","시리즈의 연설","coach",[]],
[null,"Peter Dun","STAFF",9,"manager","신인 발굴","coach",[]],
[null,"Mac","STAFF",9,"flex","전술의 변주","coach",[]],
[null,"Moment","STAFF",8,"combo","선택의 순간","coach",[]],
[null,"Sky","STAFF",8,"meta","메타 연습장","coach",[]],
[null,"Sonstar","STAFF",8,"protect","성장의 시간","coach",[]],
[null,"Zaboutine","STAFF",7,"series","다음 세트","coach",[]],
[null,"Locodoco","STAFF",9,"attack","초반의 파동","coach",[]],
[null,"Kkramer","STAFF",8,"protect","바텀의 균형","coach",[]],
[null,"Khan","STAFF",9,"side","탑의 주도권","coach",[]],
[null,"Flame","CREATOR",9,"side","상체의 압박","creator",[]],
[null,"CuVee","CREATOR",8,"side","묵직한 사이드","creator",[]],
[null,"Shy","CREATOR",8,"manager","저자원의 미학","creator",[]],
[null,"GBM","CREATOR",8,"flex","변칙의 미드","creator",[]],
[null,"Bang","CREATOR",9,"protect","캐리의 안정감","creator",[]],
[null,"PraY","CREATOR",9,"protect","궁극의 거리","creator",[]],
[null,"InSec","CREATOR",9,"attack","역전의 진입","creator",[]],
[null,"랄로","CREATOR",7,"flex","변수의 계산","creator",[]],
[null,"피닉스박","CREATOR",8,"meta","솔랭의 해석","creator",[]],
[null,"과로사","CREATOR",6,"attack","빠른 템포","creator",[]],
[null,"한동숙","CREATOR",6,"manager","팀의 사기","creator",[]],
[null,"감스트","CREATOR",5,"series","극장 경기","creator",[]],
[null,"서새봄","CREATOR",4,"manager","장기전의 인내","creator",[]],
[null,"전용준","CREATOR",6,"series","결승전의 열기","creator",[]],
[null,"성승헌","CREATOR",6,"balanced","흐름의 해설","creator",[]],
[null,"우왁굳","CREATOR",7,"manager","팀 빌딩 프로젝트","creator",[]],
[null,"침착맨","CREATOR",4,"flex","침착한 선택","creator",[]],
[null,"풍월량","CREATOR",4,"series","끝까지 가는 경기","creator",[]],
[null,"녹두로","CREATOR",6,"series","재도전의 기술","creator",[]],
[null,"김도","CREATOR",5,"flex","예상 밖의 변수","creator",[]],
[null,"소니쇼","CREATOR",5,"manager","유쾌한 결속","creator",[]],
[null,"소풍왔니","CREATOR",5,"protect","성장 계획","creator",[]],
[null,"강지","CREATOR",7,"manager","별들의 리더","creator",[]],
[null,"진영준","CREATOR",5,"attack","정글 집중 분석","creator",[]],
[null,"Caedrel","CREATOR",10,"meta","실시간 전술 분석","creator",[]],
[null,"IWDominate","CREATOR",9,"attack","정글 메타","creator",[]],
[null,"Kobe","CREATOR",8,"macro","협곡의 해설","creator",[]],
[null,"Jatt","CREATOR",10,"meta","데이터와 경기","creator",[]],
[null,"Deficio","CREATOR",9,"macro","유럽의 운영","creator",[]],
[null,"CaptainFlowers","CREATOR",7,"attack","교전의 열기","creator",[]],
[null,"롤박사 해도리","CREATOR",7,"meta","패치 연구","creator",[]],
[null,"프로관전러 P.S.","CREATOR",9,"meta","승률 분석","creator",[]],
[null,"Dobby 도비","CREATOR",7,"flex","장인 연구","creator",[]],
[null,"땅우양","CREATOR",7,"protect","원딜 강의","creator",[]],
[null,"롤교매누이","CREATOR",6,"combo","해외 전술 탐구","creator",[]],
[null,"롤읽남","CREATOR",6,"meta","경기 읽기","creator",[]],
[null,"검을뽑아라","CREATOR",5,"attack","명장면 재구성","creator",[]],
[null,"롤모델","CREATOR",5,"combo","명장면 분석","creator",[]],
[null,"롤 사관학교","CREATOR",7,"manager","기본기 교육","creator",[]],
[null,"롤한입","CREATOR",5,"meta","한입 분석","creator",[]],
[null,"롤데리아","CREATOR",5,"flex","협곡 하이라이트","creator",[]],
[null,"아이리 칸나","CREATOR",7,"attack","전설의 스텔라","creator",[]],
[null,"아야츠노 유니","CREATOR",7,"manager","유니버스의 중심","creator",[]],
[null,"사키하네 후야","CREATOR",5,"protect","고요한 용의 전략","creator",[]],
[null,"시라유키 히나","CREATOR",6,"series","눈꽃의 집중","creator",[]],
[null,"네네코 마시로","CREATOR",5,"flex","와플 전략","creator",[]],
[null,"아카네 리제","CREATOR",6,"attack","폭발적인 교전","creator",[]],
[null,"아라하시 타비","CREATOR",6,"meta","변수 탐험가","creator",[]],
[null,"텐코 시부키","CREATOR",5,"flex","여우의 변수","creator",[]],
[null,"아오쿠모 린","CREATOR",5,"meta","구름의 분석","creator",[]],
[null,"하나코 나나","CREATOR",5,"attack","토끼의 진격","creator",[]],
[null,"유즈하 리코","CREATOR",5,"side","용사의 진격","creator",[]],
[null,"시즈키 토아","CREATOR",4,"series","어비스의 첫 장","creator",[]],
[null,"코가네 랑","CREATOR",4,"attack","황금의 기세","creator",[]],
[null,"하나요 히요리","CREATOR",4,"protect","꽃의 보호막","creator",[]],
[null,"토키노 메리","CREATOR",4,"macro","시간의 설계","creator",[]],
[null,"허니츄러스","CREATOR",6,"attack","달콤한 진입","creator",[]],
[null,"담유이","CREATOR",5,"protect","포근한 후반","creator",[]],
[null,"디디디용","CREATOR",5,"attack","용의 돌진","creator",[]],
[null,"오화요","CREATOR",5,"macro","화려한 운영","creator",[]],
[null,"아야","CREATOR",6,"flex","변칙의 합주","creator",[]],
[null,"망내","CREATOR",5,"manager","막내의 결속","creator",[]],
[null,"아리사","CREATOR",7,"attack","보랏빛 캐리","creator",[]],
[null,"카린","CREATOR",5,"protect","차분한 지원","creator",[]],
[null,"에리스","CREATOR",5,"combo","조합의 선율","creator",[]],
[null,"엘리","CREATOR",5,"flex","별빛의 변수","creator",[]],
[null,"아이네","CREATOR",5,"manager","조화로운 팀워크","creator",[]],
[null,"징버거","CREATOR",5,"protect","성장의 응원","creator",[]],
[null,"릴파","CREATOR",6,"attack","무대의 에너지","creator",[]],
[null,"주르르","CREATOR",5,"flex","유쾌한 변수","creator",[]],
[null,"고세구","CREATOR",6,"series","끝까지 가는 무대","creator",[]],
[null,"비챤","CREATOR",6,"combo","하모니 전략","creator",[]],
[null,"호날두","CREATOR",12,"series","불굴의 승부욕","creator",[]],
[null,"텔론","CREATOR",6,"flex","변수의 실험","creator",[]],
[null,"악어","CREATOR",6,"manager","연합의 리더","creator",[]],
[null,"따효니","CREATOR",5,"series","다음 판의 해답","creator",[]],
[null,"얍얍","CREATOR",5,"side","사이드의 변수","creator",[]],
[null,"룩삼","CREATOR",6,"combo","조합의 리듬","creator",[]],
[null,"철면수심","CREATOR",5,"macro","안정적인 운영","creator",[]],
[null,"김진우","CREATOR",6,"attack","빠른 진입","creator",[]],
[null,"김성회","CREATOR",6,"meta","판을 읽는 분석","creator",[]],
[null,"타요","CREATOR",5,"manager","팀의 조율","creator",[]],
[null,"킴성태","CREATOR",5,"attack","과감한 돌파","creator",[]],
[null,"남봉","CREATOR",5,"flex","유연한 선택","creator",[]],
[null,"탬탬버린","CREATOR",5,"manager","함께하는 팀","creator",[]],
[null,"꽃핀","CREATOR",5,"protect","후반의 응원","creator",[]],
[null,"마왕루야","CREATOR",6,"attack","왕의 기세","creator",[]],
[null,"코렛트","CREATOR",5,"flex","변칙적인 선택","creator",[]],
[null,"김뿡","CREATOR",5,"combo","협력의 연결","creator",[]],
[null,"릴카","CREATOR",5,"series","집중의 순간","creator",[]],
[null,"연두부","CREATOR",4,"protect","차분한 성장","creator",[]],
[null,"다주","CREATOR",5,"macro","단단한 운영","creator",[]],
[null,"쫀득","CREATOR",5,"combo","결속의 힘","creator",[]],
[null,"홍방장","CREATOR",5,"manager","팀의 기본","creator",[]],
[null,"메시","CREATOR",4,"flex","JOAT 챌린지","creator",[]]
];
// CREATOR card roles describe public broadcast backgrounds; mechanics are fictional.
const creatorSpecials={"CloudTemplar":["해설·분석",1,"vision","objective","mid",85,0.7,"정글러 시야 능력 85 이상이면 중반 오브젝트 보정."],"LS":["해설·분석",null,"adapt","draftQuality",null,85,0.65,"선수단 평균 적응력 85 이상이면 밴픽 평가 보정."],"강퀴":["해설·분석",0,"lane","siege","mid",85,0.8,"탑 라인전 85 이상이면 중반 사이드·공성 보정."],"빛돌":["해설·분석",null,"adapt","draftQuality",null,85,0.65,"팀 평균 적응력 85 이상이면 밴픽 분석 보정."],"포니":["해설·분석",null,"fight","draftQuality",null,85,0.7,"팀 평균 한타 85 이상, 조합 평가 72 이상이면 밴픽 보정."],"GorillA":["해설·분석",4,"vision","teamwork",null,85,0.8,"서포터 시야 85 이상이면 팀워크 보정."],"Helios":["해설·분석",1,"play","gank","early",85,0.8,"정글러 메이킹 85 이상이면 초반 갱킹 보정."],"Huni":["해설·분석",0,"lane","gank","early",85,0.8,"탑 라인전 85 이상이면 초반 주도권 보정."],"CptJack":["해설·분석",3,"stable","fight","late",85,0.8,"원딜 안정성 85 이상이면 후반 교전 보정."],"Ambition":["전직 프로",1,"macro","adapt",null,85,0.8,"정글러 운영 85 이상일 때 직전 세트 패배 후 대응 보정."],"Wolf":["전직 프로",4,"play","fight","mid",85,0.8,"서포터 메이킹 85 이상, 조합 평가 72 이상이면 중반 교전 보정."],"MadLife":["전직 프로",4,"play","fight","early",85,0.8,"서포터 메이킹 85 이상이면 초반 교전 보정."],"Dopa":["스트리머",2,"farm","siege","mid",85,0.8,"미드 성장 능력 85 이상이면 중반 사이드·공성 보정."],"김민교":["스트리머",null,"low","teamwork",null,82,0.75,"평균 저자원 능력 82 이상인 선수단에서 팀워크 보정."],"이상호":["스트리머",null,"stable","teamwork",null,83,0.7,"평균 안정성 83 이상인 선수단에서 팀워크 보정."],"저라뎃":["스트리머",1,"play","gank","early",85,0.8,"정글러 메이킹 85 이상이면 초반 갱킹 보정."],"괴물쥐":["스트리머",3,"farm","fight","late",85,0.8,"원딜 성장 능력 85 이상이면 후반 교전 보정."],"파카":["스트리머",null,"adapt","draftQuality",null,85,0.65,"팀 평균 적응력 85 이상이면 변칙 밴픽 보정."]};

// RTG coach values are fictional. All entries share the same in-game card type.
// New single-card entries avoid claiming current/historical affiliation.
// Roster references: https://stellive.me/ ; https://note.com/bravegroup/n/nb5fb9572041f
// https://www.youtube.com/channel/UC4fuIYuwKAIw_cW7hP6jf2w
// https://www.youtube.com/@Aesther_Arisa ; https://www.youtube.com/channel/UCmblbE_WxTaFWcMEGFJ_97w
// https://hpmp.gg/lol/videos?kind=live ; https://www.youtube.com/channel/UCM81CAJ2_Y42-bvK1OQnAAA
const customStats12={"cvMax":[89,86,94,81,80,86],"진영준":[70,82,78,85,50,65],"롤박사 해도리":[78,84,80,70,70,74],"프로관전러 P.S.":[85,92,87,80,78,82],"Dobby 도비":[79,85,83,71,70,74],"땅우양":[76,82,78,83,73,76],"롤교매누이":[77,79,82,66,63,65],"롤읽남":[77,81,77,66,64,67],"검을뽑아라":[65,67,72,70,55,55],"롤모델":[68,71,71,62,56,62],"호날두":[85,79,90,91,99,96],"메시":[45,45,50,53,57,56],"Mallino":[91,87,93,68,78,87]};
const coachAliases12={"호날두":["Cristiano Ronaldo","Ronaldo","CR7","크리스티아누 호날두"],"메시":["Lionel Messi","Messi","리오넬 메시"],"Dobby 도비":["Dobby","도비"],"프로관전러 P.S.":["PS","P.S","프로관전러"],"cvMax":["씨맥","김대호"],"진영준":["정글선생 진 영준"],"강지":["Gang Zi"],"아야":["AyaUke","아야 AyaUke"]};
const newNames12=new Set(["Score","Tabe","Bengi","Reapered","Dylan Falco","Mata","Cain","Hirai","DanDy","YoungBuck","cvMax","Ryu","Heart","Acorn","OnAir","cCarter","Easyhoon","Museong","Minit","Reignover","Mithy","YamatoCannon","Peter Dun","Mac","Moment","Sky","Sonstar","Zaboutine","Locodoco","Kkramer","Khan","Flame","CuVee","Shy","GBM","Bang","PraY","InSec","랄로","피닉스박","과로사","한동숙","감스트","서새봄","전용준","성승헌","우왁굳","침착맨","풍월량","녹두로","김도","소니쇼","소풍왔니","강지","진영준","Caedrel","IWDominate","Kobe","Jatt","Deficio","CaptainFlowers","롤박사 해도리","프로관전러 P.S.","Dobby 도비","땅우양","롤교매누이","롤읽남","검을뽑아라","롤모델","롤 사관학교","롤한입","롤데리아","아이리 칸나","아야츠노 유니","사키하네 후야","시라유키 히나","네네코 마시로","아카네 리제","아라하시 타비","텐코 시부키","아오쿠모 린","하나코 나나","유즈하 리코","시즈키 토아","코가네 랑","하나요 히요리","토키노 메리","허니츄러스","담유이","디디디용","오화요","아야","망내","아리사","카린","에리스","엘리","아이네","징버거","릴파","주르르","고세구","비챤","호날두","메시","텔론","악어","따효니","얍얍","룩삼","철면수심","김진우","김성회","타요","킴성태","남봉","탬탬버린","꽃핀","마왕루야","코렛트","김뿡","릴카","연두부","다주","쫀득","홍방장"]);
const specialByStyle12={
 balanced:[null,"stable","teamwork",null,82,.6,"평균 안정성 82 이상이면 팀워크 보정."],
 meta:[null,"adapt","draftQuality",null,83,.75,"평균 적응력 83 이상이면 밴픽 보정."],
 combo:[null,"fight","draftQuality",null,83,.7,"평균 한타 83 이상이면 조합 설계 보정."],
 attack:[1,"play","gank","early",82,.8,"정글 메이킹 82 이상이면 초반 갱킹 보정."],
 protect:[3,"stable","fight","late",82,.8,"원딜 안정성 82 이상이면 후반 교전 보정."],
 macro:[1,"vision","objective","mid",82,.75,"정글 시야 82 이상이면 중반 오브젝트 보정."],
 side:[0,"lane","siege","mid",82,.8,"탑 라인전 82 이상이면 중반 공성 보정."],
 manager:[null,"low","teamwork",null,80,.8,"평균 저자원 80 이상이면 팀워크 보정."],
 series:[null,"adapt","adapt",null,80,.8,"평균 적응력 80 이상, 직전 세트 패배 후 대응 보정."],
 flex:[null,"adapt","draftQuality",null,80,.65,"평균 적응력 80 이상이면 변칙 밴픽 보정."]
};
const customTrait12={
 Mallino:"Chovy가 선발에 등록되면 감독 능력치가 OVR 98로 각성합니다. 가상 RTG 설정.",
 "진영준":"T1/SKT 선수와 함께하면 강화, Doran이 선발이면 다른 조건보다 우선해 역상성. RTG 가상 밸런스.",
 cvMax:"2018~2019 GRF 또는 2020 DRX Chovy와 함께하면 강화. 저코스트 선수 육성.",
 "호날두":"직전 세트 패배 후 다전제 대응 강화. RTG 가상 특별 카드.",
 "메시":"[RTG 가상 패러디 · 실제 인물에 대한 사실 주장 아님] 약물 버프(가상 아이템): 초반 보정, 중반 감소, 후반 소멸. 심판과의 친밀(가상 판정): 불리한 교전·오브젝트 판정 12% 재추첨. 주급 파라오: 시즌 중 이적시장 후보 5명→3명. 협회와의 유대감: 국제대회 한정 추가 보정."
};
const getSpecial12=c=>c.name==="메시"?null:creatorSpecials[c.name]||(newNames12.has(c.name)?["",...specialByStyle12[c.style]]:null);

const coaches=rows.map(([year,name,team,cost,style,trait,kind,variant])=>{
 const mallino=name==="Mallino",stats=customStats12[name]?[...customStats12[name]]:normalStats(cost,style,variant),s=styles[style],special=getSpecial12({name,style});
 return {id:[year??"special",name.toLowerCase(),team].join("|"),year,name,team,cost,price:cost,style,kind,stats,ovr:Math.round(avg(stats)),trait,traitText:customTrait12[name]||(special?special[7]:s.trait[1]),aliases:coachAliases12[name]||[],customStats:!!customStats12[name],creatorType:mallino?"제작자":special?.[0]||null,weakness:mallino?"각성 전 경기 운영 약점":null,base:{...s.base},draft:[...s.draft],premium:cost>=13,historicalVerification:kind==="coach"?"pending":null};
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
function statsFor(coach,team=[]){
 if(isMallino(coach))return hasChovy(team)?[99,99,99,94,99,99]:[...customStats12.Mallino];
 const ps=team.filter(Boolean),n=p=>String(p.name).trim().toLowerCase();
 let boost=null;
 if(coach.kind!=="self"&&coach.name==="진영준")boost=ps.some(p=>n(p)==="doran")?[-12,-14,-14,-15,-15,-14]:ps.some(p=>["T1","SKT"].includes(p.team))?[8,12,10,12,4,8]:null;
 if(coach.kind!=="self"&&coach.name==="cvMax"&&ps.some(p=>n(p)==="chovy"&&((p.team==="GRF"&&[2018,2019].includes(p.year))||(p.team==="DRX"&&p.year===2020))))boost=[6,4,5,3,7,5];
 return coach.stats.map((v,i)=>clamp(v+(boost?.[i]||0),35,99));
}
function effect(coach,team=[],context={}){
 const s=statsFor(coach,team),chem=fit(coach,team),factor=.85+(chem-50)*.005,[draft,meta,tactics,ops,people,series]=s;
 const gain=v=>clamp((v-80)*.46*factor,-3,8),phase=context.phase||"mid",kind=coach.style;
 let trait=clamp((chem-74)/18,0,1)*(coach.cost<=8?1.35:.85)+(coach.premium?.38:0);
 let gank=gain(.65*tactics+.20*ops+.15*meta),fight=gain(.55*ops+.25*tactics+.20*people),objective=gain(.55*ops+.30*meta+.15*people),siege=gain(.50*tactics+.30*ops+.20*meta),teamwork=gain(.8*people+.2*tactics),draftQuality=gain(.6*draft+.25*meta+.15*tactics),adapt=gain(.7*series+.3*tactics);
 const special=coach.kind==="self"||coach.kind==="fictional"?null:getSpecial12(coach);if(special)trait*=.7;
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
 if(isMallino(coach)&&!hasChovy(team))fight-=.85;
 if(coach.kind!=="self"&&coach.name==="cvMax"&&team.filter(p=>p&&Number(p.baseCost08??p.cost)<=7).length>=2)teamwork+=.5;
 const messi=coach.kind==="creator"&&coach.name==="메시";let eventRetry=0;if(messi){const boost=phase==="early"?2.6:phase==="mid"?.7:0;gank+=boost;fight+=boost;objective+=boost*.5;if(context.international){gank+=.6;fight+=.6;objective+=.6;draftQuality+=.6;adapt+=.6}eventRetry=.12;}
 const cap=x=>Math.round(clamp(x,-3,8)*100)/100;
 return {fit:chem,stats:s,ovr:Math.round(avg(s)),eventRetry,traitActive:messi?true:isMallino(coach)?hasChovy(team):special?specialActive:trait>0,gank:cap(gank),fight:cap(fight),objective:cap(objective),siege:cap(siege),teamwork:cap(teamwork),draftQuality:cap(draftQuality),adapt:cap(adapt)};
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
assert(C.coaches.length===188,"card count");assert(new Set(C.coaches.map(x=>x.id)).size===188,"unique IDs");assert(C.coaches.filter(c=>c.kind==="creator").length===114,"creator count");
for(const c of C.coaches){assert(c.stats.length===6&&c.stats.every(v=>Number.isInteger(v)&&v>=45&&v<=99),"stat limits");assert(c.customStats||c.stats.reduce((a,b)=>a+b,0)===C.statBudget(c.cost),"stat budget");assert(c.draft.reduce((a,b)=>a+b,0)===100,"draft weights")}
for(let cap=4;cap<=14;cap++)for(let i=0;i<100;i++){const a=C.market(cap,"test-"+i),b=C.market(cap,"test-"+i);assert(a.length===5&&a.every(c=>c.cost<=cap)&&new Set(a.map(c=>c.id)).size===5,"market");assert(JSON.stringify(a)===JSON.stringify(b),"seeded reproducibility")}
for(let cost=4;cost<=14;cost++){assert(C.validBudget(C.playerBudget(cost),cost),"shared budget");assert(!C.validBudget(C.playerBudget(cost)+1,cost),"budget ceiling");for(const style of Object.keys(C.styles)){const s=C.selfCoach({cost,style,weights:[99,80,70,0,20,42]});assert(s.stats.reduce((a,b)=>a+b,0)===C.statBudget(cost),"self stat budget");assert(s.stats.every(v=>v>=45&&v<=99),"self stat limits");assert(JSON.stringify(C.presetAtCost(s,cost).stats)===JSON.stringify(s.stats),"same-cost preset")}}
const m=C.coaches.find(c=>c.name==="Mallino"),ps=Array.from({length:5},(_,i)=>({name:i===2?"Chovy":"P"+i,rating:88}));
assert(C.statsFor(m,ps).join(",")==="99,99,99,94,99,99","creator synergy");
assert(C.statsFor(m,[]).join(",")===m.stats.join(","),"no Chovy");
assert(C.statsFor(C.selfCoach({name:"Mallino"}),ps).join(",")===C.selfCoach({name:"Mallino"}).stats.join(","),"self name cannot unlock creator trait");
assert(C.effect(m,ps).fight<C.effect(m,ps).draftQuality,"creator weakness");
assert(C.market(3,"x").length===0,"below minimum");
const full=Array.from({length:5},(_,role)=>({name:"P"+role,role,rating:90,skills:Object.fromEntries(["lane","play","fight","macro","stable","adapt","farm","vision","low"].map(k=>[k,90]))}));
const weak=full.map(p=>({...p,rating:70,skills:Object.fromEntries(Object.keys(p.skills).map(k=>[k,70]))}));
for(const c of C.coaches.filter(c=>c.kind==="creator"&&c.name!=="Mallino"&&c.name!=="메시")){
 const phases=["early","mid","late"];
 assert(phases.some(phase=>C.effect(c,full,{phase,composition:90,previousLoss:true}).traitActive),"special can activate "+c.name);
 assert(phases.every(phase=>!C.effect(c,weak,{phase,composition:90,previousLoss:true}).traitActive),"special not unconditional "+c.name);
 for(const phase of phases)for(const team of [full,weak]){const e=C.effect(c,team,{phase,composition:90,previousLoss:true});assert(["gank","fight","objective","siege","teamwork","draftQuality","adapt"].every(k=>Number.isFinite(e[k])&&e[k]>=-3&&e[k]<=8),"bounded effects "+c.name)}
}

const jin=C.coaches.find(c=>c.name==="진영준"),cr=C.coaches.find(c=>c.name==="호날두"),lm=C.coaches.find(c=>c.name==="메시"),cv=C.coaches.find(c=>c.name==="cvMax");
assert(C.statsFor(jin,[{name:"Doran",team:"T1"}]).join(",")==="58,68,64,70,35,51","Doran overrides T1");
assert(C.statsFor(jin,[{name:"Faker",team:"T1"}]).join(",")==="78,94,88,97,54,73","T1 boost");
assert(C.statsFor(cv,[{name:"Chovy",year:2019,team:"GRF"}]).join(",")==="95,90,99,84,87,91","cvMax history");
assert(cr.cost===12&&cr.ovr===90&&lm.cost===4&&lm.ovr===51,"special cards");
assert(lm.trait==="JOAT 챌린지"&&lm.traitText.includes("주급 파라오"),"Messi parody card text");
assert(C.effect(lm,full,{phase:"early"}).fight>C.effect(lm,full,{phase:"late"}).fight,"Messi early boost");
assert(C.effect(lm,full,{phase:"mid",international:true}).fight>C.effect(lm,full,{phase:"mid",international:false}).fight,"Messi international bonus");
assert(C.effect(lm,full,{phase:"early"}).eventRetry===.12&&C.effect(cr,full,{phase:"early"}).eventRetry===0,"Messi retry modifier");
for(const c of C.coaches)for(const t of [full,weak,ps,[]])for(const phase of ["early","mid","late"]){const e=C.effect(c,t,{phase,composition:90,previousLoss:true});assert(["gank","fight","objective","siege","teamwork","draftQuality","adapt"].every(k=>Number.isFinite(e[k])&&e[k]>=-3&&e[k]<=8),"effect limits "+c.name)}
return {checks,seededDraws:1100,cardCount:C.coaches.length,creator:C.effect(m,ps)};
};
if(typeof module!=="undefined"&&module.exports){module.exports=RTGCoach07;if(typeof require!=="undefined"&&require.main===module)console.log(runCoachCoreTests07(RTGCoach07))}
if(typeof window!=="undefined")window.RTGCoach07=RTGCoach07;
