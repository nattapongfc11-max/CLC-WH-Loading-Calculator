// v3.27 · plan PTM-261203-S-006: DMH-Z5350BT02/XNCS (4 pcs per carton, 53.7 x 34.4 x 35.5 cm). The Part Master says 72 pcs per pallet (18 cartons) on a height of 142 cm (4 x 35.5 = 4.5 cartons per layer),
// so 23 cartons became 6 layers = 206.5 cm in the height calculation and 5 layers in the drawing, while 6 cartons really fit on one layer (2 x 3) -> 6 + 6 + 6 + 5 = 4 layers = 155 cm.
// The number of cartons per layer is now ONE figure used by the height and the drawing: the Part Master figure when it is a whole number, otherwise what the carton allows on the pallet.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};w.toast=()=>{};
const $=id=>d.getElementById(id);
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:28.2,cartonW:46.4,cartonH:43.3,qtyPallet:192,palletD:110,palletW:110,palletH:142.9,netPC:1.25,grossCarton:11,grossPallet:235,palletStack:'N'},o||{});
const DMH=()=>part('DMH-Z5350BT02/XNCS',{qtyCarton:4,cartonW:53.7,cartonD:34.4,cartonH:35.5,qtyPallet:72,palletH:142});
const DEH=()=>part('DEH-S4250BT/XNGS');                       // a record that hangs together: 192 pcs = 24 cartons = 3 layers x 8, 142.9 = 13 + 3 x 43.3
const PARTS=()=>[DMH(),DEH()];
function setup(list){
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=PARTS();
  w.models=list.map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
}
const lines=a=>{const lv=w.palletLevels({mix:false,rows:[a],units:null,key:'x'},[]);return lv.bad?[]:lv.parts.map(p=>w.levelLines(p).map(g=>'Layer '+g.from+(g.to>g.from?'-'+g.to:'')+' '+g.n+(g.partial?' ('+g.partial+'%)':'')))};

setTimeout(()=>{
  const dmh=DMH(),Lf=Math.max(1,Math.round(w.pmSpan(dmh)/35.5));
  // ---------- 1. the one figure "cartons per layer"
  ok(w.mixLayerCap({key:'u',w:53.7,d:34.4})===6,'the carton 53.7 x 34.4 really takes 6 on one layer of the 110 x 110 pallet (2 x 3)');
  ok(Math.abs((72/4)/4-4.5)<1e-9,'the Part Master alone says (72 / 4 pcs) / 4 layers = 4.5 cartons per layer (not a whole number)');
  ok(w.pmPerLayer(dmh,53.7,34.4,Lf)===6,'-> cartons per layer = 6 (what the carton allows, not 4.5 / 5) -> '+w.pmPerLayer(dmh,53.7,34.4,Lf));
  const deh=DEH(),Ld=Math.max(1,Math.round(w.pmSpan(deh)/43.3));
  ok(w.pmPerLayer(deh,46.4,28.2,Ld)===8,'a record that hangs together (192 pcs / 8 = 24 cartons, 3 layers) keeps its own 8 per layer');
  ok(w.pmBaseMissing(dmh)===false,'142 = 4 x 35.5 is NOT taken as "load only" when the cartons per layer are not whole (no 13 cm invented)');

  // ---------- 2. S-006: 92 pcs = 23 cartons on one pallet
  setup([['DMH-Z5350BT02/XNCS',92]]);
  const i=w.allocations.findIndex(a=>a.shipmentModel==='DMH-Z5350BT02/XNCS');
  ok(i>=0,'the plan generates a pallet for DMH-Z5350BT02/XNCS ('+(i>=0&&w.allocations[i].qtyPallet)+' pcs)');
  w.editAlloc(i,'qtyPallet','92');
  let a=w.allocations[i];
  ok(Number(a.qtyPallet)===92,'Qty/Pallet is 92 pcs = 23 cartons');
  ok(Math.abs(a.palletH-155)<0.05,'H = 155 cm = 13 + 4 layers x 35.5 (was 206.5 = 13 + 6 layers) -> '+a.palletH);
  const L=lines(a);
  ok(L.length===1&&L[0].join(' | ')==='Layer 1-3 6 | Layer 4 5 (83%)','the drawing: 3 layers of 6 + a top layer of 5 -> '+JSON.stringify(L));
  ok(Math.abs(w.unitHeightFor(a)-a.palletH)<0.05,'the height and the drawing now agree: 4 layers in both');
  const cbm=(a.palletD*a.palletW*a.palletH)/1e6;ok(Math.abs(cbm-1.8755)<0.001,'pallet CBM 110 x 110 x 155 = 1.876 m³ (was 2.499)');

  // ---------- 3. other quantities of the same Model
  w.editAlloc(i,'qtyPallet','24');a=w.allocations[i];
  ok(Math.abs(a.palletH-48.5)<0.05&&lines(a)[0].join('|')==='Layer 1 6','6 cartons = 1 layer: 13 + 35.5 = 48.5 cm ('+a.palletH+')');
  w.editAlloc(i,'qtyPallet','28');a=w.allocations[i];
  ok(Math.abs(a.palletH-84)<0.05&&lines(a)[0].join('|')==='Layer 1 6|Layer 2 1 (17%)','7 cartons = 6 + 1: 2 layers, 84 cm ('+a.palletH+')');
  w.editAlloc(i,'qtyPallet','72');a=w.allocations[i];
  ok(Math.abs(a.palletH-142)<0.05,'a full standard pallet (72 pcs) keeps the Part Master height 142 cm (the record is not changed) -> '+a.palletH);

  // ---------- 4. a record that hangs together does not change at all
  setup([['DEH-S4250BT/XNGS',192]]);
  const j=w.allocations.findIndex(a=>a.shipmentModel==='DEH-S4250BT/XNGS');
  ok(j>=0&&Number(w.allocations[j].qtyPallet)===192&&Math.abs(w.allocations[j].palletH-142.9)<0.05,'DEH-S4250BT generated as one full pallet: 192 pcs, 142.9 cm -> '+(j>=0&&w.allocations[j].palletH));
  w.editAlloc(j,'qtyPallet','192');ok(Math.abs(w.allocations[j].palletH-142.9)<0.05,'DEH-S4250BT 192 pcs: 142.9 cm as before -> '+w.allocations[j].palletH);
  w.editAlloc(j,'qtyPallet','8');ok(Math.abs(w.allocations[j].palletH-56.3)<0.05,'DEH-S4250BT 8 pcs: 56.3 cm as before -> '+w.allocations[j].palletH);
  w.editAlloc(j,'qtyPallet','80');ok(Math.abs(w.allocations[j].palletH-99.6)<0.05&&lines(w.allocations[j])[0].join('|')==='Layer 1 8|Layer 2 2 (25%)','DEH-S4250BT 80 pcs = 10 cartons: 2 layers, 99.6 cm -> '+w.allocations[j].palletH);

  ok(errs.length===0,'no script errors ('+errs.join(' | ')+')');
  console.log(fail?fail+' FAILED':'ALL PASSED');process.exit(fail?1:0);
},300);
