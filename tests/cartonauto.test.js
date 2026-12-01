// v3.15 · Carton Auto: the biggest carton innermost against the head of the container, every pocket filled, no hole inside the load · engine + WH Calculate.
// Engine cases are hand-calculated (millimetres) — the expected numbers are NOT taken from the code.
// Run: node tests/cartonauto.test.js
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const TH=/[฀-๿]/,tick=(ms=40)=>new Promise(r=>setTimeout(r,ms));
const a0=html.indexOf('/*CARTONAUTO-BEGIN*/'),b0=html.indexOf('/*CARTONAUTO-END*/');
if(a0<0||b0<0){console.log('FAIL engine markers not found in index.html');process.exit(1)}
const CA=new Function(html.slice(a0,b0)+';return CartonAuto')();
const overlap=st=>{for(let i=0;i<st.length;i++)for(let j=i+1;j<st.length;j++){const a=st[i],b=st[j];if(a.x<b.x+b.along&&b.x<a.x+a.along&&a.y<b.y+b.across&&b.y<a.y+a.across)return true}return false};
const inBox=(st,box)=>st.every(s=>s.x>=0&&s.y>=0&&s.x+s.along<=box.L&&s.y+s.across<=box.W);

// ================= ENGINE =================
{
  // T1 · a carton that tiles the floor exactly: 500 x 250 x 250 in 2,000 x 1,000 x 1,000 -> 4 layers, 4 across, 4 walls = 16 stacks = 64 cartons
  const box={L:2000,W:1000,H:1000};
  let r=CA.pack(box,[{id:'X',l:500,w:250,h:250,n:64,m:5}]);
  ok(r.over===0&&r.stacks.length===16&&r.items[0].layers===4&&r.len===2000&&r.holes===0&&r.side===0&&r.tail===0&&r.cover===2000*1000,'T1 exact fit: 64 cartons = 16 stacks of 4 layers fill 2,000 x 1,000 mm, no hole, no side strip, no open end');
  r=CA.pack(box,[{id:'X',l:500,w:250,h:250,n:65,m:5}]);
  ok(r.items[0].placed===64&&r.over===1,'T1 the 65th carton has no room (1 CTN outside), the other 64 are placed');
  r=CA.pack(box,[{id:'X',l:500,w:250,h:250,n:61,m:5}]);
  ok(r.stacks.length===16&&r.items[0].partial===1&&r.items[0].placed===61&&r.over===0,'T1 61 cartons = 15 full stacks + 1 stack of 1 layer (the last stack is the short one)');

  // T2 · pocket: X 600 x 400 x 500 (2 layers) is the biggest; the strip beside it (200 wide) is filled by 3 stacks of the small Y (200 x 200 x 500) before the load grows
  const bx={L:1000,W:1000,H:1000};
  r=CA.pack(bx,[{id:'Y',l:200,w:200,h:500,n:6,m:1},{id:'X',l:600,w:400,h:500,n:4,m:2}]);   // the small Model is listed FIRST on purpose
  const X=r.stacks.filter(s=>s.id==='X'),Y=r.stacks.filter(s=>s.id==='Y');
  ok(r.order[0]===1&&r.items[1].x0===0,'T2 the biggest carton (X) is placed first although it is listed second, and starts at the head (x = 0)');
  ok(r.len===600&&r.holes===0&&r.side===0&&r.tail===0&&r.cover===600*1000&&r.over===0,'T2 the whole load is 600 mm long: 2 stacks of X (800 mm wide) + 3 stacks of Y in the 200 mm strip, no hole at all');
  ok(X.length===2&&X.every(s=>s.o==='D'&&s.x===0&&s.y<800)&&Y.length===3&&Y.every(s=>s.y===800&&s.x+s.along<=600),'T2 X stands in two columns at the head, Y fills the strip beside it (y = 800 – 1,000 mm) instead of starting behind X');
  const rr=CA.pack(bx,[{id:'X',l:600,w:400,h:500,n:4,m:2},{id:'Y',l:200,w:200,h:500,n:6,m:1}]);
  ok(rr.len===r.len&&rr.stacks.length===r.stacks.length&&rr.items[0].x0===0,'T3 the order in the shipment does not change the layout');

  // T4 · door and interior
  const bd={L:2000,W:1000,H:1000,doorW:350,doorH:600};
  r=CA.pack(bd,[{id:'T',l:500,w:300,h:700,n:10,m:1},{id:'U',l:2100,w:300,h:100,n:3,m:1},{id:'V',l:500,w:300,h:100,n:20,m:1}]);
  ok(r.items[0].ok===false&&r.items[0].why==='door'&&r.items[0].over===10&&r.items[0].placed===0,'T4 a carton 700 mm high does not pass a door 600 mm high: not planned, all 10 CTN outside');
  ok(r.items[1].ok===false&&r.items[1].why==='interior'&&r.items[1].over===3,'T4 a carton longer than the container (2,100 > 2,000 mm) is "interior"');
  ok(r.items[2].ok&&r.stacks.filter(s=>s.id==='V').every(s=>s.o==='D'),'T4 door width 350: only the orientation with the 300 side across passes the door, every stack of V uses it');

  // T5 · layer cap, partial stack · T6 · fixed direction · T7 · too much
  r=CA.pack(box,[{id:'X',l:500,w:250,h:250,n:9,cap:2,m:1}]);
  ok(r.items[0].layers===2&&r.items[0].geo===4&&r.stacks.length===5&&r.items[0].partial===1&&r.items[0].placed===9,'T5 cap 2 layers (height would allow 4): 9 cartons = 4 stacks of 2 + 1 stack of 1');
  r=CA.pack(box,[{id:'X',l:500,w:250,h:250,n:20,turn:false,m:1}]);
  ok(r.stacks.every(s=>s.o==='D')&&r.items[0].nW===0,'T6 "not turned": carton D stays along the container length for every stack');
  r=CA.pack(bx,[{id:'Z',l:500,w:500,h:500,n:20,m:1}]);
  ok(r.items[0].placed===8&&r.over===12&&r.len===1000&&r.stacks.length===4,'T7 1,000 x 1,000 x 1,000 holds 4 stacks of 2 = 8 cartons: 8 placed, 12 outside');

  // T8 · a lane nothing stands in is the side strip, the open end is the tail, and the four areas add up to the whole loaded length x width.
  // One stack 600 x 400 (1 layer): the shortest load turns the 400 side along the length -> 400 mm long; the stack covers 400 x 600, the lane y = 600 – 1,000 is empty.
  r=CA.pack({L:1000,W:1000,H:250},[{id:'X',l:600,w:400,h:250,n:1,m:1}]);
  ok(r.len===400&&r.items[0].ori==='W'&&r.cover===240000&&r.side===160000&&r.holes===0&&r.tail===0,'T8 one stack 600 x 400: turned to 400 mm along the length, cover 240,000 + side strip 160,000 = 400 x 1,000 mm²');

  // T9 · random plans: no overlap, inside the container, every carton counted, layers within the height, floor areas add up, same data = same layout, never longer than rows-per-Model
  let seed=2026;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
  const big={L:12030,W:2350,H:2690,doorW:2340,doorH:2597};let bad={ov:0,box:0,cnt:0,lay:0,sum:0,det:0,worse:0},sumA=0,sumB=0,N=0,maxWork=0;
  const basicLen=items=>{let x=0;items.forEach(it=>{const layers=Math.floor(big.H/it.h);let best=1e9;[[it.l,it.w],[it.w,it.l]].forEach(q=>{const cols=Math.floor(big.W/q[1]);if(cols<1)return;const rows=Math.ceil(it.n/(cols*layers));best=Math.min(best,rows*q[0])});x+=best});return x};
  for(let k=0;k<200;k++){
    const nt=1+Math.floor(rnd()*6),items=[];for(let i=0;i<nt;i++)items.push({id:'M'+i,l:Math.round((15+rnd()*50)*10),w:Math.round((12+rnd()*45)*10),h:Math.round((8+rnd()*40)*10),n:20+Math.floor(rnd()*600),m:3+rnd()*15});
    const q=CA.pack(big,items);N++;maxWork=Math.max(maxWork,q.work);
    if(overlap(q.stacks))bad.ov++;if(!inBox(q.stacks,big))bad.box++;
    q.items.forEach((x,i)=>{if(x.placed+x.over!==x.n)bad.cnt++;if(x.layers>Math.floor(big.H/items[i].h))bad.lay++});
    if(q.cover+q.holes+q.side+q.tail!==q.len*big.W)bad.sum++;
    const q2=CA.pack(big,items);if(q2.len!==q.len||q2.strategy!==q.strategy||q2.stacks.length!==q.stacks.length)bad.det++;
    const bl=basicLen(items);sumA+=q.len;sumB+=bl;if(q.over===0&&bl<=big.L&&q.len>bl+10)bad.worse++;
  }
  ok(bad.ov===0&&bad.box===0,'T9 '+N+' random plans: no two stacks overlap, every stack is inside the container');
  ok(bad.cnt===0&&bad.lay===0,'T9 every carton is placed or counted as outside (placed + outside = CTN), layers never above the container height');
  ok(bad.sum===0,'T9 covered + holes + side strip + open end = loaded length x width, exactly (mm²)');
  ok(bad.det===0,'T9 the same data always gives the same layout');
  ok(bad.worse===0&&sumA<sumB,'T9 never longer than loading the Models one after the other (v3.13 Basic): average '+(sumA/N/10).toFixed(1)+' cm against '+(sumB/N/10).toFixed(1)+' cm');

  // T10 · speed: 12 Models of small cartons
  const many=[];for(let i=0;i<12;i++)many.push({id:'S'+i,l:150+i*20,w:120+i*17,h:100+i*9,n:900,m:2});
  const t0=Date.now();const q=CA.pack(big,many);const ms=Date.now()-t0;
  ok(ms<3000&&!overlap(q.stacks)&&q.items.every(x=>x.placed+x.over===x.n),'T10 12 Models x 900 small cartons ('+q.stacks.length+' stacks) are placed in '+ms+' ms');
}

// ================= WH CALCULATE =================
// A: carton 40 x 60 x 30 cm, 10 pcs, 12 kg gross · B: 50 x 50 x 50 cm, 5 pcs, 11 kg gross (the same cartons as the v3.13 / v3.14 tests)
const PA={model:'CTN-A',description:'Model A',qtyCarton:10,cartonD:40,cartonW:60,cartonH:30,qtyPallet:240,palletD:110,palletW:110,palletH:125,netPC:1,grossCarton:12,grossPallet:2900};
const PB={model:'CTN-B',description:'Model B',qtyCarton:5,cartonD:50,cartonW:50,cartonH:50,qtyPallet:100,palletD:110,palletW:110,palletH:125,netPC:2,grossCarton:11,grossPallet:1200};
function thaiLeft(root){const out=[];const wk=root.ownerDocument.createTreeWalker(root,4);let n;while((n=wk.nextNode())){if(TH.test(n.data))out.push(n.data.trim().slice(0,70))}root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>['title','placeholder','aria-label'].forEach(a=>{const v=e.getAttribute(a);if(v&&TH.test(v))out.push(a+': '+v.slice(0,60))}));return out}
(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];
  w.addEventListener('error',e=>errs.push(e.message));w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};await tick(250);
  const $=id=>d.getElementById(id),day=w.localDay();d.getElementById('authScreen').classList.add('auth-hidden');
  const setup=(qa,qb,parts)=>{w.parts=parts||[Object.assign({},PA),Object.assign({},PB)];w.models=[{model:'CTN-A',planQty:qa,actualQty:null,packingModel:'CTN-A'},{model:'CTN-B',planQty:qb,actualQty:null,packingModel:'CTN-B'}];w.generateAllocations();$('loadingType').value='carton';$('cartonLayers').value='';w.STD=w.stdNew();w.renderCalc()};
  const set=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
  const opt=(m,i)=>$('autoOpt').querySelector('tr td b'+'')&&[...$('autoOpt').querySelectorAll('tr')].find(r=>r.querySelector('b')&&r.querySelector('b').textContent===m).querySelectorAll('select,input')[i];

  // ---- 1. Auto is what a new Carton plan starts with
  setup(1000,500);
  ok($('stdRule').value==='auto'&&[...$('stdRule').options].map(o=>o.value).join()==='auto,basic,standard','Carton: the rule list is Auto · Basic · Standard and a new plan starts with Auto');
  ok($('stdPanel').style.display==='none'&&$('stdResult').style.display!=='none'&&/Carton Auto layout/.test($('stdResult').textContent),'Auto: the Standard input panel is hidden, the Auto result is shown — nothing to enter');
  ok(/biggest carton|Auto:/.test($('stdResult').textContent)&&/Loading order from the head/.test($('stdResult').textContent),'the result explains the order of loading');
  let c=w.cartonCalc();
  ok(c.rule==='auto'&&c.ctn===200&&c.rows.reduce((t,r)=>t+r.fitCtn,0)===200&&!c.over&&c.overCtn===0,'Auto places all 200 CTN (100 of A + 100 of B)');
  ok(c.rows[1].rank===0&&c.rows[1].x0===0&&c.rows[0].rank===1,'CTN-B (50 × 50 × 50, the bigger carton) is first and starts at the head (x = 0); CTN-A follows although it is listed first');
  w.stdSet('rule','basic');const basic=w.cartonCalc();w.stdSet('rule','auto');c=w.cartonCalc();
  ok(c.len<=basic.len+1e-9&&Math.round(basic.len)===430,'Auto is not longer than Basic: '+(Math.round(c.len*10)/10)+' cm against '+Math.round(basic.len)+' cm');
  ok(Math.abs(c.free-(c.L-c.len))<1e-9&&c.auto.floorPct>80&&c.auto.holesPct<5,'floor filled '+c.auto.floorPct.toFixed(1)+' %, holes inside the load '+c.auto.holesPct.toFixed(1)+' %');

  // ---- 2. table, status, 3D
  ok(/Zone from the head/.test($('cartonHead').textContent)&&/→/.test($('cartonAlloc').textContent)&&/stacks ×/.test($('cartonAlloc').textContent),'the Carton Allocation table shows the layout (stacks × layers) and the zone of every Model from the head');
  ok(/floor filled/.test($('floorStatus').textContent)&&/Save allowed/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===false,'the status line states the length, the floor filled and the holes · Save allowed');
  ok(c.auto.blocks.length>0&&c.auto.blocks.reduce((t,b)=>t+b.cartons,0)===200,'the 3D blocks (straight walls of stacks) hold exactly the 200 cartons');
  ok($('sim3d')&&$('sim3d').querySelectorAll('polygon').length>30&&/Holes inside the load/.test($('simLayout').textContent)&&/zone it covers/.test($('simLayout').textContent),'WH Calculate › Simulate Layout draws the 3D picture and explains the labels');
  ok(JSON.stringify(c.auto.order)===JSON.stringify(['CTN-B','CTN-A']),'the loading order is CTN-B then CTN-A');

  // ---- 3. optional limits per Model (collapsed)
  ok(!!$('autoOpt')&&$('autoOpt').tagName==='DETAILS'&&!$('autoOpt').open,'"Optional limits per Model" is collapsed by default');
  const before=w.cartonCalc().rows[0].auto.stacks;
  set(opt('CTN-A',1),'4');c=w.cartonCalc();
  ok(c.rows[0].auto.layers===4&&c.rows[0].auto.stacks===25&&/limited to 4 layers/.test(c.rows[0].pl.note)&&before===13,'Max layers 4 for CTN-A: 25 stacks instead of '+before+' ('+c.rows[0].pl.note+')');
  set(opt('CTN-A',1),'');
  set(opt('CTN-A',0),'upright-fixed');c=w.cartonCalc();
  ok(c.rows[0].auto.nW===0&&c.rows[0].pl.o==='D','"may not be turned": every stack of CTN-A keeps carton D along the length');
  set(opt('CTN-A',0),'');
  // BCT 3,000 N / SF 4 -> allowed 750 N; m·g = 12 x 9.80665 = 117.7 N; n = floor(750 / 117.7) + 1 = 7 layers (the same worked example as the Standard)
  set(opt('CTN-A',2),'3000');set(opt('CTN-A',3),'4');c=w.cartonCalc();
  ok(c.rows[0].auto.layers===7&&/BCT ÷ SF/.test(c.rows[0].pl.note),'BCT 3,000 N and SF 4 for CTN-A: 7 layers (height alone allows 8)');
  set(opt('CTN-A',2),'');set(opt('CTN-A',3),'');
  $('cartonLayers').value='3';w.renderCalc();c=w.cartonCalc();
  ok(c.rows.every(r=>r.auto.layers<=3)&&c.rows[0].auto.layers===3,'the "Max carton layers" field still limits every Model (3)');
  $('cartonLayers').value='';w.renderCalc();

  // ---- 4. door, container length, payload
  const tall=Object.assign({},PB,{model:'CTN-B',cartonD:30,cartonW:30,cartonH:265});
  setup(1000,500,[Object.assign({},PA),tall]);c=w.cartonCalc();
  ok(c.rows[1].pl&&c.rows[1].pl.fit===false&&c.rows[1].pl.why==='door'&&c.rows[1].overCtn===100&&c.over,'a 265 cm tall carton (interior 269) can not pass the door (259.7): not planned, 100 CTN have no room');
  ok(/does not pass the door opening/.test($('cartonAlloc').textContent)&&/does not pass the door opening/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===true,'the table and the status line say why · Save is blocked');
  setup(30000,0);w.models=w.models.slice(0,1);w.renderCalc();c=w.cartonCalc();
  ok(c.ctn===3000&&c.over&&c.overCtn>0&&c.len<=c.L&&/Save is blocked/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===true,'too many cartons for one container: '+c.overCtn+' CTN have no room, Save is blocked, the load never passes the container length');
  ok(/no room for/.test($('stdResult').textContent),'the result card says how many CTN have no room');
  const heavy=Object.assign({},PA,{grossCarton:400});
  setup(1000,0,[heavy,Object.assign({},PB)]);w.models=w.models.slice(0,1);w.renderCalc();c=w.cartonCalc();
  ok(c.gross>c.auto.payload&&c.auto.payload===28600&&c.auto.payloadOver&&/Gross weight above the container payload/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===false,'100 CTN x 400 kg = 40,000 kg > 28,600 kg payload (40HC): a red note, Save stays possible so the plan can be corrected');
  ok(/gross above the container payload/.test($('stdResult').textContent),'…and the result card shows it');

  // ---- 5. save, reopen, saved-plan context, old plans
  setup(1000,500);
  $('planId').value='';const mk=id=>{const p=w.makePlan();p.planId=id;p.destination='JPSHG';p.port='NAGOYA';p.shipBy='Sea';p.shipmentType='40HC';p.orderType='Firm';p.requestDate=day;p.updatedAt=new Date().toISOString();return p};
  const pa=mk('PTM-261201-S-031');
  ok(pa.loadingType==='carton'&&pa.cartonRule==='auto'&&!pa.loadStd,'an Auto plan stores its rule (cartonRule = auto) and nothing else - there is no input to keep');
  ok(pa.summary.auto&&pa.summary.auto.rule==='auto'&&pa.summary.auto.stacks>0&&pa.summary.auto.order.join()==='CTN-B,CTN-A'&&pa.summary.ctn===200&&pa.summary.auto.at,'…and the result: stacks, floor filled, holes, loading order, a timestamp');
  w.stdSet('rule','basic');const pb=mk('PTM-261201-S-032');w.stdSet('rule','standard');const ps=mk('PTM-261201-S-033');w.stdSet('rule','auto');
  ok(pb.cartonRule==='basic'&&!pb.summary.auto&&ps.cartonRule==='standard'&&ps.summary.std,'a Basic plan and a Standard plan keep their own rule');
  const old=JSON.parse(JSON.stringify(pa));delete old.cartonRule;delete old.summary.auto;old.planId='PTM-261201-S-034';   // a v3.13 plan: no rule at all
  const old14=JSON.parse(JSON.stringify(pb));delete old14.cartonRule;old14.planId='PTM-261201-S-035';                       // a v3.14 Basic plan: loadStd only when it had inputs
  w.CLC_STATE.plans=[pa,pb,ps,old,old14];
  w.newPlan();ok(w.STD.rule==='auto'&&$('stdRule').value==='auto','New plan: Auto');
  w.loadPlan('PTM-261201-S-032');ok($('stdRule').value==='basic'&&w.cartonCalc().rule===undefined,'Open a Basic plan: Basic');
  w.loadPlan('PTM-261201-S-033');ok($('stdRule').value==='standard','Open a Standard plan: Standard');
  w.loadPlan('PTM-261201-S-031');ok($('stdRule').value==='auto'&&w.cartonCalc().rule==='auto','Open an Auto plan: Auto');
  w.loadPlan('PTM-261201-S-034');ok($('stdRule').value==='basic'&&w.cartonCalc().rule===undefined&&Math.round(w.cartonCalc().len)===430,'Open a plan saved before v3.15 (no rule): it opens with Basic, so its numbers do not change behind the user\'s back');
  w.loadPlan('PTM-261201-S-035');ok($('stdRule').value==='basic','Open a v3.14 plan saved with Basic: Basic');
  w.loadPlan('PTM-261201-S-032');const live=JSON.stringify(w.STD);
  const cc=w.withPlanCtx(pa,w.cartonCalc);ok(cc.rule==='auto'&&cc.rows[1].x0===0&&JSON.stringify(w.STD)===live,'withPlanCtx: a saved Auto plan is calculated as Auto and the live form is put back untouched');
  w.showPage('dimension');w.renderAll();w.planDetailOpen('PTM-261201-S-031');
  ok($('pd3Box').style.display!=='none'&&$('pd3d').querySelectorAll('polygon').length>30&&/Zone from the head/.test($('pdAlloc').textContent),'Plan Detail: the Auto plan shows its zone table and the 3D picture');
  w.planDetailClose();
  const slip=w.slipHtml(pa);ok(/Carton Allocation Detail/.test(slip)&&/CTN-A/.test(slip)&&/CTN-B/.test(slip),'Shipment Slip of an Auto plan still prints');
  w.showPage('calculate');

  // ---- 6. read-only user
  w.loadPlan('PTM-261201-S-031');
  const keep=w.clcCan;w.clcCan=k=>k!=='plans.edit'&&k!=='plans.create';w.renderCalc();
  ok($('stdRule').disabled&&[...$('autoOpt').querySelectorAll('input,select')].every(e=>e.disabled),'a user who may not edit plans can not change the rule or the optional limits');
  w.clcCan=keep;w.renderCalc();ok(!$('stdRule').disabled&&[...$('autoOpt').querySelectorAll('input,select')].every(e=>!e.disabled),'…and a user who may edit can');

  // ---- 7. switching rules shows the right panels, Pallet is untouched
  w.stdSet('rule','standard');ok($('stdPanel').style.display!=='none'&&!/Carton Auto layout/.test($('stdResult').textContent),'Standard: its panel and its result, not the Auto card');
  w.stdSet('rule','basic');ok($('stdPanel').style.display==='none'&&$('stdResult').style.display==='none','Basic: neither');
  w.stdSet('rule','auto');$('loadingType').value='pallet';w.renderCalc();ok($('stdRuleField').style.display==='none','Pallet: the rule selector is not shown (the Pallet logic is unchanged)');
  $('loadingType').value='carton';

  // ---- 8. speed
  setup(60000,0);w.models=w.models.slice(0,1);
  w.CC_MEMO={k:'',v:null};let t0=Date.now();c=w.cartonCalc();const ms=Date.now()-t0;
  ok(c.ctn===6000&&ms<4000,'6,000 cartons: Auto is computed in '+ms+' ms (< 4 s)');
  t0=Date.now();w.renderCalc();w.renderCalc();const ms2=Date.now()-t0;ok(ms2<4000,'rendering twice (memoised) takes '+ms2+' ms');

  // ---- 9. languages
  setup(1000,500);
  for(const lg of ['en','ja']){w.clcSetLang(lg);await tick(40);w.renderCalc();await tick(60);
    const tl=thaiLeft($('calculate'));ok(tl.length===0,lg+': WH Calculate in Carton Auto mode has no Thai left'+(tl.length?' — '+tl.join(' | '):''))}
  w.clcSetLang('th');
  ok(errs.length===0,'no script error during the whole run'+(errs.length?' — '+errs.join(' | '):''));
  console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
})();
