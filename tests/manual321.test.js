// v3.21 · a pallet set by hand (Manual) is LOCKED: its quantity is kept when the plan is recalculated; the automatic pallets only take the rest of each Model
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const toasts=[];w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};
const $=id=>d.getElementById(id);
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:10,cartonD:40,cartonW:30,cartonH:25,qtyPallet:200,palletD:110,palletW:110,palletH:138,netPC:1.2,grossCarton:13,grossPallet:290,palletStack:'N'},o||{});
const sum=(m,rows)=>(rows||w.allocations).filter(a=>a.shipmentModel===m).reduce((s,a)=>s+Number(a.qtyPallet||0),0);
const man=m=>w.allocations.filter(a=>a.shipmentModel===m&&a.manual===true);
const auto=m=>w.allocations.filter(a=>a.shipmentModel===m&&a.manual!==true);
function setup(list,parts){
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=parts||[part('A'),part('B',{palletStack:'Y',qtyPallet:100,grossPallet:150}),part('C'),part('D')];
  w.models=list.map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
}
function addManual(items,mode){ // items = [[modelIndex, qty], …]
  w.addManualAllocation();items.forEach(([i,q])=>w.manSet(i,q));if(mode)w.manMode(mode);w.manualConfirm();
}

setTimeout(()=>{
  w.toast=(m)=>{toasts.push(String(m))};

  // ---------- 1. a Manual pallet survives Recalculate; automatic pallets only take the remainder
  setup([['A',450],['B',300]]);
  addManual([[0,120]]);addManual([[1,190]]);
  ok(man('A').length===1&&man('A')[0].qtyPallet===120&&man('A')[0].remark==='Manual','Manual pallet A = 120 is flagged manual (remark "Manual")');
  w.recalculateAll();
  ok(man('A').length===1&&man('A')[0].qtyPallet===120,'Recalculate keeps Manual pallet A = 120');
  ok(man('B').length===1&&man('B')[0].qtyPallet===190,'Recalculate keeps Manual pallet B = 190');
  ok(sum('A')===450&&sum('B')===300,'Model totals still equal the Shipment Qty (A '+sum('A')+' / B '+sum('B')+')');
  ok(auto('A').reduce((s,a)=>s+a.qtyPallet,0)===330,'automatic A pallets take only the rest (450 − 120 = 330)');
  ok(auto('B').reduce((s,a)=>s+a.qtyPallet,0)===110,'automatic B pallets take only the rest (300 − 190 = 110)');

  // ---------- 2. Actual WH Qty changes: only the automatic pallets move
  w.setActual(0,'500');
  ok(man('A')[0].qtyPallet===120&&sum('A')===500,'Actual A = 500 → Manual stays 120, total 500 ('+sum('A')+')');
  w.setActual(0,'');
  ok(man('A')[0].qtyPallet===120&&sum('A')===450,'Actual cleared → back to 450, Manual still 120');

  // ---------- 3. weights / cartons follow the Manual quantity
  const m0=man('A')[0];
  ok(Math.abs(m0.netKg-120*1.2)<0.01,'Net kg follows the Manual qty (120 × 1.2 = '+m0.netKg+')');
  ok(m0.grossKgPallet>m0.netKg&&m0.ctnNo===12,'Gross > Net and cartons = 12 for 120 PCS (ctn '+m0.ctnNo+')');

  // ---------- 4. add another Model / remove a Model: other Manual pallets stay
  w.models.push({model:'C',planQty:90,actualQty:null,packingModel:'C'});w.generateAllocations();w.renderCalc();
  ok(man('A')[0].qtyPallet===120&&man('B')[0].qtyPallet===190&&sum('C')===90,'adding Model C keeps both Manual pallets and arranges C');
  w.removeModel(2);
  ok(man('A').length===1&&man('B').length===1&&sum('C')===0,'removing Model C keeps the others');
  w.models.push({model:'C',planQty:90,actualQty:null,packingModel:'C'});addManual([[2,50]]);w.removeModel(2);
  ok(man('C').length===0,'removing a Model also drops its own Manual pallet');

  // ---------- 5. typing Qty/Pallet in the table locks that row
  setup([['A',450]]);
  const first=w.allocations.findIndex(a=>a.shipmentModel==='A');
  w.editAlloc(first,'qtyPallet','150');
  ok(w.allocations[first].manual===true&&w.allocations[first].qtyPallet===150,'typing Qty/Pallet = 150 in the table marks the row Manual');
  w.recalculateAll();
  ok(man('A').length===1&&man('A')[0].qtyPallet===150&&sum('A')===450,'Recalculate keeps the typed 150, total still 450 ('+sum('A')+')');
  const inp=[...d.querySelectorAll('#allocations input.qty-man')];
  ok(inp.length===1&&inp[0].value==='150','the table marks the locked Qty/Pallet cell (class qty-man)');

  // ---------- 6. Manual over the Shipment Qty: nothing is dropped, auto pallets get 0, user is warned
  setup([['A',100]]);toasts.length=0;
  w.allocations.push(Object.assign(w.makeAlloc(w.models[0],w.parts[0],5,0,160,'N','N',1),{remark:'Manual',manual:true}));
  w.generateAllocations();
  ok(man('A')[0].qtyPallet===160&&auto('A').length===0,'Manual 160 > Shipment 100: Manual kept, no automatic pallet added');
  ok(toasts.some(t=>/เกินยอด/.test(t)&&/A 160/.test(t)),'a warning says the Manual quantity is over the Shipment Qty');

  // ---------- 7. Stack = Y Model: Manual above one pallet is a stacked pair, height follows
  setup([['B',300]]);
  addManual([[0,190]]);
  const b=man('B')[0];
  ok(b.stack==='Y'&&b.qtyPallet===190,'Manual B = 190 on a Stack = Y Model (qty/pallet 100) is a stacked pallet (Stack '+b.stack+')');
  ok(b.palletH>138*1.5,'its height is the stacked height ('+b.palletH+' cm)');
  w.recalculateAll();
  ok(man('B')[0].stack==='Y'&&man('B')[0].qtyPallet===190&&sum('B')===300,'Recalculate keeps Stack = Y and 190');
  addManual([[0,60]]);
  ok(man('B').find(a=>a.qtyPallet===60).stack==='N','Manual B = 60 (≤ one pallet) stays a single pallet (Stack N)');

  // ---------- 8. Manual Mix pallet is kept and not mixed up with the automatic remainder pallet
  setup([['A',250],['C',230]]);   // A: 200 + 50 · C: 200 + 30 (two remainder pallets → one auto "Mix Pallet")
  addManual([[0,30],[1,20]],'mix');
  const mixRows=w.allocations.filter(a=>a.manual===true);
  ok(mixRows.length===2&&mixRows[0].mixGroup===mixRows[1].mixGroup&&/^Mix Pallet \d+$/.test(mixRows[0].mixGroup),'Manual Mix pallet: two Models in one group ('+mixRows.map(a=>a.mixGroup).join(' / ')+')');
  const g=mixRows[0].mixGroup;
  w.recalculateAll();
  const after=w.allocations.filter(a=>a.manual===true);
  ok(after.length===2&&after.every(a=>a.mixGroup===g)&&after[0].qtyPallet+after[1].qtyPallet===50,'Recalculate keeps the Manual Mix pallet as one group with the same quantities');
  const autoGroups=new Set(w.allocations.filter(a=>a.manual!==true&&a.mixGroup&&String(a.mixGroup).toUpperCase()!=='N').map(a=>a.mixGroup));
  ok(![...autoGroups].includes(g),'automatic remainder pallets never reuse the Manual Mix name ('+[...autoGroups].join(', ')+')');
  ok(sum('A')===250&&sum('C')===230,'Model totals unchanged (A '+sum('A')+' / C '+sum('C')+')');

  // ---------- 9. Clear Manual Pallets
  const btn=$('clearManualBtn');
  ok(!!btn&&btn.style.display!=='none','"Clear Manual Pallets" button is shown while a Manual pallet exists');
  w.clearManualPallets();
  ok(w.allocations.every(a=>a.manual!==true)&&!w.allocations.some(a=>/^manual$/i.test(a.remark||'')),'Clear removes every Manual pallet');
  ok(sum('A')===250&&sum('C')===230,'…and the plan is arranged again from the Part Master (A '+sum('A')+' / C '+sum('C')+')');
  ok($('clearManualBtn').style.display==='none','the button hides again when no Manual pallet is left');

  // ---------- 10. nothing manual → same result as before (no behaviour change)
  setup([['A',330]]);
  ok(w.allocations.length===2&&w.allocations[0].qtyPallet===200&&w.allocations[1].qtyPallet===130&&w.allocations.every(a=>!a.manual),'without Manual pallets the plan is arranged exactly as before (200 + 130)');

  // ---------- 11. old saved plans: remark "Manual" without the flag is still treated as Manual
  setup([['A',450]]);
  w.allocations[0].remark='Manual';delete w.allocations[0].manual;const q0=w.allocations[0].qtyPallet;
  w.generateAllocations();
  ok(w.allocations.some(a=>String(a.remark).toLowerCase()==='manual'&&a.qtyPallet===q0)&&sum('A')===450,'a legacy row with remark "Manual" is kept as Manual too');

  ok(errs.length===0,'no script errors ('+errs.join(' | ')+')');
  console.log(fail?fail+' FAILED':'all manual321 tests passed');process.exit(fail?1:0);
},400);
