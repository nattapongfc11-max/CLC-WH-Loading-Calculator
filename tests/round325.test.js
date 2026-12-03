// v3.25 · weights (kg) and dimensions (cm) are SHOWN as whole numbers everywhere in the plan screens and print documents.
// Display only: the stored values (Part Master, allocations, saved plans) keep their decimals, so no calculation changes.
// Kept with decimals on purpose: CBM (m³), percentages, quantities, Net/PC unit weight and the Part Master list (master data).
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};w.toast=()=>{};
const $=id=>d.getElementById(id);
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:46.4,cartonW:28.2,cartonH:43.3,qtyPallet:192,palletD:110.4,palletW:109.6,palletH:142.9,netPC:1.25,grossCarton:11.37,grossPallet:235.5,palletStack:'N'},o||{});
function addManual(items,mode){w.addManualAllocation();items.forEach(([i,q])=>w.manSet(i,q));if(mode)w.manMode(mode);w.manualConfirm()}
// visible text of an HTML string (no <style>/<script>), and the decimal numbers in it
const textOf=h=>{const doc=new w.DOMParser().parseFromString('<body>'+h+'</body>','text/html');doc.querySelectorAll('style,script').forEach(e=>e.remove());return doc.body.textContent.replace(/\s+/g,' ')};
const decimals=t=>(t.match(/\d+\.\d+/g)||[]);
const rowsOf=t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.children].map(c=>c.textContent.replace(/\s+/g,' ').trim()));

setTimeout(()=>{
  // ---------- 1. the two helpers
  const fI=w.eval('fmtI'),fD=w.eval('fmt'),rd=w.eval('rdI');
  ok(fI(61.9)==='62'&&fI(42.8)==='43'&&fI(133.9)==='134'&&fI(0.4)==='0'&&fI(1234.5)===Number(1235).toLocaleString(),'fmtI rounds to a whole number (61.9→62, 42.8→43, 133.9→134, 1234.5→1,235)');
  ok(fI('')==='0'&&fI(null)==='0'&&fI(undefined)==='0','fmtI of an empty value is 0, like fmt');
  ok(fD(1.25)==='1.25'&&fD(7.05)==='7.05','fmt (CBM, quantities) still keeps its decimals');
  ok(rd(142.9)===143&&rd('')===''&&rd(null)===null&&rd(110)===110,'rdI rounds a number for an input box and leaves an empty value empty');

  // ---------- 2. a plan whose Part Master values all carry decimals
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=[part('A'),part('B',{qtyCarton:4,cartonD:50.8,cartonW:29.1,cartonH:34.3,qtyPallet:200})];
  w.models=[['A',500],['B',130]].map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
  const a0=w.allocations[0];
  ok(a0.palletD===110.4&&a0.palletW===109.6&&Math.abs(a0.palletH-142.9)<1e-9,'the stored allocation keeps its decimals (110.4 × 109.6 × 142.9)');
  const boxes=[...$('allocations').querySelectorAll('input')].map(i=>i.value);
  ok(boxes.includes('110')&&boxes.includes('143')&&!boxes.some(v=>/\d\.\d/.test(v)),'Pallet D / W / H boxes show 110 · 110 · 143');
  const tAlloc=textOf($('allocations').innerHTML);
  ok(decimals(tAlloc).length===0&&/110/.test(tAlloc+boxes.join(' ')),'Pallet Allocation table: no decimal weight or dimension ('+decimals(tAlloc)+')');
  const sum=[...d.querySelectorAll('#sNet,#sGross,#sTare')].map(e=>e.textContent);
  ok(sum.every(t=>/^\d[\d,]* kg$/.test(t)),'Summary Net / Gross / Tare are whole kg ('+sum.join(' | ')+')');
  ok(/\d\.\d+ m³/.test($('sCbm').textContent),'Summary CBM keeps its decimals ('+$('sCbm').textContent+')');
  // edit a box: the typed value is what is stored (the box only DISPLAYS the rounded one)
  w.editAlloc(0,'palletH','150.5');
  ok(Math.abs(w.allocations[0].palletH-150.5)<1e-9&&w.allocations[0].hManual,'typing 150.5 in the H box stores 150.5 (display-only rounding)');
  w.generateAllocations();w.renderCalc();

  // ---------- 3. documents: Slip, Print Sketch, Plan Detail
  const p=w.makePlan();p.planId='PTM-261203-S-901';p.destination='PEC';p.port='KOSAI';p.shipBy='Sea';p.shipmentType='40HC';p.orderType='OEM';p.requestDate='2026-12-05';
  w.plans=[p];
  const slip=textOf(w.slipHtml(p));
  ok(decimals(slip).every(x=>x===Number(p.summary.cbm).toFixed(2)),'Slip: the only decimal number is the CBM ('+decimals(slip)+')');
  ok(/110 × 110 × 143/.test(slip),'Slip: the pallet is printed as 110 × 110 × 143 cm');
  const sk=textOf(w.sketchHtml(p));
  ok(decimals(sk).length===0,'Print Sketch: no decimal weight or dimension ('+decimals(sk)+')');
  w.planDetailOpen(p.planId);
  const pdt=textOf($('planModal').innerHTML);
  ok(decimals(pdt).every(x=>x===Number(p.summary.cbm).toFixed(2)),'Plan Detail: the only decimal number is the CBM ('+decimals(pdt)+')');

  // ---------- 4. Mix Pallet panel: heights and footprints are whole numbers too
  w.parts=[part('S4250',{palletH:129}),part('S5250',{palletH:129,qtyPallet:200}),part('X7850',{palletH:129,qtyPallet:200}),part('FH',{palletH:129,qtyCarton:4,cartonD:50.8,cartonW:29,cartonH:34.3,qtyPallet:200})];
  w.models=[['S4250',200],['S5250',40],['X7850',64],['FH',40]].map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
  const i0=w.allocations.findIndex(a=>a.shipmentModel==='S4250');w.editAlloc(i0,'qtyPallet','192');
  w.allocations=w.allocations.filter(a=>w.isManualRow(a)&&a.shipmentModel==='S4250');w.recalcDerived();w.renderCalc();
  addManual([[0,8],[1,40],[2,64],[3,40]],'mix');
  const lay=w.calculateMixPalletLayouts();
  ok(lay.length===1&&Math.abs(lay[0].totalHeight-133.9)<0.05,'the packer still computes the exact height (133.9 cm stored)');
  const mt=$('mixCalcPanel').textContent.replace(/\s+/g,' ');
  ok(/Calculated Height: 134 cm/.test(mt),'Mix panel shows the height as 134 cm ('+(mt.match(/Calculated Height: [^ ]+ cm/)||[''])[0]+')');
  ok(!/\d\.\d+ cm/.test(mt),'Mix panel: no decimal cm anywhere ('+(mt.match(/.{20}\d+\.\d+ cm/g)||[]).slice(0,3).join(' | ')+')');

  // ---------- 5. Part Master list stays exact (master data)
  w.parts=[part('Z',{cartonD:46.4,cartonW:28.2,cartonH:43.3})];
  try{w.renderParts()}catch(e){}
  const pm=$('partTable')?$('partTable').textContent.replace(/\s+/g,' '):'';
  ok(!pm||/46\.4×28\.2×43\.3/.test(pm),'Part Master list keeps the exact carton size (46.4×28.2×43.3)');

  ok(errs.length===0,'no script errors ('+errs.join(' | ')+')');
  console.log(fail?'FAILED '+fail:'ALL PASSED');process.exit(fail?1:0);
},300);
