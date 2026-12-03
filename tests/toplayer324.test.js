// v3.24 · Mix Pallet: the incomplete layers on TOP of the pallet are merged into ONE layer even when their carton heights differ by more than 8 cm (nothing stands on the top layer)
// The real case (PTM-261203-S-005): 4 Models, 24 cartons: X7850 8 + FH 10 (34.3 cm) + S5250 5 + S4250 1 (43.3 cm) used to be 4 layers = 168.2 cm
// (L3 = 6 cartons of 43.3 cm, L4 = 2 cartons of 34.3 cm: 9 cm apart, so the 8 cm rule kept them apart although all 8 fit on one layer).
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};w.toast=()=>{};
const $=id=>d.getElementById(id);
const tick=(ms=80)=>new Promise(r=>setTimeout(r,ms));
const TH=/[฀-๿]/;
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:46.4,cartonW:28.2,cartonH:43.3,qtyPallet:192,palletD:110,palletW:110,palletH:129,netPC:1.25,grossCarton:11,grossPallet:235,palletStack:'N'},o||{});
const PARTS=()=>[part('S4250'),part('S5250',{qtyPallet:200}),part('X7850',{qtyPallet:200}),part('FH',{qtyCarton:4,cartonD:50.8,cartonW:29,cartonH:34.3,qtyPallet:200})];
function setup(list,parts){
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=parts||PARTS();
  w.models=list.map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();w.renderCalc();
}
function addManual(items,mode){w.addManualAllocation();items.forEach(([i,q])=>w.manSet(i,q));if(mode)w.manMode(mode);w.manualConfirm()}
const T=(model,D,W,H,count)=>({key:model+'|'+D+'|'+W+'|'+H,model,packingModel:model,w:W,d:D,h:H,count});   // same shape as calculateMixPalletLayouts builds (d = cartonD, w = cartonW)
const FOUR=[['S4250',200],['S5250',40],['X7850',64],['FH',40]];
const heights=pk=>pk.stack.map(x=>x.h);

setTimeout(async()=>{
  // ---------- 1. the packer on the real cartons
  const deh=(k,n)=>T(k,28.2,46.4,43.3,n),fh=n=>T('FH',29,50.8,34.3,n);
  let pk=w.mixPackGroup([deh('S4250',1),deh('S5250',5),deh('X7850',8),fh(10)]);
  const H=13+pk.stack.reduce((t,x)=>t+x.h,0);
  ok(pk.stack.length===3&&Math.abs(H-133.9)<0.05,'S-005 cartons: 3 layers, 133.9 cm (was 4 layers, 168.2 cm) — got '+pk.stack.length+' layers '+H.toFixed(1)+' cm ('+heights(pk)+')');
  const top=pk.stack[pk.stack.length-1];
  ok(top.partial&&top.topMerge&&top.layer.cartons===8&&Math.abs(top.layer.hGap-9)<0.05,'the 2 FH cartons (34.3) joined the 6 S5250/S4250 cartons (43.3) in ONE top layer of 8 (height gap '+top.layer.hGap.toFixed(1)+' cm)');
  ok(top.layer.byModel.length===3&&top.layer.byModel.some(b=>b.model==='FH'&&b.count===2)&&top.layer.byModel.some(b=>b.model==='S5250'&&b.count===5),'the top layer holds S5250 × 5 + S4250 × 1 + FH × 2 ('+top.layer.byModel.map(b=>b.model+'×'+b.count)+')');
  ok(pk.stack.slice(0,2).every(x=>!x.partial&&x.layer.cartons===8),'the two layers below stay FULL (X7850 × 8 and FH × 8)');
  const need={};pk.stack.forEach(x=>x.layer.byModel.forEach(b=>{need[b.model]=(need[b.model]||0)+b.count}));
  ok(need.S4250===1&&need.S5250===5&&need.X7850===8&&need.FH===10&&!pk.unplaced.length,'every carton is placed exactly once (S4250 1, S5250 5, X7850 8, FH 10)');

  // ---------- 2. the 8 cm rule still holds where the incomplete layers do NOT fit into ONE layer
  pk=w.mixPackGroup([deh('S5250',6),deh('X7850',8),fh(14)]);   // 6 x 43.3 + 6 x 34.3 left over = 12 cartons: needs 2 layers, so no top merge
  ok(pk.stack.length===4&&pk.stack.filter(x=>x.partial).length===2&&!pk.stack.some(x=>x.topMerge),'12 leftover cartons do not fit in one layer: the two incomplete layers stay separate ('+pk.stack.map(x=>x.h+'×'+x.layer.cartons)+')');
  pk=w.mixPackGroup([deh('S5250',6),deh('X7850',8)]);
  ok(pk.stack.length===2&&pk.stack[1].layer.cartons===6&&!pk.stack.some(x=>x.topMerge),'one incomplete layer only: nothing to merge, unchanged');
  pk=w.mixPackGroup([deh('X7850',16)]);
  ok(pk.stack.length===2&&pk.stack.every(x=>!x.partial&&x.layer.cartons===8),'all layers full: unchanged (flat top)');
  // heights within 8 cm were merged by the old rule already: still ONE layer, still not flagged as uneven
  pk=w.mixPackGroup([deh('S5250',6),T('FH',29,50.8,40,2)]);
  ok(pk.stack.length===1&&pk.stack[0].layer.cartons===8&&pk.stack[0].layer.hGap<=8+1e-7,'heights 43.3 / 40 (3.3 cm apart): one layer as before ('+pk.stack.map(x=>x.h+'×'+x.layer.cartons)+')');

  // ---------- 3. through the app: Manual Mix of the 4 Models = ONE pallet (the reported plan)
  setup(FOUR);
  const i0=w.allocations.findIndex(a=>a.shipmentModel==='S4250');w.editAlloc(i0,'qtyPallet','192');
  w.allocations=w.allocations.filter(a=>w.isManualRow(a)&&a.shipmentModel==='S4250');
  w.recalcDerived();w.renderCalc();
  addManual([[0,8],[1,40],[2,64],[3,40]],'mix');
  const lay=w.calculateMixPalletLayouts();
  const g=lay[0];
  ok(lay.length===1&&g.cartons===24&&g.layers===3&&Math.abs(g.totalHeight-133.9)<0.05,'the Manual Mix Pallet: 24 cartons, 3 layers, '+(g&&g.totalHeight.toFixed(1))+' cm (was 168.2 cm)');
  ok(g.valid&&g.locked&&!g.flatOk&&/ชั้นบนสุดสูงไม่เท่ากัน/.test(g.flat),'it is marked as top-only with uneven top heights ('+g.flat+')');
  ok(new Set(w.allocations.filter(a=>w.isMixAllocation(a)).map(a=>a.mixGroup)).size===1,'the rows still belong to ONE Mix group');
  w.applyMixPalletDimensions();
  ok(w.allocations.filter(a=>w.isMixAllocation(a)).every(a=>Math.abs(a.palletH-133.9)<0.05),'Pallet H written to the rows = 133.9 cm');
  w.renderCalc();await tick();
  const panel=$('mixCalcPanel');
  ok(/สูงต่าง 9/.test(panel.textContent)&&/ชั้นบนสุดสูงไม่เท่ากัน/.test(panel.textContent),'the Mix card shows the "สูงต่าง 9 cm" chip and the uneven-top status');
  ok(/เกิน 8 cm ได้ เพราะไม่มีชั้นอื่นวางทับ/.test(panel.innerHTML),'the chip explains why 9 cm is allowed on the top layer');

  // ---------- 4. language: the new texts are translated
  const clean=h=>h.replace(/<style[\s\S]*?<\/style>/g,'').replace(/<script[\s\S]*?<\/script>/g,'');
  for(const [L,pat] of [['en',/Top layer has uneven heights/],['ja',/最上層の高さが不揃い/]]){
    w.clcSetLang(L);await tick();
    const t=clean(w.clcTrHtml(panel.innerHTML));
    ok(!TH.test(t),L+': the Mix card has no Thai left'+(TH.test(t)?' — '+(t.match(/[฀-๿][^<]{0,50}/)||[''])[0]:''));
    ok(pat.test(t),L+': the uneven-top status is translated');
  }
  w.clcSetLang('th');await tick();

  ok(errs.length===0,'no script errors'+(errs.length?' — '+errs.join(' | '):''));
  console.log(fail?'\n'+fail+' FAILED':'\nALL PASSED');process.exit(fail?1:0);
},400);
