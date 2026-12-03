// v3.22 · a Manual Mix Pallet chosen as "รวมเป็น Mix Pallet เดียว (1 Physical Pallet)" stays ONE pallet, even above 130 cm (the 130 cm auto-split only applies to automatic Mix groups)
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const toasts=[];w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};
const $=id=>d.getElementById(id);
const tick=(ms=80)=>new Promise(r=>setTimeout(r,ms));
// the real case: 4 Models, 24 cartons (14 x 43.3 cm + 10 x 34.3 cm high) -> about 168 cm on one 110 x 110 pallet
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:46.4,cartonW:28.2,cartonH:43.3,qtyPallet:192,palletD:110,palletW:110,palletH:129,netPC:1.25,grossCarton:11,grossPallet:235,palletStack:'N'},o||{});
const PARTS=()=>[part('S4250'),part('S5250',{qtyPallet:200}),part('X7850',{qtyPallet:200}),part('FH',{qtyCarton:4,cartonD:50.8,cartonW:29,cartonH:34.3,qtyPallet:200})];
function setup(list,parts){
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=parts||PARTS();
  w.models=list.map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
}
function addManual(items,mode){w.addManualAllocation();items.forEach(([i,q])=>w.manSet(i,q));if(mode)w.manMode(mode);w.manualConfirm()}
const groups=()=>[...new Set(w.allocations.filter(a=>w.isMixAllocation(a)).map(a=>String(a.mixGroup)))];
const FOUR=[['S4250',200],['S5250',40],['X7850',64],['FH',40]];

setTimeout(async()=>{
  w.toast=(m)=>{toasts.push(String(m))};

  // ---------- 0. baseline: the automatic remainder group of the same Models IS split (unchanged behaviour)
  setup([['T1',72],['T2',72],['T3',72]],PARTS().concat([part('T1',{qtyPallet:200}),part('T2',{qtyPallet:200}),part('T3',{qtyPallet:200})]));   // 3 x 9 cartons of one size: 27 cartons need 2 pallets by height, 3 whole Models would need 3
  ok(groups().length===2&&w.allocations.some(a=>a.mixFam),'automatic Mix group above 130 cm is still split into several pallets ('+groups().join(', ')+')');

  // ---------- 1. the reported case: Manual Mix of 4 Models = ONE Mix Pallet
  setup(FOUR);
  const i0=w.allocations.findIndex(a=>a.shipmentModel==='S4250');w.editAlloc(i0,'qtyPallet','192');
  w.allocations=w.allocations.filter(a=>w.isManualRow(a)&&a.shipmentModel==='S4250');   // only the 192 pallet is placed (BL: S4250 8, others full)
  w.recalcDerived();w.renderCalc();toasts.length=0;
  addManual([[0,8],[1,40],[2,64],[3,40]],'mix');
  const mm=w.allocations.filter(a=>a.remark==='Manual'&&w.isMixAllocation(a));
  ok(mm.length===4,'4 Manual rows in the Mix pallet ('+mm.length+')');
  ok(groups().length===1&&new Set(mm.map(a=>a.mixGroup)).size===1,'ONE Mix Pallet group — not split into Mix Pallet 1 + 2 ('+groups().join(', ')+')');
  ok(mm.every(a=>a.mixLock===true&&a.manual===true),'its rows are locked as one pallet (mixLock) and as Manual');
  const lay=w.calculateMixPalletLayouts();
  ok(lay.length===1&&lay[0].cartons===24&&lay[0].totalHeight>130,'one group of 24 cartons, taller than 130 cm ('+lay.map(g=>g.group+' '+g.cartons+' CTN '+Math.round(g.totalHeight)+' cm').join(' | ')+')');
  ok(w.physicalPalletCount()===2,'physical pallets = 192 pallet + 1 Mix Pallet = 2 ('+w.physicalPalletCount()+')');
  ok(w.allocations.every(a=>!a.mixFam),'no split family token on any row');
  await tick();
  ok(toasts.some(t=>/สูง/.test(t)&&/130/.test(t)&&/1 Pallet/.test(t)),'a warning says the pallet is above 130 cm but kept as 1 Pallet');
  ok(lay[0].locked===true&&/ไม่แตกอัตโนมัติ/.test(lay[0].status),'the Mix card status says it is Manual / not split ('+lay[0].status+')');
  ok($('savePlanBtn').disabled===false,'Save is still allowed (the pallet fits the container)');

  // ---------- 2. it stays one after Recalculate, Actual Qty and a typed Qty
  w.recalculateAll();
  ok(groups().length===1&&w.allocations.filter(a=>w.isMixAllocation(a)).length===4,'Recalculate keeps it as ONE Mix Pallet');
  w.setActual(2,'70');
  const lockedG=new Set(w.allocations.filter(a=>a.mixLock).map(a=>a.mixGroup));
  ok(lockedG.size===1&&w.allocations.filter(a=>a.mixLock).length===4,'Actual WH Qty of another Model (+6 PCS go to a new Pallet เศษ) keeps the Manual Mix as ONE Mix Pallet (groups: '+groups().join(', ')+')');
  w.setActual(2,'');
  const ix=w.allocations.findIndex(a=>a.shipmentModel==='X7850'&&w.isMixAllocation(a));
  w.editAlloc(ix,'qtyPallet','56');
  ok(groups().length===1&&w.allocations[ix].qtyPallet===56&&w.allocations[ix].mixLock===true,'typing a new Qty/Pallet in a Mix row keeps the group whole');
  const noteTxt=d.body.textContent.replace(/\s+/g,' ');
  ok(/Manual Mix Pallet ที่เลือกรวมเป็น 1 Pallet จะไม่ถูกแตก/.test(noteTxt)||!w.allocations.some(a=>a.mixFam),'the page does not claim every tall Mix group is split');

  // ---------- 3. small Manual Mix (≤ 130 cm) is unchanged
  setup([['S4250',200],['S5250',40]]);
  w.allocations=[];w.recalcDerived();
  addManual([[0,8],[1,8]],'mix');
  ok(groups().length===1&&w.calculateMixPalletLayouts()[0].totalHeight<=130,'a small Manual Mix pallet is one group, height ≤ 130 cm');
  const sm=w.calculateMixPalletLayouts()[0];ok(!/ไม่แตกอัตโนมัติ/.test(sm.status),'…and shows the normal height status');

  // ---------- 4. "separate" mode: one pallet per Model, nothing locked as a mix
  setup(FOUR);w.allocations=[];w.recalcDerived();
  addManual([[0,8],[1,40],[2,64],[3,40]],'sep');
  ok(w.allocations.filter(a=>a.manual===true&&!w.isMixAllocation(a)).length===4&&!w.allocations.some(a=>a.mixLock),'separate mode: 4 standalone pallets, no mixLock');

  // ---------- 5. Clear Manual Pallets returns to the automatic arrangement (which may split again)
  setup(FOUR);w.allocations=[];w.recalcDerived();
  addManual([[0,8],[1,40],[2,64],[3,40]],'mix');
  ok(groups().length===1,'(manual Mix is one group)');
  w.clearManualPallets();
  ok(w.allocations.every(a=>!a.mixLock&&a.manual!==true)&&groups().length===2,'Clear Manual Pallets → automatic arrangement again (same-size Models together, FH alone: '+groups().join(', ')+')');

  // ---------- 6. another automatic remainder group never takes the Manual Mix name
  setup([['S4250',200],['S5250',40],['X7850',64],['FH',40],['S4250B',30]],PARTS().concat([part('S4250B',{qtyPallet:200})]));
  w.allocations=[];w.recalcDerived();
  addManual([[1,40],[2,64]],'mix');
  w.recalculateAll();   // Mix Pallet numbers run in one sequence, so the Manual group may be renumbered - it must stay ONE group, apart from the automatic one
  const gm=w.allocations.find(a=>a.mixLock).mixGroup;
  const others=new Set(w.allocations.filter(a=>w.isMixAllocation(a)&&!a.mixLock).map(a=>a.mixGroup));
  ok(others.size>=1&&!others.has(gm)&&w.allocations.filter(a=>a.mixLock&&a.mixGroup===gm).length===2,'automatic groups do not reuse the Manual Mix name ('+gm+' vs '+[...others].join(', ')+')');
  ok(['S4250','S5250','X7850','FH','S4250B'].every(m=>w.allocations.filter(a=>a.shipmentModel===m).reduce((s,a)=>s+a.qtyPallet,0)===w.models.find(x=>x.model===m).planQty),'every Model total still equals its Shipment Qty');

  ok(errs.length===0,'no script errors ('+errs.join(' | ')+')');
  console.log(fail?fail+' FAILED':'all manualmix322 tests passed');process.exit(fail?1:0);
},400);
