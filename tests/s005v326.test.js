// v3.26 · plan PTM-261203-S-005 (Manual Mix of DEH-S4250BT, DEH-S5250BT, DEH-X7850BT, FH-S725BT)
// (1) Layer 3 (the incomplete top layer of 8 cartons: S5250 x 5 + S4250 x 1 + FH x 2) is laid as a PINWHEEL like the warehouse photo of FH-S725BT x 8
//     (four arms of 2 cartons turned around the centre) instead of zones.
// (2) A full pallet whose Part Master height is the LOAD ALONE (DEH-S4250BT: 3 layers x 43.3 = 129.9, no pallet) gets the 13 cm pallet added in the calculation (142.9).
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};w.toast=()=>{};
const $=id=>d.getElementById(id);
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:28.2,cartonW:46.4,cartonH:43.3,qtyPallet:192,palletD:110,palletW:110,palletH:129.9,netPC:1.25,grossCarton:11,grossPallet:235,palletStack:'N'},o||{});
const PARTS=()=>[part('DEH-S4250BT/XNGS'),part('DEH-S5250BT/XNGS',{qtyPallet:200,palletH:142.9}),part('DEH-X7850BT/XNGS',{qtyPallet:200,palletH:142.9}),part('FH-S725BT/XNES',{qtyCarton:4,cartonD:29,cartonW:50.8,cartonH:34.3,qtyPallet:200,palletH:147.2})];
const T=(model,D,W,H,count)=>({key:model+'|'+D+'|'+W+'|'+H,model,packingModel:model,w:W,d:D,h:H,count});
const noOverlap=pl=>{for(let i=0;i<pl.length;i++)for(let j=i+1;j<pl.length;j++){const a=pl[i],b=pl[j];if(!(a.x+a.w<=b.x+1e-6||b.x+b.w<=a.x+1e-6||a.y+a.d<=b.y+1e-6||b.y+b.d<=a.y+1e-6))return false}return true};
const inside=pl=>pl.every(p=>p.x>=-3-1e-6&&p.y>=-3-1e-6&&p.x+p.w<=113+1e-6&&p.y+p.d<=113+1e-6);
function addManual(items,mode){w.addManualAllocation();items.forEach(([i,q])=>w.manSet(i,q));if(mode)w.manMode(mode);w.manualConfirm()}

setTimeout(()=>{
  // ---------- 1. the packer on the real S-005 cartons
  const deh=(k,n)=>T(k,28.2,46.4,43.3,n),fh=n=>T('FH-S725BT/XNES',29,50.8,34.3,n);
  const pk=w.mixPackGroup([deh('DEH-S4250BT/XNGS',1),deh('DEH-S5250BT/XNGS',5),deh('DEH-X7850BT/XNGS',8),fh(10)]);
  const H=13+pk.stack.reduce((t,x)=>t+x.h,0);
  ok(pk.stack.length===3&&Math.abs(H-133.9)<0.05&&!pk.unplaced.length,'3 layers, 133.9 cm, every carton placed ('+pk.stack.map(x=>x.layer.pattern+' '+x.layer.cartons)+')');
  const [L1,L2,L3]=pk.stack;
  ok(L1.layer.pattern==='column'&&L1.layer.byModel.length===1&&L1.layer.byModel[0].model==='DEH-X7850BT/XNGS','Layer 1 stays a pure Column of X7850 x 8 (a full layer is not changed)');
  ok(L2.layer.pattern==='pinwheel'&&L2.layer.byModel.length===1&&L2.layer.byModel[0].model==='FH-S725BT/XNES','Layer 2 stays the FH x 8 Pinwheel');
  const l3=L3.layer,pl=l3.placements;
  ok(l3.pattern==='pinwheel'&&l3.cartons===8,'Layer 3 is a PINWHEEL of 8 cartons (was Zones)');
  const cnt={};pl.forEach(p=>cnt[p.model]=(cnt[p.model]||0)+1);
  ok(cnt['DEH-S5250BT/XNGS']===5&&cnt['DEH-S4250BT/XNGS']===1&&cnt['FH-S725BT/XNES']===2,'Layer 3 holds S5250 x 5 + S4250 x 1 + FH x 2 ('+JSON.stringify(cnt)+')');
  ok(noOverlap(pl)&&inside(pl),'no two cartons overlap and everything is inside the 116 x 116 envelope');
  ok(l3.overhang<1e-6&&l3.spanX<=108&&l3.spanY<=108,'nothing hangs over the pallet; the layer is more compact than the old Zones (112.8 x 104.4) -> '+l3.spanX.toFixed(1)+' x '+l3.spanY.toFixed(1));
  // four arms: every carton belongs to an arm of 2 cartons (same size, side by side)
  const fp=p=>Math.round(p.w*10)+'x'+Math.round(p.d*10);
  const fhArm=pl.filter(p=>p.model==='FH-S725BT/XNES');
  ok(fhArm.length===2&&fp(fhArm[0])===fp(fhArm[1])&&Math.abs(fhArm[0].x-fhArm[1].x)<1e-6&&Math.abs(Math.abs(fhArm[0].y-fhArm[1].y)-fhArm[0].d)<1e-6,'the 2 FH cartons form one arm (stacked, touching)');
  ok(L3.partial&&Math.abs(l3.hGap-9)<0.05,'it is still the top-only layer: height gap 9 cm inside it ('+l3.hGap.toFixed(1)+')');

  // ---------- 2. the rule that decides "no pallet in the Part Master height"
  const mk=(h,ch,o)=>Object.assign({palletH:h,cartonH:ch,palletD:110,palletW:110},o||{});
  ok(w.pmBaseMissing(mk(129.9,43.3))===true,'129.9 = 3 x 43.3: the load alone -> pallet missing');
  ok(w.pmBaseMissing(mk(142.9,43.3))===false,'142.9 = 13 + 3 x 43.3: the pallet is already in it');
  ok(w.pmBaseMissing(mk(99.6,43.3))===false&&w.pmBaseMissing(mk(81.6,34.3))===false,'99.6 and 81.6 (13 + 2 layers) are untouched');
  ok(w.pmBaseMissing(mk(147.2,34.3))===false,'147.2 with 34.3 cm cartons (not whole layers, not 13 + whole layers) is taken as it is');
  ok(w.pmBaseMissing(mk(48,48,{palletD:33.5,palletW:55.5}))===false,'loose-carton record (pallet = the carton) has no pallet to add');
  ok(w.pmBaseMissing(mk(13,13))===false&&w.pmBaseMissing(mk(26,13))===false,'13 cm cartons: 13 + layers also is whole layers -> never adds');
  ok(w.pmSpan(mk(129.9,43.3))===129.9&&Math.abs(w.pmSpan(mk(142.9,43.3))-129.9)<1e-9,'the layer stack height is 129.9 for both records');

  // ---------- 3. through the app: 200 pcs of DEH-S4250BT = Full pallet 1 (192) + 8 cartons
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=PARTS();
  w.models=[['DEH-S4250BT/XNGS',200],['DEH-S5250BT/XNGS',40],['DEH-X7850BT/XNGS',64],['FH-S725BT/XNES',40]].map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
  const i0=w.allocations.findIndex(a=>a.shipmentModel==='DEH-S4250BT/XNGS'&&Number(a.qtyPallet)===192);
  ok(i0>=0&&Math.abs(w.allocations[i0].palletH-142.9)<0.05,'Full pallet 1 (DEH-S4250BT x 192): H = 142.9 cm = 129.9 + 13 cm pallet (was 129.9) -> '+(i0>=0&&w.allocations[i0].palletH));
  ok(Math.abs(w.parts[0].palletH-129.9)<1e-9,'Part Master is not changed (still 129.9)');
  const boxes=[...$('allocations').querySelectorAll('input')].map(i=>i.value);
  ok(boxes.includes('143'),'the H box of the Full pallet shows 143 (whole cm)');
  w.editAlloc(i0,'qtyPallet','8');
  ok(Math.abs(w.allocations[i0].palletH-56.3)<0.05,'a partial pallet of 1 carton = 13 + 43.3 = 56.3 cm (13 + one real 43.3 cm layer; the old figure was 13 + 38.97) -> '+w.allocations[i0].palletH);
  w.editAlloc(i0,'qtyPallet','192');
  ok(Math.abs(w.allocations[i0].palletH-142.9)<0.05,'back to 192 pcs: 142.9 again');
  const cbm=(w.allocations[i0].palletD*w.allocations[i0].palletW*w.allocations[i0].palletH)/1e6;
  ok(Math.abs(cbm-1.7291)<0.001,'the pallet CBM uses the new height (110 x 110 x 142.9 = 1.729 m³)');

  // ---------- 4. the same plan as a Manual Mix of the 4 Models: the Mix card
  w.allocations=w.allocations.filter(a=>w.isManualRow(a)&&a.shipmentModel==='DEH-S4250BT/XNGS');
  w.parts=PARTS();w.models=[['DEH-S4250BT/XNGS',200],['DEH-S5250BT/XNGS',40],['DEH-X7850BT/XNGS',64],['FH-S725BT/XNES',40]].map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  w.allocations=[];w.generateAllocations();
  const a0=w.allocations.findIndex(a=>a.shipmentModel==='DEH-S4250BT/XNGS'&&Number(a.qtyPallet)===192);w.editAlloc(a0,'qtyPallet','192');
  w.allocations=w.allocations.filter(a=>w.isManualRow(a)&&a.shipmentModel==='DEH-S4250BT/XNGS');w.recalcDerived();w.renderCalc();
  addManual([[0,8],[1,40],[2,64],[3,40]],'mix');
  const lay=w.calculateMixPalletLayouts();
  ok(lay.length===1&&lay[0].layers===3&&Math.abs(lay[0].totalHeight-133.9)<0.05,'Manual Mix Pallet: 24 cartons, 3 layers, 133.9 cm');
  const mt=$('mixCalcPanel').textContent.replace(/\s+/g,' ');
  ok((mt.match(/Pinwheel/g)||[]).length>=2,'the Mix card names the Pinwheel pattern for Layer 2 and Layer 3 ('+(mt.match(/Pinwheel/g)||[]).length+')');
  ok(/Calculated Height: 134 cm/.test(mt),'Calculated Height 134 cm (13 cm pallet included)');

  ok(errs.length===0,'no script errors ('+errs.join(' | ')+')');
  console.log(fail?'FAILED '+fail:'ALL PASSED');process.exit(fail?1:0);
},400);
