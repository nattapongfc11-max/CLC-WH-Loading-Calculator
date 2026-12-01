// v3.14 · Carton Loading Standard inside WH Calculate (rule switch, inputs, layout, V1–V10 panel, saving / reopening, languages).
// Run: node tests/loadstd-ui.test.js
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const TH=/[฀-๿]/,tick=(ms=40)=>new Promise(r=>setTimeout(r,ms));
// A: carton 40 x 60 x 30 cm (D x W x H), 10 pcs, 1 kg net per pc, 12 kg gross per carton · B: 50 x 50 x 50 cm, 5 pcs, 11 kg gross
const PA={model:'CTN-A',description:'Model A',qtyCarton:10,cartonD:40,cartonW:60,cartonH:30,qtyPallet:240,palletD:110,palletW:110,palletH:125,netPC:1,grossCarton:12,grossPallet:2900};
const PB={model:'CTN-B',description:'Model B',qtyCarton:5,cartonD:50,cartonW:50,cartonH:50,qtyPallet:100,palletD:110,palletW:110,palletH:125,netPC:2,grossCarton:11,grossPallet:1200};
function thaiLeft(root){const out=[];const wk=root.ownerDocument.createTreeWalker(root,4);let n;while((n=wk.nextNode())){if(TH.test(n.data))out.push(n.data.trim().slice(0,70))}root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>['title','placeholder','aria-label'].forEach(a=>{const v=e.getAttribute(a);if(v&&TH.test(v))out.push(a+': '+v.slice(0,60))}));return out}
(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];
  w.addEventListener('error',e=>errs.push(e.message));const alerts=[];w.alert=m=>alerts.push(String(m));w.confirm=()=>true;w.scrollTo=()=>{};await tick(250);
  const $=id=>d.getElementById(id),day=w.localDay();d.getElementById('authScreen').classList.add('auth-hidden');
  const setup=(qa,qb,parts)=>{w.parts=parts||[Object.assign({},PA),Object.assign({},PB)];w.models=[{model:'CTN-A',planQty:qa,actualQty:null,packingModel:'CTN-A'},{model:'CTN-B',planQty:qb,actualQty:null,packingModel:'CTN-B'}];w.generateAllocations();$('loadingType').value='pallet';$('cartonLayers').value='';w.STD=w.stdNew();w.STD_SIG='';w.renderCalc()};
  const mode=(m,layers)=>{$('loadingType').value=m;$('cartonLayers').value=layers||'';w.renderCalc()};
  const near=(a,b,t)=>Math.abs(a-b)<=(t===undefined?1e-6:t);
  const sku=(m,o)=>{w.STD.skus[m]=Object.assign({restr:'upright-turn',stackable:'yes',nDecl:'',bct:'',sf:'',status:''},o||{})};
  const chk=(c,id)=>c.std.checks.find(k=>k.id===id);
  setup(1000,500);

  // ---- 1. Basic is still there and is exactly v3.13 (since v3.15 a NEW plan starts with Auto, see cartonauto.test.js)
  mode('carton');
  ok($('stdRule').value==='auto'&&$('stdPanel').style.display==='none'&&$('stdRuleField').style.display!=='none','Carton mode: a new plan starts with Auto, the Standard panel is hidden');
  w.stdSet('rule','basic');
  ok($('stdRule').value==='basic'&&$('stdPanel').style.display==='none'&&$('stdResult').style.display==='none','Basic: the Standard panel and result are hidden');
  let c=w.cartonCalc();
  ok(c.rule===undefined&&c.rows[0].pl.layers===8&&c.ctn===200&&Math.round(c.len)===430,'Basic = v3.13: 8 layers (269 cm ÷ 30), 200 CTN, 430 cm used');
  mode('pallet');ok($('stdRuleField').style.display==='none'&&$('stdPanel').style.display==='none','Pallet mode: the rule selector is not shown');
  const palletPlan=JSON.stringify(w.makePlan());ok(!/loadStd/.test(palletPlan),'a Pallet plan does not carry any Loading Standard field');

  // ---- 2. switch to the Standard: nothing is defaulted
  mode('carton');w.stdSet('rule','standard');
  c=w.cartonCalc();
  ok($('stdPanel').style.display!=='none'&&$('stdResult').style.display!=='none'&&$('stdRule').value==='standard','Standard: panel and result are shown');
  ok(c.rule==='standard'&&c.std.ruleSet==='CLC-STD-1.0'&&c.cont.type==='40HC'&&c.cont.source==='TYPE_DEFAULT'&&c.cont.payload===28600,'container record: 40HC type default, payload 28,600 kg, source TYPE_DEFAULT');
  ok(c.rows[0].pl.layers===1&&c.rows[0].pl.note.indexOf('top of stack only')===0,'no BCT / SF entered: one layer, "top of stack only" — no default strength is assumed');
  ok(c.std.overall==='WARNING'||c.std.overall==='FAIL','nothing entered: the overall result is never PASS ('+c.std.overall+')');
  ok(chk(c,'V1').code==='V01-W-001'||chk(c,'V1').reasons.some(r=>r.code==='V01-W-001'),'clearance not set → V01-W-001');
  ok(chk(c,'V3').reasons.some(r=>r.code==='V03-W-003')&&chk(c,'V3').reasons.some(r=>r.code==='V03-W-002'),'reserve not set and container rating = type default → V03-W-003 / V03-W-002');
  ok(chk(c,'V5').reasons.some(r=>r.code==='V05-W-002'),'V05-W-002: BCT missing, top of stack only');
  ok(chk(c,'V9').code==='V09-W-001','securing UNVERIFIED → V09-W-001');
  ok(/V1<\/b> Dimension fit/.test($('stdResult').innerHTML)&&/V10<\/b> Loading sequence/.test($('stdResult').innerHTML)&&/V09-W-001/.test($('stdResult').textContent),'the result lists V1..V10 with their reason codes');
  ok(/Quantity levels per Model/.test($('stdResult').textContent)&&c.caps.length===2,'the five quantity levels are shown per Model');
  ok($('floorStatus').textContent.indexOf('Loading Standard:')>=0,'the floor status line also states the Loading Standard result');

  // ---- 3. strength data through the real input fields
  const inp=$('stdPanel').querySelector('input[data-m="CTN-A"][placeholder="not set"]');
  ok(!!inp,'the panel has a BCT input per Model');
  const set=(el,v)=>{el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}))};
  const A=m=>$('stdPanel').querySelector('[data-m="CTN-A"]');
  const fld=(m,i)=>[...$('stdPanel').querySelectorAll('tr')].find(r=>r.querySelector('b')&&r.querySelector('b').textContent===m).querySelectorAll('select,input')[i];
  set(fld('CTN-A',0),'upright-turn');set(fld('CTN-A',1),'yes');set(fld('CTN-A',2),'3000');set(fld('CTN-A',3),'4');set(fld('CTN-A',5),'APPROVED');
  c=w.cartonCalc();
  ok(w.STD.skus['CTN-A'].bct==='3000'&&w.STD.skus['CTN-A'].sf==='4'&&w.STD.skus['CTN-A'].restr==='upright-turn','inputs write into the plan state');
  // m·g = 12 x 9.80665 = 117.7 N; allowed = 750 N; n_BCT = floor(750 / 117.7) + 1 = 7 (the container height allows 8)
  ok(c.rows[0].pl.layers===7&&/limited to 7 layers/.test(c.rows[0].pl.note)&&c.caps[0].nBCT===7&&c.caps[0].layersGeo===8,'BCT 3,000 N / SF 4 → 7 layers (height alone would allow 8): n_BCT = floor(750 ÷ 117.7) + 1');
  ok(c.rows[0].pl.cols===5&&c.rows[0].pl.perRow===35&&c.rows[0].pl.rows===3&&near(c.rows[0].pl.lf,60)&&Math.round(c.rows[0].len)===180,'layout: 5 across × 7 high = 35 per row, 3 rows of 60 cm = 180 cm');
  ok(chk(c,'V5').result==='WARNING'&&chk(c,'V5').reasons.some(r=>r.code==='V05-W-002'&&/CTN-B/.test(r.text))&&!chk(c,'V5').reasons.some(r=>/CTN-A/.test(r.text)),'V5: CTN-A is verified (load ≤ BCT ÷ SF), only CTN-B (no BCT) carries the WARNING');
  ok(near(c.std.metrics.maxCartonLoad,6*12*9.80665,.5)&&c.std.metrics.maxCartonSku==='CTN-A','V5 load path: the bottom carton of a 7-layer stack carries 6 cartons = 706 N');
  // the other carton in the same plan
  set(fld('CTN-B',2),'2000');set(fld('CTN-B',3),'3');c=w.cartonCalc();
  ok(c.rows[1].pl.layers===Math.min(5,c.caps[1].nBCT)&&c.caps[1].nBCT===Math.floor(2000/3/(11*9.80665))+1,'CTN-B: n_BCT = floor(667 ÷ 107.9) + 1 = '+c.caps[1].nBCT);

  // ---- 4. a fully entered plan: the result moves with the data
  ['clrL','clrW','clrH','clrDoor'].forEach(k=>w.stdSet(k,'0'));w.stdSet('reserve','300');w.stdSet('dun','100');w.stdSet('sec','20');w.stdSet('equip','manual');['limRoad','limTerm','limVessel'].forEach(k=>w.stdSet(k,'32500'));
  ['unit.tare','unit.rating','unit.doorW','unit.doorH'].forEach((k,i)=>w.stdSet(k,['3900','32500','2340','2597'][i]));w.stdSet('unit.confirmed',true);
  sku('CTN-A',{bct:'3000',sf:'4',status:'APPROVED'});sku('CTN-B',{restr:'upright-turn',bct:'2000',sf:'3',status:'APPROVED'});w.renderCalc();
  c=w.cartonCalc();
  ok(c.cont.source==='UNIT'&&chk(c,'V2').result==='PASS'&&chk(c,'V3').result==='PASS'&&chk(c,'V4').result==='PASS'&&chk(c,'V1').result==='PASS','with the unit\'s own record and clearances entered: V1 · V2 · V3 · V4 PASS');
  ok(chk(c,'V5').result==='PASS','V5 PASS: every carton load ≤ BCT ÷ SF with APPROVED data');
  ok(chk(c,'V9').result==='WARNING','V9 stays WARNING until a securing record exists');
  const cargo=c.std.metrics.cargo;ok(near(cargo,100*12+100*11,1e-6)&&near(c.std.metrics.gross,3900+cargo+120,1e-6),'cargo = 100 × 12 + 100 × 11 = 2,300 kg · G = tare 3,900 + cargo + dunnage 100 + securing 20');
  ok(chk(c,'V8').result==='FAIL'&&chk(c,'V8').code==='V08-F-001'&&c.feasible===false&&c.std.metrics.ex<-10,'a short load (430 of 1,203 cm) from the closed end puts the CG '+c.std.metrics.ex.toFixed(1)+' % off the middle → V08-F-001 FAIL, F13 not feasible (the position decides the verdict, Section 14 Example C)');
  const wc=c.std.metrics.ex;
  w.stdSet('pos','centre');c=w.cartonCalc();
  ok(c.feasible===true&&chk(c,'V8').result==='PASS','the same cartons centred in the length: V8 PASS, F13 feasible');
  ok(Math.abs(c.std.metrics.ex)<Math.abs(wc)&&Math.abs(c.std.metrics.ex)<5,'load position "centred" moves the centre of gravity to the middle of the length (e_x '+wc.toFixed(1)+' % → '+c.std.metrics.ex.toFixed(1)+' %)');
  ok(near(c.rows[0].x0,(c.L-c.len)/2,1e-6),'…and the 3D / table start of the load is shifted by half of the free length');
  w.stdSet('pos','closed');
  w.stdSet('secStatus','SECURED');w.stdSet('secRef','SEC-001');w.stdSet('doorProtected',true);c=w.cartonCalc();
  ok(chk(c,'V9').result==='PASS','V9 PASS once the securing record and the protected door end are entered');
  w.stdSet('secStatus','');w.stdSet('doorProtected',false);w.stdSet('secRef','');

  // ---- 5. door: fits the interior but not the door
  const tall=Object.assign({},PB,{model:'CTN-B',cartonD:30,cartonW:30,cartonH:265});
  setup(1000,500,[Object.assign({},PA),tall]);mode('carton');w.stdSet('rule','standard');sku('CTN-B',{restr:'upright-fixed'});
  w.stdSet('unit.tare','3900');w.stdSet('unit.rating','32500');w.stdSet('unit.doorW','2340');w.stdSet('unit.doorH','2597');w.stdSet('unit.confirmed',true);
  c=w.cartonCalc();
  ok(c.rows[1].pl&&c.rows[1].pl.fit===false&&c.rows[1].pl.why==='door'&&c.over&&c.rows[1].overCtn===100,'a 265 cm tall carton (interior 269) can not pass the door (259.7): not planned, 100 CTN have no room');
  ok(chk(c,'V2').result==='FAIL'&&chk(c,'V2').code==='V02-F-001'&&/Door height exceeded by 53 mm for SKU 300 × 300 × 2,650 mm/.test(chk(c,'V2').reasons[0].text),'V02-F-001 "Door height exceeded by 53 mm for SKU 300 × 300 × 2,650 mm"');
  ok(/does not pass the door opening/.test($('cartonAlloc').textContent)&&/does not pass the door opening/.test($('floorStatus').textContent)&&$('savePlanBtn').disabled===true,'the table and the status line say why, Save is blocked (existing rule: cartons without room)');
  ok(c.feasible===false&&/F13 not feasible/.test($('stdResult').textContent),'F13: not feasible');
  sku('CTN-A',{bct:'3000',sf:'4',status:'APPROVED'});sku('CTN-B',{restr:'any'});w.models[1].planQty=100;w.generateAllocations();w.renderCalc();c=w.cartonCalc();
  ok(c.rows[1].pl.fit===true&&c.rows[1].pl.ori!=='O1'&&!c.over,'with orientation "any" the carton may lie on its side and then passes the door ('+c.rows[1].pl.ori+')');
  ok(/BCT is not valid for a turned carton|top of stack only/.test(c.rows[1].pl.note),'…a turned carton is top of stack only (BCT belongs to the upright carton)');

  // ---- 6. save, reopen, saved-plan context
  setup(1000,500);mode('carton');w.stdSet('rule','standard');sku('CTN-A',{bct:'3000',sf:'4',status:'APPROVED'});sku('CTN-B',{bct:'2000',sf:'3',status:'APPROVED'});w.stdSet('reserve','300');w.stdSet('clrL','0');w.stdSet('reason','test reason');
  $('planId').value='';const mk=id=>{const p=w.makePlan();p.planId=id;p.destination='JPSHG';p.port='NAGOYA';p.shipBy='Sea';p.shipmentType='40HC';p.orderType='Firm';p.requestDate=day;p.updatedAt=new Date().toISOString();return p};
  const ps=mk('PTM-261201-S-020');
  ok(ps.loadingType==='carton'&&ps.loadStd&&ps.loadStd.rule==='standard'&&ps.loadStd.skus['CTN-A'].bct==='3000'&&ps.loadStd.reserve==='300','the plan stores the Standard inputs (p.loadStd)');
  ok(ps.summary.std&&ps.summary.std.ruleSet==='CLC-STD-1.0'&&['PASS','WARNING','FAIL'].includes(ps.summary.std.overall)&&ps.summary.std.checks.length===10&&ps.summary.std.inputs.skus['CTN-A'].bct===3000&&ps.summary.std.at,'…and the result: rule set, overall, ten checks with reason codes, the inputs used, a timestamp');
  ok(ps.summary.std.metrics.cargo===2300&&typeof ps.summary.std.metrics.ex==='number','…with the metrics an auditor needs (cargo, gross, CG, floor load)');
  const pb=(()=>{w.stdSet('rule','basic');const p=mk('PTM-261201-S-021');w.stdSet('rule','standard');return p})();
  ok(pb.loadStd&&pb.loadStd.rule==='basic'&&!pb.summary.std&&pb.summary.ctn===200,'a Basic plan has no Standard result (its inputs are kept, the rule says basic)');
  const old=JSON.parse(JSON.stringify(ps));delete old.loadStd;delete old.cartonRule;delete old.summary.std;old.planId='PTM-261201-S-022';
  w.CLC_STATE.plans=[ps,pb,old];
  w.newPlan();ok(w.STD.rule==='auto'&&Object.keys(w.STD.skus).length===0&&$('stdRule').value==='auto','New plan: the rule goes back to Auto and the inputs are empty');
  w.loadPlan('PTM-261201-S-020');
  ok($('loadingType').value==='carton'&&$('stdRule').value==='standard'&&w.STD.skus['CTN-A'].bct==='3000'&&w.STD.reserve==='300'&&w.STD.reason==='test reason','Open the saved plan: rule, BCT, reserve and reason are restored');
  ok(fld('CTN-A',2).value==='3000'&&fld('CTN-A',3).value==='4','…and the panel inputs show them');
  w.loadPlan('PTM-261201-S-021');ok($('stdRule').value==='basic','Open a Basic plan: Basic');
  w.loadPlan('PTM-261201-S-022');ok($('stdRule').value==='basic'&&w.cartonCalc().rule===undefined,'Open a plan saved without Standard data: Basic (v3.13 behaviour)');
  // saved-plan context must not leak into the live form
  w.loadPlan('PTM-261201-S-021');const live=JSON.stringify(w.STD);
  const cc=w.withPlanCtx(ps,w.cartonCalc);ok(cc.rule==='standard'&&cc.rows[0].pl.layers===7&&JSON.stringify(w.STD)===live,'withPlanCtx: a saved Standard plan is calculated with ITS inputs and the live form is put back untouched');
  w.CLC_STATE.plans=[ps,pb,old];w.showPage('dimension');w.renderAll();w.planDetailOpen('PTM-261201-S-020');
  ok($('pd3Box').style.display!=='none'&&$('pd3d').querySelectorAll('polygon').length>60,'Plan Detail: the 3D picture of a Standard plan is drawn (layers by BCT, oriented carton height)');
  w.planDetailClose();
  const slip=w.slipHtml(ps);ok(/Carton Allocation Detail/.test(slip)&&/CTN-A/.test(slip),'Shipment Slip of a Standard plan still prints');
  w.showPage('calculate');

  // ---- 7. 3D uses the oriented height; a lying carton is drawn lying
  setup(300,0,[Object.assign({},PA,{cartonD:30,cartonW:40,cartonH:60})]);w.models=w.models.slice(0,1);mode('carton');w.stdSet('rule','standard');sku('CTN-A',{restr:'any',bct:'9000',sf:'2',status:'APPROVED'});w.renderCalc();
  c=w.cartonCalc();ok(c.rows[0].pl.fit&&c.rows[0].pl.h>0&&$('sim3d')&&$('sim3d').querySelectorAll('polygon').length>20,'orientation "any": the layout uses the best of six orientations ('+c.rows[0].pl.ori+', layer height '+c.rows[0].pl.h+' cm) and the 3D picture is drawn');

  // ---- 8. read-only user
  setup(1000,500);mode('carton');w.stdSet('rule','standard');
  const keep=w.clcCan;w.clcCan=k=>k!=='plans.edit'&&k!=='plans.create';w.renderCalc();
  ok($('stdRule').disabled&&[...$('stdPanel').querySelectorAll('input,select')].every(e=>e.disabled),'a user who may not edit plans can not change the rule or any Standard input');
  w.clcCan=keep;w.renderCalc();ok(!$('stdRule').disabled&&[...$('stdPanel').querySelectorAll('input,select')].every(e=>!e.disabled),'…and a user who may edit can');

  // ---- 9. speed: a big plan
  setup(60000,0);w.models=w.models.slice(0,1);mode('carton');w.stdSet('rule','standard');sku('CTN-A',{bct:'3000',sf:'4',status:'APPROVED'});w.STD.reserve='300';
  let t0=Date.now();c=w.cartonCalc();const ms=Date.now()-t0;
  ok(c.ctn===6000&&c.std.metrics.cartons>0&&ms<5000,'6,000 cartons: the Standard result is computed in '+ms+' ms (< 5 s)');
  t0=Date.now();w.renderCalc();w.renderCalc();const ms2=Date.now()-t0;ok(ms2<4000,'rendering twice (memoised) takes '+ms2+' ms');

  // ---- 10. languages
  setup(1000,500);mode('carton');w.stdSet('rule','standard');sku('CTN-A',{bct:'3000',sf:'4',status:'APPROVED'});w.renderCalc();
  for(const lg of ['en','ja']){w.clcSetLang(lg);await tick(40);w.renderCalc();await tick(60);
    const tl=thaiLeft($('calculate'));ok(tl.length===0,lg+': WH Calculate in Standard mode has no Thai left'+(tl.length?' — '+tl.join(' | '):''))}
  w.clcSetLang('th');
  ok(errs.length===0,'no script error during the whole run'+(errs.length?' — '+errs.join(' | '):''));
  console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
})();
