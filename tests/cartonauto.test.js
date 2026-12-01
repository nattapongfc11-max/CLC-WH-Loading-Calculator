// v3.15 · Carton Auto: the biggest carton innermost against the head of the container, every pocket filled, no hole inside the load · engine + WH Calculate.
// v3.16: Auto is the ONLY Carton calculation (Basic v3.13 and the Loading Standard CLC-STD-1.0 were removed); a gross weight above the container payload blocks Save.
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
  ok(bad.worse===0&&sumA<sumB,'T9 never longer than loading the Models one after the other (the removed v3.13 rule, kept here as a baseline): average '+(sumA/N/10).toFixed(1)+' cm against '+(sumB/N/10).toFixed(1)+' cm');

  // T10 · speed: 12 Models of small cartons
  const many=[];for(let i=0;i<12;i++)many.push({id:'S'+i,l:150+i*20,w:120+i*17,h:100+i*9,n:900,m:2});
  const t0=Date.now();const q=CA.pack(big,many);const ms=Date.now()-t0;
  ok(ms<3000&&!overlap(q.stacks)&&q.items.every(x=>x.placed+x.over===x.n),'T10 12 Models x 900 small cartons ('+q.stacks.length+' stacks) are placed in '+ms+' ms');
}

// ================= WH CALCULATE =================
// A: carton 40 x 60 x 30 cm, 10 pcs, 12 kg gross · B: 50 x 50 x 50 cm, 5 pcs, 11 kg gross (the same cartons as the loadingtype test)
const PA={model:'CTN-A',description:'Model A',qtyCarton:10,cartonD:40,cartonW:60,cartonH:30,qtyPallet:240,palletD:110,palletW:110,palletH:125,netPC:1,grossCarton:12,grossPallet:2900};
const PB={model:'CTN-B',description:'Model B',qtyCarton:5,cartonD:50,cartonW:50,cartonH:50,qtyPallet:100,palletD:110,palletW:110,palletH:125,netPC:2,grossCarton:11,grossPallet:1200};
function thaiLeft(root){const out=[];const wk=root.ownerDocument.createTreeWalker(root,4);let n;while((n=wk.nextNode())){if(TH.test(n.data))out.push(n.data.trim().slice(0,70))}root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>['title','placeholder','aria-label'].forEach(a=>{const v=e.getAttribute(a);if(v&&TH.test(v))out.push(a+': '+v.slice(0,60))}));return out}
(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];
  w.addEventListener('error',e=>errs.push(e.message));const alerts=[];w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.scrollTo=()=>{};await tick(250);
  const $=id=>d.getElementById(id),day=w.localDay();d.getElementById('authScreen').classList.add('auth-hidden');
  const setup=(qa,qb,parts)=>{w.parts=parts||[Object.assign({},PA),Object.assign({},PB)];w.models=[{model:'CTN-A',planQty:qa,actualQty:null,packingModel:'CTN-A'},{model:'CTN-B',planQty:qb,actualQty:null,packingModel:'CTN-B'}];w.generateAllocations();$('loadingType').value='carton';$('cartonLayers').value='';w.CLIM={};w.renderCalc()};
  const set=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
  const opt=(m,i)=>$('autoOpt').querySelector('tr td b'+'')&&[...$('autoOpt').querySelectorAll('tr')].find(r=>r.querySelector('b')&&r.querySelector('b').textContent===m).querySelectorAll('select,input')[i];

  // ---- 1. Auto is the only Carton calculation
  setup(1000,500);
  ok(!$('stdRule')&&!$('stdPanel')&&!$('stdResult')&&!$('stdRuleField')&&!d.querySelector('[id^="std"]'),'Carton: there is no rule selector and no Standard / Basic panel any more');
  ok(['STD','stdNew','stdSet','cartonCalcStd','cartonCalcBasic','cartonPlan'].every(k=>typeof w[k]==='undefined')&&!/CLC-STD|LOADSTD/.test(html),'the Loading Standard (CLC-STD-1.0) and Basic v3.13 code is gone from the page');
  ok(!!$('autoResult')&&/Carton Auto layout/.test($('autoResult').textContent)&&/Loading order from the head/.test($('autoResult').textContent),'the Auto result is always shown under the Carton Allocation — nothing to enter');
  ok(/biggest carton|Auto:/.test($('autoResult').textContent),'the result explains the order of loading');
  let c=w.cartonCalc();
  ok(c.ctn===200&&c.rows.reduce((t,r)=>t+r.fitCtn,0)===200&&!c.over&&c.overCtn===0&&c.rule===undefined,'Auto places all 200 CTN (100 of A + 100 of B)');
  ok(c.rows[1].rank===0&&c.rows[1].x0===0&&c.rows[0].rank===1,'CTN-B (50 × 50 × 50, the bigger carton) is first and starts at the head (x = 0); CTN-A follows although it is listed first');
  ok(Math.round(c.len)===430&&Math.abs(c.free-(c.L-c.len))<1e-9&&c.auto.floorPct>80&&c.auto.holesPct<5,'length 430 cm (hand maths: 250 + 180), floor filled '+c.auto.floorPct.toFixed(1)+' %, holes inside the load '+c.auto.holesPct.toFixed(1)+' %');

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
  ok(c.rows[0].auto.layers===4&&c.rows[0].auto.stacks===25&&/limited to 4 layers/.test(c.rows[0].pl.note)&&before===13&&w.CLIM['CTN-A'].nDecl==='4','Max layers 4 for CTN-A: 25 stacks instead of '+before+' ('+c.rows[0].pl.note+')');
  set(opt('CTN-A',1),'');
  set(opt('CTN-A',0),'upright-fixed');c=w.cartonCalc();
  ok(c.rows[0].auto.nW===0&&c.rows[0].pl.o==='D','"may not be turned": every stack of CTN-A keeps carton D along the length');
  set(opt('CTN-A',0),'');
  // BCT 3,000 N / SF 4 -> allowed 750 N; m·g = 12 x 9.80665 = 117.7 N; n = floor(750 / 117.7) + 1 = 7 layers
  set(opt('CTN-A',2),'3000');set(opt('CTN-A',3),'4');c=w.cartonCalc();
  ok(c.rows[0].auto.layers===7&&/BCT ÷ SF/.test(c.rows[0].pl.note),'BCT 3,000 N and SF 4 for CTN-A: 7 layers (height alone allows 8)');
  set(opt('CTN-A',2),'');set(opt('CTN-A',3),'');
  ok(w.climEmpty(w.CLIM),'clearing the fields leaves no limit behind');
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
  ok(/no room for/.test($('autoResult').textContent),'the result card says how many CTN have no room');
  // payload: v3.16 blocks Save (it only warned in v3.15)
  const heavy=Object.assign({},PA,{grossCarton:400});
  setup(1000,0,[heavy,Object.assign({},PB)]);w.models=w.models.slice(0,1);w.renderCalc();c=w.cartonCalc();
  const pay=w.floorOver();
  ok(c.gross>c.auto.payload&&c.auto.payload===28600&&c.auto.payloadOver&&!c.over&&/Gross weight above the container payload · Save is blocked/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===true,'100 CTN x 400 kg = 40,000 kg > 28,600 kg payload (40HC): the cartons fit but Save is BLOCKED (red note on the status line)');
  ok(pay.over===true&&pay.pay===true&&/น้ำหนักรวมเกิน payload/.test(pay.msg)&&/40,000/.test(pay.msg)&&/28,600/.test(pay.msg),'floorOver() reports the payload (gross and payload in the message) - this is what Save checks');
  ok(/gross above the container payload/.test($('autoResult').textContent)&&!/all 100 CTN placed.*Save allowed/.test($('floorStatus').textContent)&&!/Save allowed/.test($('floorStatus').textContent),'…the result card shows it and the status line does not say "Save allowed"');
  {const n0=w.plans.length;alerts.length=0;w.savePlan();ok(w.plans.length===n0&&alerts.length===1&&/น้ำหนักรวมเกิน payload/.test(alerts[0]),'Save Loading Plan refuses to save a plan above the container payload and says why')}
  setup(1000,0,[Object.assign({},heavy,{grossCarton:12}),Object.assign({},PB)]);w.models=w.models.slice(0,1);w.renderCalc();
  ok(!w.cartonCalc().auto.payloadOver&&$('savePlanBtn').disabled===false&&/Save allowed/.test($('floorStatus').textContent),'with a normal weight (12 kg per carton) Save is allowed again');
  {const l=Object.assign({},heavy);setup(1000,0,[l,Object.assign({},PB)]);w.models=w.models.slice(0,1);$('containerType').value='20FT';w.setContainerType();c=w.cartonCalc();
   ok(c.auto.payload===28180&&c.auto.payloadOver,'20FT payload is 28,180 kg (30,480 − 2,300): the same 40,000 kg is over it as well');
   $('containerType').value='40HC';w.setContainerType()}

  // ---- 5. save, reopen, saved-plan context, old plans
  setup(1000,500);
  $('planId').value='';const mk=id=>{const p=w.makePlan();p.planId=id;p.destination='JPSHG';p.port='NAGOYA';p.shipBy='Sea';p.shipmentType='40HC';p.orderType='Firm';p.requestDate=day;p.updatedAt=new Date().toISOString();return p};
  const pa=mk('PTM-261201-S-031');
  ok(pa.loadingType==='carton'&&!('cartonRule' in pa)&&!pa.loadStd&&!pa.cartonLimits&&!pa.summary.std,'a Carton plan stores no rule and no Standard data - and no limits when none were typed');
  ok(pa.summary.auto&&pa.summary.auto.rule==='auto'&&pa.summary.auto.stacks>0&&pa.summary.auto.order.join()==='CTN-B,CTN-A'&&pa.summary.ctn===200&&pa.summary.auto.at&&pa.summary.auto.payloadOver===false,'…and the result: stacks, floor filled, holes, loading order, payload flag, a timestamp');
  set(opt('CTN-A',1),'4');set(opt('CTN-A',0),'upright-fixed');
  const pl4=mk('PTM-261201-S-032');
  ok(pl4.cartonLimits&&pl4.cartonLimits['CTN-A'].nDecl==='4'&&pl4.cartonLimits['CTN-A'].restr==='upright-fixed'&&!pl4.loadStd,'limits typed under "Optional limits per Model" are saved with the plan in cartonLimits');
  set(opt('CTN-A',1),'');set(opt('CTN-A',0),'');
  // plans written by v3.13 (no rule), v3.14 / v3.15 (Basic or Standard, limits in loadStd.skus) must still open - they are calculated with Auto now
  const old13=JSON.parse(JSON.stringify(pa));old13.planId='PTM-261201-S-033';delete old13.summary.auto;                         // v3.13 plan: nothing about a rule
  const oldBasic=JSON.parse(JSON.stringify(old13));oldBasic.planId='PTM-261201-S-034';oldBasic.cartonRule='basic';
  const oldStd=JSON.parse(JSON.stringify(old13));oldStd.planId='PTM-261201-S-035';oldStd.cartonRule='standard';
  oldStd.loadStd={rule:'standard',skus:{'CTN-A':{restr:'upright-fixed',nDecl:'4',bct:'',sf:'',sku:'x',pack:'carton'}}};oldStd.summary.std={rule:'standard',verdict:'FAIL'};
  w.CLC_STATE.plans=[pa,pl4,old13,oldBasic,oldStd];
  w.newPlan();ok(w.climEmpty(w.CLIM)&&$('loadingType').value==='pallet','New plan: no limits, back on Pallet');
  w.loadPlan('PTM-261201-S-031');ok($('loadingType').value==='carton'&&w.climEmpty(w.CLIM)&&Math.round(w.cartonCalc().len)===430&&w.cartonCalc().ctn===200,'Open a saved Carton plan: Auto, 430 cm');
  w.loadPlan('PTM-261201-S-032');ok(w.CLIM['CTN-A'].nDecl==='4'&&w.CLIM['CTN-A'].restr==='upright-fixed'&&w.cartonCalc().rows[0].auto.layers===4&&w.cartonCalc().rows[0].pl.o==='D','Open a plan with limits: the limits come back (4 layers, not turned) and are used');
  w.loadPlan('PTM-261201-S-033');ok(w.climEmpty(w.CLIM)&&Math.round(w.cartonCalc().len)===430&&!$('autoResult').textContent.includes('Basic')&&!$('autoResult').textContent.includes('Standard'),'Open a plan saved in v3.13 (no rule): it opens with Auto');
  w.loadPlan('PTM-261201-S-034');ok(Math.round(w.cartonCalc().len)===430&&w.cartonCalc().ctn===200&&$('savePlanBtn').disabled===false,'Open a plan saved with Basic: it opens with Auto (the removed rule is not needed any more)');
  w.loadPlan('PTM-261201-S-035');ok(w.CLIM['CTN-A'].restr==='upright-fixed'&&w.CLIM['CTN-A'].nDecl==='4'&&w.cartonCalc().rows[0].auto.layers===4,'Open a plan saved with the Loading Standard: its per-Model limits are kept (loadStd.skus), everything else of the Standard is dropped');
  w.loadPlan('PTM-261201-S-032');const live=JSON.stringify(w.CLIM);
  const cc=w.withPlanCtx(pa,w.cartonCalc);ok(cc.rows[1].x0===0&&cc.rows[0].auto.layers===8&&JSON.stringify(w.CLIM)===live,'withPlanCtx: a saved plan is calculated with ITS limits (none) and the live form is put back untouched');
  w.showPage('dimension');w.renderAll();w.planDetailOpen('PTM-261201-S-031');
  ok($('pd3Box').style.display!=='none'&&$('pd3d').querySelectorAll('polygon').length>30&&/Zone from the head/.test($('pdAlloc').textContent),'Plan Detail: the plan shows its zone table and the 3D picture');
  w.planDetailClose();
  w.planDetailOpen('PTM-261201-S-035');
  ok($('pd3Box').style.display!=='none'&&$('pd3d').querySelectorAll('polygon').length>30&&/Zone from the head/.test($('pdAlloc').textContent)&&!/Standard|Basic/.test($('pdSum').textContent),'Plan Detail of a plan saved with the Loading Standard: calculated and drawn with Auto, no Standard wording');
  w.planDetailClose();
  const slip=w.slipHtml(pa);ok(/Carton Allocation Detail/.test(slip)&&/CTN-A/.test(slip)&&/CTN-B/.test(slip),'Shipment Slip of a Carton plan still prints');
  ok(/Carton Allocation Detail/.test(w.slipHtml(oldStd))&&!/CLC-STD|Loading Standard/.test(w.slipHtml(oldStd)),'…also for a plan saved with the Loading Standard (no Standard wording on it)');
  w.showPage('calculate');

  // ---- 6. read-only user
  w.loadPlan('PTM-261201-S-031');
  const keep=w.clcCan;w.clcCan=k=>k!=='plans.edit'&&k!=='plans.create';w.renderCalc();
  ok([...$('autoOpt').querySelectorAll('input,select')].length>0&&[...$('autoOpt').querySelectorAll('input,select')].every(e=>e.disabled),'a user who may not edit plans can not change the optional limits');
  w.clcCan=keep;w.renderCalc();ok([...$('autoOpt').querySelectorAll('input,select')].every(e=>!e.disabled),'…and a user who may edit can');

  // ---- 7. Pallet is untouched
  $('loadingType').value='pallet';w.renderCalc();ok($('cartonPane').style.display==='none'&&$('palletPane').style.display!=='none'&&!d.querySelector('#cartonPane [id^="std"]'),'Pallet: the Carton block (and the Auto result in it) is not shown, the Pallet logic is unchanged');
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
