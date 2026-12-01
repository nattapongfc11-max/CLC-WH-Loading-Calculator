// v3.13 · Calculated Loading Type: Pallet (existing logic) / Carton (cartons loaded loose, NO pallet).
// v3.16: Carton is calculated by Auto only (Basic v3.13 and the Loading Standard were removed) - the hand maths below is the Auto layout of the same two Models.
// Run: node tests/loadingtype.test.js
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const TH=/[฀-๿]/,tick=(ms=40)=>new Promise(r=>setTimeout(r,ms));
// hand-calculated parts (40HC inside 1203 x 235 x 269 cm)
//  A: carton 40 x 60 x 30, 10 pcs / carton, 1.0 kg net per pc, 12 kg gross per carton  -> packing 2 kg per carton
//  B: carton 50 x 50 x 50,  5 pcs / carton, 2.0 kg net per pc, 11 kg gross per carton  -> packing 1 kg per carton
const PA={model:'CTN-A',description:'Model A',qtyCarton:10,cartonD:40,cartonW:60,cartonH:30,qtyPallet:240,palletD:110,palletW:110,palletH:125,netPC:1,grossCarton:12,grossPallet:2900};
const PB={model:'CTN-B',description:'Model B',qtyCarton:5,cartonD:50,cartonW:50,cartonH:50,qtyPallet:100,palletD:110,palletW:110,palletH:125,netPC:2,grossCarton:11,grossPallet:1200};
function thaiLeft(root){const out=[];const wk=root.ownerDocument.createTreeWalker(root,4);let n;while((n=wk.nextNode())){if(TH.test(n.data))out.push(n.data.trim().slice(0,70))}root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>['title','placeholder','aria-label'].forEach(a=>{const v=e.getAttribute(a);if(v&&TH.test(v))out.push(a+': '+v.slice(0,60))}));return out}
(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];
  w.addEventListener('error',e=>errs.push(e.message));const alerts=[];w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.scrollTo=()=>{};await tick(250);
  const $=id=>d.getElementById(id),day=w.localDay(),fmt=w.eval('fmt');
  d.getElementById('authScreen').classList.add('auth-hidden');
  const setup=(qa,qb,parts)=>{w.parts=parts||[Object.assign({},PA),Object.assign({},PB)];w.models=[{model:'CTN-A',planQty:qa,actualQty:null,packingModel:'CTN-A'},{model:'CTN-B',planQty:qb,actualQty:null,packingModel:'CTN-B'}];w.generateAllocations();$('loadingType').value='pallet';$('cartonLayers').value='';w.renderCalc()};
  const mode=(m,layers)=>{$('loadingType').value=m;$('cartonLayers').value=layers||'';w.CLIM={};w.renderCalc()};   // Carton = Auto (the engine itself is tested in cartonauto.test.js)
  const near=(a,b)=>Math.abs(a-b)<1e-6;
  setup(1000,500);

  // ---- 1. Pallet stays the default and its logic is untouched
  ok($('loadingType').value==='pallet'&&[...$('loadingType').options].map(o=>o.value).join()==='pallet,carton','"Calculated Loading Type" offers Pallet and Carton, Pallet is the default');
  const strip=p=>{const q=JSON.parse(JSON.stringify(p));delete q.loadingType;delete q.cartonMaxLayers;delete q.summary.loadingType;return q};
  const palletBefore=JSON.stringify(strip(w.makePlan()));
  const palletKpi=()=>['sModels','sCtn','sPallet','sQty','sNet','sGross','sCbm','sTare'].map(i=>$(i).textContent).join('|');
  const kBefore=palletKpi();
  ok($('palletPane').style.display!=='none'&&$('cartonPane').style.display==='none'&&$('allocTitle').textContent==='Pallet Allocation'&&$('cartonLayersField').style.display==='none','Pallet: the Pallet Allocation block is shown, the Carton block and the layers field are hidden');
  ok(/7 kg × Physical Pallet Count/.test($('sumNote').textContent),'Pallet: the Gross Weight note still talks about the 7 kg pallet tare');

  // ---- 2. Carton maths (hand calculated)
  mode('carton');
  let c=w.cartonCalc();
  const A=c.rows[0],B=c.rows[1];
  ok(c.L===1203&&c.W===235&&c.H===269&&c.type==='40HC','Carton: 40HC = 1203 x 235 x 269 cm');
  ok(A.ctn===100&&B.ctn===100&&c.ctn===200&&c.qty===1500,'CTN = qty / pcs per carton rounded up: 100 + 100 = 200 · qty 1,500');
  ok(near(c.net,2000)&&near(A.net,1000)&&near(B.net,1000),'Net weight = net/pc x qty: 1,000 + 1,000');
  ok(near(A.gross,1200)&&near(B.gross,1100)&&near(c.gross,2300),'Gross = net + packing of every carton (Gross/CTN − Net): A 1,000 + 100 x 2 = 1,200 · B 1,000 + 100 x 1 = 1,100 · no pallet tare');
  ok(near(A.cbm,7.2)&&near(B.cbm,12.5)&&near(c.cbm,19.7),'CBM = carton volume: 100 x 40x60x30 = 7.2 · 100 x 50x50x50 = 12.5');
  ok(A.pl.layers===8&&A.pl.o==='W'&&A.pl.cols===5&&A.pl.perRow===40&&A.pl.rows===3&&near(A.len,180),'Model A: 8 layers (269/30), carton W along the length gives 5 across x 8 high = 40 per row, 3 rows = 180 cm (the other turn needs 200 cm)');
  ok(B.rank===0&&A.rank===1&&near(B.x0,0)&&near(B.x1,250)&&near(A.x0,250)&&near(A.x1,430),'Auto: Model B (125,000 cm³ per carton, the bigger one) stands innermost against the head (0 → 250 cm), Model A follows (250 → 430 cm)');
  ok(B.pl.layers===5&&B.pl.cols===4&&B.pl.perRow===20&&B.pl.rows===5&&near(B.len,250),'Model B: 5 layers, 4 across x 5 high = 20 per row, 5 rows = 250 cm');
  ok(near(c.len,430)&&near(c.free,773)&&!c.over&&c.overCtn===0,'Total length 430 / 1203 cm, 773 cm free, fits');
  ok(Math.round(c.volPct)===Math.round(19.7/(12.03*2.35*2.69)*100),'Volume used = CBM / container volume');

  // ---- 3. Calculate page in Carton mode
  ok($('palletPane').style.display==='none'&&$('cartonPane').style.display!=='none'&&$('allocTitle').textContent==='Carton Allocation'&&$('cartonLayersField').style.display!=='none','the Carton block replaces the Pallet block, the layers field appears');
  ok($('fldStackPallet').style.display==='none'&&$('fldAutoStack').style.display==='none','pallet-only options (stack pallet, auto Stack = Y) are hidden');
  const crows=[...$('cartonAlloc').querySelectorAll('tr')];
  ok(crows.length===3&&/CTN-A/.test(crows[0].textContent)&&/CTN-B/.test(crows[1].textContent)&&/Total/.test(crows[2].textContent),'Carton Allocation: one row per Model + a total row');
  ok(/40 × 60 × 30/.test(crows[0].textContent)&&/13 stacks × 8 high \+ 1 shorter stack · W along the length/.test(crows[0].textContent)&&/250 → 430 cm/.test(crows[0].children[10].textContent)&&/0 → 250 cm/.test(crows[1].children[10].textContent),'Carton Allocation: carton size, layout in the container and length used per Model');
  ok($('sCtn').textContent==='200'&&$('sQty').textContent==='1,500'&&$('sNet').textContent==='2,000 kg'&&$('sGross').textContent==='2,300 kg'&&$('sCbm').textContent==='19.7 m³','Container Summary: CTN 200 · qty 1,500 · net 2,000 · gross 2,300 · CBM 19.7');
  ok($('sPallet').textContent==='0'&&$('sTare').textContent==='0 kg','Container Summary: no physical pallet, tare 0 kg');
  ok(/no Pallet Tare/.test($('sumNote').textContent)&&!/7 kg/.test($('sumNote').textContent),'the Gross Weight note explains the carton rule');
  ok(/Carton length used 430 \/ 1,203 cm/.test($('floorStatus').textContent)&&/Save allowed/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===false,'floor status: length used 430 / 1,203 cm · Save allowed');
  ok(/430 \/ 1,203/.test($('simLayout').textContent)&&/Free length/.test($('simLayout').textContent)&&/Volume used/.test($('simLayout').textContent),'Simulate Layout shows the container length used, free length and volume');
  ok($('sim3d')&&$('sim3d').querySelectorAll('polygon').length>60,'3D view of the cartons is drawn');
  const lab=[...$('sim3d').querySelectorAll('g.s3lab')];
  ok(lab.length===2&&/100 ctn/.test(lab[0].textContent+lab[1].textContent),'3D: one label per Model block with its CTN count');
  ok(!/Outside the container/.test($('sim3d').textContent),'3D: nothing stands outside the container');
  // pallet data of the same form is NOT lost by looking at the Carton view
  mode('pallet');
  ok(palletKpi()===kBefore&&JSON.stringify(strip(w.makePlan()))===palletBefore,'Pallet -> Carton -> Pallet: every Pallet figure and the whole Pallet plan are exactly as before');
  ok($('palletPane').style.display!=='none'&&$('allocTitle').textContent==='Pallet Allocation'&&$('allocations').querySelectorAll('tr').length>0,'back on Pallet: the Pallet Allocation table is filled again');

  // ---- 4. max layers
  mode('carton','2');
  c=w.cartonCalc();
  ok(c.rows[0].pl.layers===2&&near(c.rows[0].len,600)&&c.rows[1].pl.layers===2&&near(c.rows[1].pl.perRow,8),'max carton layers = 2: Model A 600 cm, Model B 8 per row');
  ok(near(c.rows[1].len,650)&&c.rows[1].fitCtn===100&&c.over&&c.overCtn===4&&c.rows[0].fitCtn===96&&near(c.len,1200),'max 2 layers: 1,250 cm of plain rows needed > 1,203 cm — Model B (at the head) takes 650 cm; Model A fills the pocket beside its half-empty last row and fits 96 of 100 CTN, 4 CTN have no room');
  ok($('savePlanBtn').disabled===true&&/Save is blocked/.test($('floorStatus').textContent)&&/no room for 4 CTN/.test($('floorStatus').textContent),'over the container length: Save is blocked and the message says how many CTN do not fit');
  ok(w.floorOver().over===true&&/Carton/.test(w.floorOver().msg),'floorOver() reports it as well (used by Save)');
  const n0=w.plans.length;alerts.length=0;w.savePlan();
  ok(w.plans.length===n0&&alerts.length===1&&/ไม่สามารถบันทึกได้/.test(alerts[0]),'Save Loading Plan refuses to save an over-length carton plan');
  ok(/Outside the container · no room for 4 ctn/.test($('sim3d').textContent)&&$('sim3d').innerHTML.includes('#dc2626'),'3D: the cartons without room stand outside the container in red with their count');
  ok($('simLayout').textContent.includes('Over the container length'),'Simulate Layout names the problem');
  mode('carton','');
  ok(!w.cartonCalc().over&&$('savePlanBtn').disabled===false,'back to Auto layers: fits again, Save allowed');

  // ---- 5. saving / loading a Carton plan
  $('planId').value='';const mk=(id)=>{const p=w.makePlan();p.planId=id;p.destination='JPSHG';p.port='NAGOYA';p.shipBy='Sea';p.shipmentType='40HC';p.orderType='Firm';p.requestDate=day;p.updatedAt=new Date().toISOString();return p};
  const pc=mk('PTM-261201-S-010');
  ok(pc.loadingType==='carton'&&pc.summary.loadingType==='carton'&&pc.cartonMaxLayers===0,'the plan stores loadingType = carton (and Auto layers = 0)');
  ok(pc.summary.pallets===0&&pc.summary.tare===0&&pc.summary.ctn===200&&pc.summary.qty===1500&&near(pc.summary.net,2000)&&near(pc.summary.gross,2300)&&near(pc.summary.cbm,19.7)&&pc.summary.lenUsed===430&&pc.summary.lenCap===1203&&pc.summary.overCtn===0,'summary of a Carton plan: pallets 0, tare 0, CTN 200, qty 1,500, net 2,000, gross 2,300, CBM 19.7, length 430 / 1,203');
  mode('carton','3');const pc3=mk('PTM-261201-S-011');mode('pallet');
  ok(pc3.cartonMaxLayers===3,'the max layers value is stored with the plan');
  mode('pallet');const pp=mk('PTM-261201-S-012');
  ok(pp.loadingType==='pallet'&&pp.summary.loadingType==='pallet'&&pp.summary.pallets>0&&pp.summary.tare===pp.summary.pallets*7,'a Pallet plan keeps its pallet summary (pallets > 0, tare 7 kg each)');
  const old=JSON.parse(JSON.stringify(pp));delete old.loadingType;delete old.summary.loadingType;old.planId='PTM-261201-S-013';
  ok(w.ltFromPlan(old)==='pallet'&&w.ltFromPlan({})==='pallet'&&w.ltFromPlan(null)==='pallet','a plan saved before v3.13 (no loadingType) is a Pallet plan');
  w.CLC_STATE.plans=[pc,pc3,pp,old];
  mode('carton','3');w.newPlan();ok($('loadingType').value==='pallet'&&$('cartonLayers').value==='','New resets the type to Pallet');
  w.loadPlan('PTM-261201-S-011');
  ok($('loadingType').value==='carton'&&$('cartonLayers').value==='3'&&$('cartonPane').style.display!=='none','Open a saved Carton plan in WH Calculate: type = Carton, max layers = 3, Carton block shown');
  ok($('sCtn').textContent==='200'&&$('sPallet').textContent==='0','…and its figures are those of the Carton calculation');
  w.loadPlan('PTM-261201-S-012');ok($('loadingType').value==='pallet'&&$('cartonLayers').value===''&&$('palletPane').style.display!=='none','Open a saved Pallet plan: type = Pallet again');
  w.loadPlan('PTM-261201-S-013');ok($('loadingType').value==='pallet','Open an old plan without the field: Pallet');
  w.newPlan();setup(1000,500);

  // ---- 6. Plan Detail (v3.12) for both types
  const snap=()=>JSON.stringify({m:w.models,a:w.allocations,t:$('loadingType').value,l:$('cartonLayers').value,id:$('planId').value});
  const before=snap();
  w.showPage('dimension');w.renderAll();w.planDetailOpen('PTM-261201-S-010');
  ok($('pdAllocTitle').textContent==='Carton Allocation'&&/CTN-A/.test($('pdAlloc').textContent)&&/CTN-B/.test($('pdAlloc').textContent)&&!$('pdAlloc').querySelector('input,select,button'),'Plan Detail of a Carton plan: "Carton Allocation", read-only, one row per Model');
  const K={};[...$('pdSum').querySelectorAll('.kpi')].forEach(k=>K[k.children[0].textContent]=k.children[1].textContent);
  ok(K['Total CTN']==='200'&&K['Pallet']==='Not used'&&K['Gross Weight']==='2,300 kg'&&K['Total CBM']==='19.7 m³'&&K['Tare Applied']==='0 kg','Plan Detail: CTN 200 · Pallet not used · gross 2,300 kg · CBM 19.7 · tare 0');
  ok(/loose cartons, no pallet/.test($('pdSum').textContent)&&/430 \/ 1,203/.test($('pdSum').textContent),'Plan Detail: container line shows the length used');
  ok($('pd3Box').style.display!=='none'&&$('pd3d').querySelectorAll('polygon').length>60&&$('pdSketch').style.display==='none','Plan Detail: the 3D carton picture is drawn · Print Sketch is hidden (Pallet only)');
  w.planDetailClose();
  w.planDetailOpen('PTM-261201-S-012');
  ok($('pdAllocTitle').textContent==='Pallet Allocation Detail'&&$('pdAlloc').querySelectorAll('tbody tr').length>0&&$('pdSketch').style.display!=='none'&&/Physical Pallet/.test($('pdSum').textContent),'Plan Detail of a Pallet plan shows the Slip table again (title back to Pallet Allocation Detail)');
  w.planDetailClose();
  ok(snap()===before,'opening Plan Detail never touches the Calculate form (type, layers, models, allocations)');

  // ---- 7. lists, prints
  ok(/Carton/.test([...$('dimTable').querySelectorAll('tbody tr')].find(r=>/S-010/.test(r.textContent)).textContent),'Dimension page: the Pallet column reads "Carton" for a Carton plan');
  ok(/>\d/.test([...$('dimTable').querySelectorAll('tbody tr')].find(r=>/S-012/.test(r.textContent)).innerHTML),'…and the pallet count for a Pallet plan');
  const slip=w.slipHtml(pc);
  ok(/Carton Allocation Detail/.test(slip)&&!/Pallet Allocation Detail/.test(slip)&&/CARTON · NO PALLET/.test(slip)&&!/PHYSICAL PALLET/.test(slip)&&/length 430\/1,203 cm/.test(slip),'Shipment Slip of a Carton plan: Carton Allocation Detail, no pallet block, container line with the length used');
  ok(/CTN-A/.test(slip)&&/2,300/.test(slip)&&/19.7/.test(slip),'…with the model rows and the gross / CBM totals');
  ok(/Pallet Allocation Detail/.test(w.slipHtml(pp))&&/PHYSICAL PALLET/.test(w.slipHtml(pp)),'Shipment Slip of a Pallet plan is unchanged');
  const note=w.deliveryNoteHtml(pc,null);
  ok(/>Carton<\/th>/.test(note)&&/100 ctn/.test(note)&&/200 Carton/.test(note)&&!/Pallet No\./.test(note),'Delivery Note (ใบส่งงาน) of a Carton plan: Carton column with CTN per Model and "200 Carton" in the total');
  ok(/Pallet No\./.test(w.deliveryNoteHtml(pp,null)),'Delivery Note of a Pallet plan keeps Pallet No.');
  alerts.length=0;w.printSketchPlan('PTM-261201-S-010');ok(alerts.length===1&&/Pallet loading only/.test(alerts[0]),'Print Sketch of a Carton plan explains it is for Pallet loading only');
  mode('carton');alerts.length=0;w.printSketch();ok(alerts.length===1&&/Pallet loading only/.test(alerts[0]),'…also from the Calculate page');
  mode('pallet');

  // ---- 8. odd data
  setup(1000,500,[Object.assign({},PA),Object.assign({},PB,{cartonH:0})]);mode('carton');
  c=w.cartonCalc();
  ok(c.missing.join()==='CTN-B'&&c.rows[1].len===0&&!c.over&&/Carton data missing in Part Master/.test($('floorStatus').textContent)&&/Carton data missing/.test($('cartonAlloc').textContent),'a Model without carton size: flagged in red, not counted in the length, does not block Save');
  ok($('savePlanBtn').disabled===false,'…Save stays allowed');
  setup(1000,500,[Object.assign({},PA),Object.assign({},PB,{cartonD:300,cartonW:300,cartonH:300})]);mode('carton');
  c=w.cartonCalc();
  ok(c.over&&c.rows[1].overCtn===100&&/Carton larger than the container/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===true,'a carton bigger than the container: named in the message, Save blocked');
  setup(1000,500);mode('carton');w.models.forEach(m=>m.planQty=0);w.renderCalc();
  ok(w.cartonCalc().ctn===0&&/Add a Shipment Model first/.test($('simLayout').textContent),'no quantity: a clear message, no drawing');
  w.models=[];w.renderCalc();ok($('cartonAlloc').textContent.includes('Add a Shipment Model first'),'no Model: a clear message in the Carton block');
  setup(1000,500);mode('carton');w.models[0].actualQty=500;w.generateAllocations();w.renderCalc();
  ok(w.cartonCalc().rows[0].ctn===50&&w.cartonCalc().rows[0].qty===500,'Actual WH Qty (revised) is what the Carton calculation uses');
  // a part carton counts as a whole carton
  setup(1005,500);mode('carton');c=w.cartonCalc();
  ok(c.rows[0].ctn===101&&near(c.rows[0].gross,1005+101*2)&&near(c.rows[0].cbm,101*0.072),'1,005 pcs at 10 per carton = 101 CTN (the last one part-filled still counts as a carton, with its packing weight)');
  // the pallet logic must not run in Carton mode: on a too small container the Pallet auto-stack switches "ซ้อน Pallet 2 ชั้น" on by itself
  setup(3000,500);$('stackPallet').checked=false;$('containerType').value='20FT';w.setContainerType();const palletRan=$('stackPallet').checked===true&&!!w.eval('autoStackInfo');
  setup(3000,500);mode('carton');$('stackPallet').checked=false;$('containerType').value='20FT';w.setContainerType();
  ok(palletRan&&$('stackPallet').checked===false&&!w.eval('autoStackInfo'),'Carton: changing the container never runs the Pallet auto-stack (Pallet mode does: 18 pallets on a 10-position 20FT switch pallet stacking on)');
  $('stackPallet').checked=true;
  $('containerType').value='40HC';w.setContainerType();setup(1000,500);mode('carton');
  // container type changes the length
  mode('carton');$('containerType').value='20FT';w.setContainerType();
  c=w.cartonCalc();ok(c.L===590&&c.H===239&&c.type==='20FT'&&c.rows[0].pl.layers===7,'20FT: 590 cm long, 239 cm high -> 7 layers of 30 cm');
  $('containerType').value='40HC';w.setContainerType();

  // ---- 9. read-only users
  const keep=w.clcCan;w.clcCan=k=>k!=='plans.edit'&&k!=='plans.create';w.renderCalc();
  ok($('loadingType').disabled&&$('cartonLayers').disabled,'a user who may not edit plans cannot change the loading type or the layers');
  w.clcCan=keep;w.renderCalc();ok(!$('loadingType').disabled,'…and a user who may edit can');
  mode('pallet');

  // ---- 10. languages
  for(const lg of ['en','ja']){
    w.clcSetLang(lg);await tick(40);mode('carton');await tick(60);
    let tl=thaiLeft($('calculate'));ok(tl.length===0,lg+': Carton mode on WH Calculate is translated'+(tl.length?' — Thai left: '+tl.join(' | '):''));
    w.CLC_STATE.plans=[pc,pp];w.showPage('dimension');w.renderAll();w.planDetailOpen('PTM-261201-S-010');await tick(60);
    tl=thaiLeft($('planModal'));ok(tl.length===0,lg+': Plan Detail of a Carton plan is translated'+(tl.length?' — Thai left: '+tl.join(' | '):''));w.planDetailClose();
    mode('carton','2');await tick(60);tl=thaiLeft($('calculate'));ok(tl.length===0,lg+': the over-length messages are translated'+(tl.length?' — Thai left: '+tl.join(' | '):''));
    ok(/ไม่สามารถบันทึกได้/.test(w.floorOver().msg)&&w.clcTr(w.floorOver().msg,lg).search(TH)<0,lg+': the Save-blocked alert text is translated');
    mode('pallet');w.showPage('calculate');
  }
  w.clcSetLang('th');
  ok(errs.length===0,'no script error during the whole run'+(errs.length?' — '+errs.join(' | '):''));
  console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
})();
