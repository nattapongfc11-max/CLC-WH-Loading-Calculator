// v3.23 · Mix Pallet: cartons of the SAME / a SIMILAR size go on a pallet together first; only when there is no similar size are they mixed with other sizes
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};w.toast=()=>{};
const $=id=>d.getElementById(id);
// carton "A" 28.2 x 46.4 x 43.3 (8 pcs) · "B" 29 x 50.8 x 34.3 (4 pcs) · "S" small 20 x 15 x 12 (20 pcs)
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:46.4,cartonW:28.2,cartonH:43.3,qtyPallet:200,palletD:110,palletW:110,palletH:129,netPC:1.25,grossCarton:11,grossPallet:235,palletStack:'N'},o||{});
const B_={qtyCarton:4,cartonD:50.8,cartonW:29,cartonH:34.3},S_={qtyCarton:20,cartonD:20,cartonW:15,cartonH:12,qtyPallet:400};
function setup(list,parts){
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=parts;w.models=list.map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
}
const rowsOf=m=>w.allocations.filter(a=>a.shipmentModel===m);
const grp=m=>[...new Set(rowsOf(m).filter(a=>w.isMixAllocation(a)).map(a=>a.mixGroup))];
const same=(a,b)=>grp(a).length===1&&grp(b).length===1&&grp(a)[0]===grp(b)[0];
const total=m=>rowsOf(m).reduce((s,a)=>s+a.qtyPallet,0);
const totalsOk=list=>list.every(([m,q])=>total(m)===q);

setTimeout(()=>{
  // ---------- 1. similarity rule
  const r=(D,W,H)=>({cartonD:D,cartonW:W,cartonH:H});
  ok(w.mixSimilar(r(46.4,28.2,43.3),r(46.4,28.2,43.3)),'same size is similar');
  ok(w.mixSimilar(r(46.4,28.2,43.3),r(28.2,46.4,43.3)),'a carton turned 90° (D and W swapped) is the same size');
  ok(w.mixSimilar(r(46.4,28.2,43.3),r(47.5,29.5,44.5)),'1 - 1.3 cm difference on every side is similar');
  ok(!w.mixSimilar(r(46.4,28.2,43.3),r(50.8,29,34.3)),'29 x 50.8 x 34.3 is NOT similar to 28.2 x 46.4 x 43.3');
  ok(!w.mixSimilar(r(46.4,28.2,43.3),r(46.4,28.2,30)),'a different height only is not similar');
  ok(!w.mixSimilar(r(46.4,28.2,43.3),r(0,28.2,43.3)),'a carton without size is never similar');
  ok(w.mixSimilar(r(100,60,50),r(107,64,53)),'large cartons: 8 % counts when it is more than 3 cm');

  // ---------- 2. the reported case: same size Models share a Mix Pallet, the other size is not forced in
  const P1=[part('S4250'),part('S5250'),part('X7850'),part('FH',B_)];
  const L1=[['S4250',208],['S5250',40],['X7850',64],['FH',40]];   // S4250: one full pallet of 200 + 8 left over
  setup(L1,P1);
  ok(same('S4250','S5250')&&same('S5250','X7850'),'S4250 + S5250 + X7850 (all 28.2 x 46.4 x 43.3) are on ONE Mix Pallet ('+grp('S5250')+')');
  ok(grp('FH').length===1&&grp('FH')[0]!==grp('S5250')[0],'FH (29 x 50.8 x 34.3) is not mixed into it (together they would be 168 cm)');
  ok(rowsOf('FH').filter(a=>w.isMixAllocation(a)).length===1&&rowsOf('FH')[0].qtyPallet===40&&/^Mix Rem/.test(grp('FH')[0]),'FH stays whole as one Pallet เศษ ('+grp('FH')+')');
  ok(totalsOk(L1),'every Model total equals its Shipment Qty');
  ok(w.allocations.every(a=>!a.mixFam),'nothing was cut into pieces');

  // ---------- 3. similar (not identical) sizes are grouped too
  const P3=[part('A1'),part('A2',{cartonD:47.5,cartonW:29.2,cartonH:44.5}),part('A3',{cartonD:46,cartonW:28.9,cartonH:42}),part('B1',B_)];
  const L3=[['A1',40],['A2',40],['A3',24],['B1',20]];
  setup(L3,P3);
  ok(same('A1','A2')&&same('A2','A3'),'cartons within the tolerance (A1, A2, A3) are on the same Mix Pallet ('+grp('A1')+' / '+grp('A2')+' / '+grp('A3')+')');
  ok(totalsOk(L3),'totals unchanged');

  // ---------- 4. no similar size: the nearest other size is used when it fits 130 cm
  const P4=[part('A1'),part('A2'),part('B1',B_),part('S1',S_)];
  const L4=[['A1',40],['A2',24],['B1',8],['S1',40]];   // A1 + A2 same size (8 ctn) · B1 (2 ctn) and S1 (2 ctn) have no same-size partner
  setup(L4,P4);
  ok(same('A1','A2'),'A1 + A2 (same size) share a Mix Pallet');
  const gB=grp('B1')[0],gS=grp('S1')[0];
  const sizes=m=>w.allocations.filter(a=>a.shipmentModel===m&&w.isMixAllocation(a));
  ok(gB&&gS&&sizes('B1').length===1&&sizes('S1').length===1,'B1 and S1 each stay whole (one row each)');
  const palletsOf=w.physicalPalletCount();
  ok(palletsOf<=2,'no size has a partner, so they are mixed with other sizes inside 130 cm: '+palletsOf+' pallets');
  ok(w.calculateMixPalletLayouts().every(g=>g.totalHeight<=130),'every Mix Pallet is within 130 cm');
  ok(totalsOk(L4),'totals unchanged');

  // ---------- 5. other sizes are NOT mixed when they would not fit one pallet (168 cm) — see 2; and a lone small remainder joins the nearest group
  const P5=[part('A1'),part('A2'),part('S1',S_)];
  const L5=[['A1',40],['A2',24],['S1',40]];
  setup(L5,P5);
  ok(same('A1','A2')&&same('A1','S1'),'S1 (no similar size) is mixed with the nearest group because the pallet stays ≤ 130 cm ('+grp('A1')+' / '+grp('S1')+')');
  ok(w.calculateMixPalletLayouts().every(g=>g.totalHeight<=130),'… and that pallet is within 130 cm');

  // ---------- 6. whole Models stay together; the group is only cut by height when that needs fewer pallets
  const P6=['T1','T2','T3'].map(m=>part(m));
  const L6=[['T1',72],['T2',72],['T3',72]];   // 3 x 9 cartons: whole Models need 3 pallets, cutting by height needs 2
  setup(L6,P6);
  ok(w.physicalPalletCount()===2&&w.allocations.some(a=>a.mixFam),'3 x 9 cartons of one size: cut by height into 2 pallets (not 3) ('+[...new Set(w.allocations.map(a=>a.mixGroup))]+')');
  ok(totalsOk(L6),'totals unchanged');
  const L6b=[['T1',128],['T2',128],['T3',128]];   // 3 x 16 cartons: each Model fills one pallet (99.6 cm), whole Models need 3, cutting needs 3 too
  setup(L6b,P6);
  ok(w.allocations.length===3&&w.allocations.every(a=>!a.mixFam)&&w.physicalPalletCount()===3,'when whole Models need the same number of pallets, no Model is cut into pieces');

  // ---------- 7. Stack toggle keeps the size grouping
  setup(L1,P1);
  const iFH=w.allocations.findIndex(a=>a.shipmentModel==='FH');w.setStack(iFH,'N');
  ok(same('S4250','S5250')&&grp('FH')[0]!==grp('S5250')[0]&&totalsOk(L1),'changing a Stack setting re-groups by size (same-size Models still together)');
  w.recalculateAll();
  const g1=grp('S5250')[0],g2=grp('FH')[0];w.recalculateAll();
  ok(grp('S5250')[0]===g1&&grp('FH')[0]===g2,'Recalculate is stable (same groups every time)');

  // ---------- 8. a Manual Mix Pallet is left alone; the automatic remainders are still grouped by size
  setup([['S4250',208],['S5250',40],['X7850',64],['FH',40],['A9',16]],P1.concat([part('A9')]));
  w.allocations=w.allocations.filter(a=>false);w.recalcDerived();
  w.addManualAllocation();w.manSet(1,40);w.manSet(3,40);w.manMode('mix');w.manualConfirm();   // S5250 + FH on one Manual Mix pallet
  w.recalculateAll();
  const lock=w.allocations.filter(a=>a.mixLock);
  ok(lock.length===2&&new Set(lock.map(a=>a.mixGroup)).size===1,'the Manual Mix Pallet (S5250 + FH) is kept as chosen');
  ok(rowsOf('S4250').some(a=>a.mixGroup&&w.isMixAllocation(a))&&grp('S4250')[0]!==lock[0].mixGroup,'the automatic remainders (S4250, X7850, A9) are not put into the Manual pallet');
  ok(['S4250','X7850','A9'].every(m=>grp(m).length===1)&&same('S4250','X7850')&&same('X7850','A9'),'…they share one Mix Pallet by size');
  ok(total('S4250')===208&&total('S5250')===40&&total('X7850')===64&&total('FH')===40&&total('A9')===16,'totals unchanged');

  // ---------- 9. missing carton size: no crash, kept together
  setup([['A1',40],['N1',40],['N2',40]],[part('A1'),part('N1',{cartonD:0,cartonW:0,cartonH:0}),part('N2',{cartonD:0,cartonW:0,cartonH:0})]);
  ok(same('N1','N2')&&grp('A1')[0]!==grp('N1')[0],'Models without a carton size are kept together, apart from sized ones');

  // ---------- 10. page note + printing of the rule
  setup(L1,P1);
  const note=d.getElementById('mixCalcPanel').textContent.replace(/\s+/g,' ');
  ok(/กล่องขนาดเดียวกัน \/ ใกล้เคียงกัน/.test(note)&&/130 cm/.test(note),'the Mix Pallet panel explains the rule (same / similar size first, then other sizes ≤ 130 cm)');

  ok(errs.length===0,'no script errors ('+errs.join(' | ')+')');
  console.log(fail?fail+' FAILED':'all mixsize323 tests passed');process.exit(fail?1:0);
},400);
