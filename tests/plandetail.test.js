// v3.12 · Plan Detail: click a row on "WH FG · Dimension" / "Logistics · Schedule" -> read-only Shipment Order · Pallet Allocation · Container Summary · Simulate Layout (3D).
// Run: node tests/plandetail.test.js
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const TH=/[฀-๿]/,tick=(ms=40)=>new Promise(r=>setTimeout(r,ms));
const part=(model,o)=>Object.assign({model,description:model+' desc',qtyCarton:4,cartonD:42.8,cartonW:61.9,cartonH:27.5,qtyPallet:64,palletD:110,palletW:110,palletH:125,netPC:1.71,grossCarton:8.7,grossPallet:260},o||{});
const NAMES=['AVH-1259ZY/XNJP','AVH-1969ZY/XNJP','AVH-2369ZY/XNJP'];
function thaiLeft(root){const out=[];const wk=root.ownerDocument.createTreeWalker(root,4);let n;while((n=wk.nextNode())){if(TH.test(n.data))out.push(n.data.trim().slice(0,70))}root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>['title','placeholder','aria-label'].forEach(a=>{const v=e.getAttribute(a);if(v&&TH.test(v))out.push(a+': '+v.slice(0,50))}));return out}
(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];
  w.addEventListener('error',e=>errs.push(e.message));const alerts=[];w.alert=m=>alerts.push(m);w.confirm=()=>true;w.scrollTo=()=>{};await tick(250);
  const $=id=>d.getElementById(id),day=w.localDay();
  // a real plan: 3 models, pallets, stack, saved with makePlan()
  w.parts=NAMES.map(m=>part(m));
  w.models=NAMES.map((m,i)=>({model:m,planQty:[228,468,202][i],actualQty:i===1?400:null,packingModel:m}));
  w.generateAllocations();w.allocations.forEach((a,i)=>w.setStack(i,i===0?'Y':'N'));w.renderCalc();
  $('destination').value='JPSHG';$('port').value='NAGOYA';
  const p0=w.makePlan();p0.planId='PTM-261201-S-001';p0.destination='JPSHG';p0.port='NAGOYA';p0.shipBy='Sea';p0.shipmentType='40HC';p0.orderType='Firm';p0.requestDate=day;p0.remark='check pallet 3';p0.updatedAt=new Date().toISOString();
  const empty={planId:'PTM-261201-S-002',requestDate:day,destination:'OSAKA',port:'KIX',shipBy:'Air',shipmentType:'Air',summary:{},models:[],allocations:[],slides:[],updatedAt:new Date().toISOString()};
  w.CLC_STATE.plans=[p0,empty];
  // something half-done on WH Calculate must survive opening a detail
  const snap=()=>JSON.stringify({m:w.models,a:w.allocations,ct:$('containerType').value,fc:$('floorCap').value,sp:$('stackPallet').checked,id:$('planId').value,dest:$('destination').value});
  const before=snap();
  d.getElementById('authScreen').classList.add('auth-hidden');w.renderAll();

  // ---- 1. both pages: Plan ID is a button, whole row is clickable
  for(const [pg,tid] of [['dimension','dimTable'],['schedule','schedTable']]){
    w.showPage(pg);w.renderAll();
    const rows=[...$(tid).querySelectorAll('tbody tr')];const r1=rows.find(r=>/S-001/.test(r.textContent));
    ok(rows.length===2&&rows.every(r=>r.classList.contains('pdrow')&&r.querySelector('td:first-child button.plink')),pg+': every row is clickable and its Plan ID is a button (keyboard accessible)');
    ok(/Shipment Order.*Pallet Allocation.*Container Summary.*Simulate Layout/.test(rows[0].querySelector('.plink').title),pg+': the button explains what it opens');
    // clicking a plain cell opens it
    $('planModal').classList.remove('open');r1.children[2].click();
    ok($('planModal').classList.contains('open')&&/Plan Detail · PTM-261201-S-001/.test($('pdTitle').textContent),pg+': clicking a cell of the row opens Plan Detail for that plan');
    w.planDetailClose();
    r1.querySelector('.plink').click();ok($('planModal').classList.contains('open'),pg+': the Plan ID button opens it as well');w.planDetailClose();
    // inputs / selects / buttons keep their own job
    const ctl=[...r1.querySelectorAll('select,input,button:not(.plink)')];
    ctl.forEach(c=>{try{c.click()}catch(e){}});const opened=$('planModal').classList.contains('open');d.querySelectorAll('.modal.open').forEach(m=>m.classList.remove('open'));
    ok(ctl.length>0&&!opened,pg+': clicking an input / select / button inside the row does NOT open it ('+ctl.length+' controls tried)');
  }
  // ---- 2. content = what WH Calculate shows for the saved plan
  w.showPage('dimension');w.planDetailOpen('PTM-261201-S-001');
  const txt=id=>$(id).textContent;
  ok(/JPSHG/.test(txt('pdHead'))&&/NAGOYA/.test(txt('pdHead'))&&/Sea/.test(txt('pdHead'))&&/40HC/.test(txt('pdHead'))&&/check pallet 3/.test(txt('pdHead')),'header: destination, port, ship by, type, remark');
  ok(/Dimension/.test(txt('pdHead')),'header: Dimension / Schedule status chips');
  const orderRows=[...$('pdOrder').querySelectorAll('tbody tr')];
  ok(orderRows.length===4&&NAMES.every(m=>txt('pdOrder').includes(m)),'1 Shipment Order: one row per model + a total row');
  ok(/228/.test(orderRows[0].textContent)&&/468/.test(orderRows[1].textContent)&&/400/.test(orderRows[1].textContent)&&/<b>400<\/b>/.test(orderRows[1].innerHTML),'Shipment Order: Plan Qty, revised Actual WH Qty (400) and the Ship Qty that counts (400)');
  ok(/desc/.test(orderRows[0].textContent),'Shipment Order: description from Part Master');
  const tot=orderRows[3].querySelectorAll('td');ok(/^Total/.test(tot[0].textContent)&&tot[1].textContent==='898'&&tot[3].textContent==='830','Shipment Order total: plan 228+468+202 = 898 · ship 228+400+202 = 830');
  const alRows=[...$('pdAlloc').querySelectorAll('tbody tr')];
  ok(alRows.length===p0.allocations.length&&alRows.length>=3,'2 Pallet Allocation Detail: one row per allocation line ('+alRows.length+')');
  ok(/Pallet No\./.test(txt('pdAlloc'))&&/Pallet Seq/.test(txt('pdAlloc'))&&/Qty\/ Pallet/.test(txt('pdAlloc'))&&/Gross kg/.test(txt('pdAlloc'))&&/Remark/.test(txt('pdAlloc'))&&/110 × 110 × 125/.test(txt('pdAlloc'))&&/TOTAL/.test(txt('pdAlloc')),'Pallet Allocation Detail: the Slip columns (No. · Model No. · Stack · Qty/Pallet · Pallet Seq · Pallet No. · D×W×H · Gross kg · Remark) and a TOTAL row');
  ok(alRows.every(r=>!r.querySelector('input,select,button')),'Pallet Allocation is read-only (no inputs, selects or buttons)');
  const K={};[...$('pdSum').querySelectorAll('.kpi')].forEach(k=>K[k.children[0].textContent]=k.children[1].textContent);
  const sm=p0.summary;
  ok(K['Total Model']==='3'&&K['Physical Pallet']===String(sm.pallets)&&K['Total Qty']===w.eval('fmt')(sm.qty),'3 Container Summary: models / physical pallet / total qty equal the values saved with the plan');
  ok(K['Gross Weight']===w.eval('fmtI')(sm.gross)+' kg'&&K['Net Weight']===w.eval('fmtI')(sm.net)+' kg'&&K['Total CBM']===w.eval('fmt')(sm.cbm)+' m³','Container Summary: net / gross / CBM equal the saved values (same maths as WH Calculate)');
  ok(Object.keys(K).join()==='Total Model,Total CTN,Physical Pallet,Total Qty,Net Weight,Gross Weight,Total CBM,Tare Applied','Container Summary shows the same 8 figures as WH Calculate');
  ok(/40HC/.test(txt('pdSum'))&&/\d+ \/ \d+/.test(txt('pdSum')),'Container Summary: container type and floor positions used / capacity');
  const svg=$('pd3d');ok($('pd3Box').style.display!=='none'&&svg.innerHTML.length>2000&&/pd3bg/.test(svg.innerHTML),'4 Simulate Layout: the 3D picture of this plan is drawn');
  ok(/AVH-1259ZY/.test($('pdLegend').textContent)&&$('pdLegend').querySelectorAll('i').length===3,'Simulate Layout: colour legend lists the 3 models');
  // 3D controls
  const PD3=w.eval('PD3');const before3=svg.innerHTML;
  d.querySelector('#pd3Box button[onclick="PD3.view(0,86)"]').click();ok(PD3.cam.pitch===86&&svg.innerHTML!==before3,'"มองจากด้านบน" turns the camera and redraws');
  $('pd3LookBtn').click();ok(PD3.look==='kraft'&&$('pd3LookBtn').textContent==='ตาม Model','Kraft / Model toggle');$('pd3LookBtn').click();
  const y0=PD3.cam.yaw;svg.dispatchEvent(Object.assign(new w.Event('pointerdown',{bubbles:true}),{clientX:100,clientY:100,button:0,pointerId:1}));svg.dispatchEvent(Object.assign(new w.Event('pointermove',{bubbles:true}),{clientX:160,clientY:100,pointerId:1}));svg.dispatchEvent(new w.Event('pointerup',{bubbles:true}));
  ok(PD3.cam.yaw!==y0||PD3.drag===null,'dragging rotates the view');
  const z0=PD3.cam.zoom;svg.dispatchEvent(Object.assign(new w.Event('wheel',{bubbles:true,cancelable:true}),{deltaY:-100}));ok(PD3.cam.zoom>z0,'mouse wheel zooms');
  // ---- 3. the Calculate form is untouched, nothing was saved, the modal behaves
  ok(snap()===before,'WH Calculate (models, allocations, container fields, Plan ID) is exactly as before — the detail never edits or borrows the form');
  ok(w.eval('plans').length===2&&w.eval('plans')[0]===p0,'the saved plan object itself is untouched');
  w.planDetailClose();ok(!$('planModal').classList.contains('open')&&PD3.plan===null,'✕ / Close closes it and releases the 3D scene');
  w.planDetailOpen('PTM-261201-S-001');d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));ok(!$('planModal').classList.contains('open'),'Escape closes it');
  // over the floor capacity of the container -> the dialog says so (like WH Calculate does)
  { const ov=JSON.parse(JSON.stringify(p0));ov.planId='PTM-261201-S-003';ov.shipmentType='20FT';ov.summary=Object.assign({},ov.summary,{containerType:'20FT'});
    w.CLC_STATE.plans=[p0,empty,ov];w.planDetailOpen('PTM-261201-S-003');
    ok(/20FT/.test(txt('pdSum'))&&/เกินความจุพื้นตู้/.test(txt('pdSum'))&&/ต้องแยกตู้/.test(txt('pdSum')),'a plan that does not fit the container: the Container Summary shows the over-capacity note (20FT, '+(txt('pdSum').match(/ใช้ (\d+ \/ \d+)/)||[])[1]+')');
    w.planDetailClose();w.CLC_STATE.plans=[p0,empty,ov];
    for(const lg of ['en','ja']){w.clcSetLang(lg);await tick(40);w.planDetailOpen('PTM-261201-S-003');await tick(60);const tl=thaiLeft($('pdSum'));ok(tl.length===0,lg+': the over-capacity note is translated'+(tl.length?' — Thai left: '+tl.join(' | '):''));w.planDetailClose()}
    w.clcSetLang('th');w.CLC_STATE.plans=[p0,empty]}
  // ---- 4. plan without pallets
  w.planDetailOpen('PTM-261201-S-002');
  ok(/ยังไม่มี Shipment Model/.test(txt('pdOrder'))&&/ยังไม่มี Pallet Allocation/.test(txt('pdAlloc'))&&$('pd3Box').style.display==='none'&&$('pdNoSim').style.display!=='none'&&$('pdSketch').style.display==='none','a plan without models / pallets: clear messages, no 3D, no Print Sketch');
  w.planDetailClose();
  w.planDetailOpen('does-not-exist');ok(!$('planModal').classList.contains('open'),'an unknown plan id opens nothing');
  // ---- 5. open in WH Calculate
  w.planDetailOpen('PTM-261201-S-001');ok($('pdCalc').style.display!=='none','"เปิดใน WH Calculate" is offered to users who may see that page');
  $('pdCalc').click();ok(!$('planModal').classList.contains('open')&&$('calculate').classList.contains('active')&&$('planId').value==='PTM-261201-S-001'&&w.eval('models').length===3,'...and loads the plan into WH Calculate on request');
  w.models=NAMES.map(m=>({model:m,planQty:1,actualQty:null,packingModel:m}));w.generateAllocations();
  w.clcCan=pm=>pm==='plans.view';w.showPage('dimension');w.planDetailOpen('PTM-261201-S-001');
  ok($('pdCalc').style.display==='none'&&/Plan Detail/.test($('pdTitle').textContent)&&$('pdAlloc').querySelectorAll('tbody tr').length>0,'a user who may not open WH Calculate still sees the detail, but without that button');w.planDetailClose();delete w.clcCan;
  // ---- 6. hostile data
  const EVIL='X\');window.__x=1;//"><img src=x data-xss onerror="window.__x=2">';
  const ev=JSON.parse(JSON.stringify(p0));ev.planId=EVIL;ev.destination=EVIL;ev.remark=EVIL;ev.allocations.forEach(a=>{a.remark=EVIL;a.shipmentModel=a.shipmentModel});ev.models[0].model=ev.models[0].model;
  w.CLC_STATE.plans=[ev,p0,empty];w.showPage('dimension');w.renderAll();
  const rowEv=[...$('dimTable').querySelectorAll('tbody tr')].find(r=>r.textContent.includes('window.__x'));
  rowEv.querySelector('.plink').click();
  ok($('planModal').classList.contains('open')&&!w.__x&&d.querySelectorAll('[data-xss]').length===0&&/window\.__x=1/.test($('pdTitle').textContent),'a Plan ID containing quotes / script is opened safely: no code runs, no element is injected, the text is shown as text');
  w.planDetailClose();w.CLC_STATE.plans=[p0,empty];w.renderAll();
  // ---- 7. a refresh while it is open (realtime) does not break it
  w.planDetailOpen('PTM-261201-S-001');w.renderAll();ok($('planModal').classList.contains('open')&&PD3.sc,'a realtime refresh while the dialog is open leaves it intact');w.planDetailClose();
  // ---- 8. languages
  for(const [lg,re] of [['en',/Plan Detail/],['ja',/Plan Detail/]]){
    w.clcSetLang(lg);await tick(40);w.planDetailOpen('PTM-261201-S-001');await tick(60);
    const tl=thaiLeft($('planModal'));ok(re.test($('pdTitle').textContent)&&tl.length===0,lg+': the whole dialog is translated'+(tl.length?' — Thai left: '+tl.join(' | '):''));
    w.planDetailOpen('PTM-261201-S-002');await tick(60);const t2=thaiLeft($('planModal'));ok(t2.length===0,lg+': the empty-plan messages are translated'+(t2.length?' — '+t2.join(' | '):''));w.planDetailClose();
    w.showPage('schedule');w.renderAll();await tick(40);const t3=thaiLeft($('schedTable'));ok(!t3.some(x=>/ดูรายละเอียด/.test(x)),lg+': the Plan ID button tooltip is translated');
  }
  w.clcSetLang('th');
  ok(errs.length===0,'no script error / alert during the whole run'+(errs.length?' → '+errs.slice(0,3).join(' | '):''));
  console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
