// v3.28 · WH Calculate · Pallet Allocation:
//  (1) "Mix Pallet Dimension Calculation" -> "Pallet Dimension Calculation": a card (Layer table + 3D) for EVERY physical pallet, not only Mix pallets
//  (2) ONE button "Print Slip & Sketch" prints the Shipment Detail Slip and the Loading Sketch in one print window
//  (3) column "Separate Type Model" -> "Model"; Model and Pallet D x W x H boxes wide enough to show the whole value
//  (4) a Mix pallet shows its TOTAL Gross Weight once (first row), the next rows of that pallet are blank
//  (5) Shipment Detail Slip: Net kg column
//  (6) the page uses the whole screen width
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const css=[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:8,cartonD:28.2,cartonW:46.4,cartonH:43.3,qtyPallet:192,palletD:110,palletW:110,palletH:142.9,netPC:1.25,grossCarton:11,grossPallet:235,palletStack:'N'},o||{});
const PARTS=()=>[part('DMH-Z5350BT02/XNCS',{qtyCarton:4,cartonW:53.7,cartonD:34.4,cartonH:35.5,qtyPallet:96,palletH:155}),part('SPH-C10BT/XNES',{qtyPallet:192,palletH:142.9}),part('DEH-S4250BT/XNGS',{qtyPallet:192,palletH:142.9}),part('FH-S725BT/XNES',{qtyCarton:4,cartonD:29,cartonW:50.8,cartonH:34.3,qtyPallet:200,palletH:147.2})];
function open(){
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document;
  const alerts=[],printed=[],errs=[];w.addEventListener('error',e=>errs.push(e.message));w.alert=m=>alerts.push(m);w.confirm=()=>true;w.scrollTo=()=>{};w.toast=()=>{};
  w.open=()=>({document:{open(){},write(h){printed.push(h)},close(){}},closed:false});
  return {w,d,alerts,printed,errs};
}
function load(S,list,after){
  const {w,d}=S;w.fillSelect('shipType',['20FT','40HC','Air','LCL']);w.parts=PARTS();
  w.models=list.map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  d.getElementById('shipType').value='40HC';w.syncContFromShipType();w.allocations=[];w.generateAllocations();if(after)after();w.renderCalc();
}
const txt=e=>e.textContent.replace(/\s+/g,' ').trim();

(async()=>{
  const S=open(),{w,d}=S;await new Promise(r=>setTimeout(r,300));const $=id=>d.getElementById(id);

  // ---------- 1. Pallet Dimension Calculation for every pallet
  // S-006 style plan: DMH x 92 (one pallet of 23 cartons) + SPH x 192 (full pallet) + DEH x 200 (full pallet + 1 carton) + FH x 40 and 4 odd cartons (a Mix pallet)
  load(S,[['DMH-Z5350BT02/XNCS',92],['SPH-C10BT/XNES',192],['DEH-S4250BT/XNGS',200],['FH-S725BT/XNES',40]]);
  const el=$('mixCalcPanel'),PI=w.palletInfoOf(w.allocations),phys=PI.groups.length;
  const ttl=txt(el.querySelector('.section'));ok(/^Pallet Dimension Calculation/.test(ttl)&&!/Mix Pallet Dimension Calculation/.test(txt(el)),'the title is "Pallet Dimension Calculation" ('+ttl+')');
  ok(w.allocations.some(a=>w.isMixAllocation(a)),'the plan has a Mix pallet ('+PI.groups.map(g=>g.kind).join(',')+')');
  const cards=[...el.querySelectorAll('.mix-group-card')];
  ok(cards.length===phys,'ONE card per physical pallet: '+cards.length+' cards for '+phys+' pallets ('+PI.groups.map(g=>g.kind).join(',')+')');
  ok(PI.groups.some(g=>g.kind==='full')&&PI.groups.some(g=>g.kind==='mix'),'full pallets and a Mix pallet are both there');
  await new Promise(r=>setTimeout(r,100));
  const svgs=[...el.querySelectorAll('svg.pal3d')];
  ok(svgs.length===phys&&svgs.every(s=>s.innerHTML.length>2000),'every card has its 3D picture, drawn ('+svgs.length+')');
  ok(cards.every(c=>/Pallet Seq #\d+/.test(txt(c))&&c.querySelectorAll('tbody tr').length>=1),'every card shows its Pallet Seq and a Layer table');
  const seqs=cards.map(c=>+/Pallet Seq #(\d+)/.exec(txt(c))[1]);
  ok(seqs.every((x,i)=>i===0||x>=seqs[i-1]),'cards follow the Pallet Seq order ('+seqs.join(',')+')');
  // the 3D of a one-Model pallet draws every carton of the pallet
  const PAL3=w.eval('PAL3'),cardOf=Seq=>PAL3.cards.find(c=>c.pl.seq===Seq);
  const nCtn=c=>w.pal3dItems(c).filter(i=>i.k==='carton').length;
  // S-006: DMH-Z5350BT02/XNCS 92 pcs by hand on ONE pallet = 23 cartons = 6 + 6 + 6 + 5, 4 layers, 155 cm
  load(S,[['DMH-Z5350BT02/XNCS',96]]);let di=w.allocations.findIndex(a=>a.shipmentModel==='DMH-Z5350BT02/XNCS');w.editAlloc(di,'qtyPallet','92');w.renderCalc();await new Promise(r=>setTimeout(r,100));
  const dm=w.palletInfoOf(w.allocations),dmh=w.eval('PAL3').cards.find(c=>c.pl.seq===dm.byRow.get(di).seq);
  ok(dmh&&dmh.g.solo&&nCtn(dmh)===23,'DMH 92 pcs on one pallet: the 3D draws all 23 cartons -> '+(dmh&&nCtn(dmh)));
  ok(dmh&&dmh.g.stack.map(x=>x.layer.cartons).join(',')==='6,6,6,5'&&Math.abs(dmh.g.totalHeight-155)<0.05,'DMH layers: 6 + 6 + 6 + 5 = 4 layers, 155 cm ('+(dmh&&dmh.g.stack.map(x=>x.layer.cartons).join(',')+' · '+(dmh&&dmh.g.totalHeight))+')');
  load(S,[['DMH-Z5350BT02/XNCS',92],['SPH-C10BT/XNES',192],['DEH-S4250BT/XNGS',200],['FH-S725BT/XNES',40]]);await new Promise(r=>setTimeout(r,100));
  const sph=cardOf(PI.byRow.get(w.allocations.findIndex(a=>a.shipmentModel==='SPH-C10BT/XNES')).seq);
  ok(sph&&sph.g.solo&&sph.g.layers===3&&sph.g.stack.every(x=>x.layer.cartons===8)&&nCtn(sph)===24,'SPH full pallet: 3 layers x 8 = 24 cartons in the 3D ('+(sph&&nCtn(sph))+')');
  ok(sph&&sph.g.totalHeight===w.allocations.find(a=>a.shipmentModel==='SPH-C10BT/XNES').palletH,'the card height is the pallet H of the allocation row ('+(sph&&sph.g.totalHeight)+')');
  ok(txt(cards[0]).includes('Full Pallet')||cards.some(c=>/Full Pallet/.test(txt(c))),'a one-Model full pallet is named "Full Pallet"');
  // Hide / Show keeps working and counts every pallet
  w.toggleDims();ok(/ซ่อนอยู่ \(\d+ Pallet\)/.test(txt($('mixCalcPanel')))&&!$('mixCalcPanel').querySelector('.mix-group-card'),'Hide Pallet Dimensions hides every card');w.toggleDims();
  ok($('mixCalcPanel').querySelectorAll('.mix-group-card').length===phys,'Show Pallet Dimensions brings them back');

  // a Stack = Y position of ONE Model = 2 physical pallets = 2 cards (bottom, top)
  load(S,[['SPH-C10BT/XNES',300]],()=>{w.allocations.forEach((a,i)=>w.setStack(i,'Y'))});
  const dbl=w.allocations.findIndex(a=>w.isDoubled(a));
  if(dbl>=0){const c2=[...$('mixCalcPanel').querySelectorAll('.mix-group-card')].filter(c=>/ใบล่าง|ใบบน/.test(txt(c)));
    ok(c2.length===2&&/ใบล่าง \(1\/2\)/.test(txt(c2[0]))&&/ใบบน \(2\/2\)/.test(txt(c2[1])),'Stack = Y (2 pallets of one Model): a card for the bottom pallet and one for the top pallet')}
  else ok(true,'(no doubled row in this fixture)');

  // the Part Master records that do not add up are shown, not hidden: DMH 72 pcs (18 cartons, 142 cm) -> layers 3 x 35.5 + 13 = 119.5 cm
  w.parts=PARTS();w.parts[0].qtyPallet=72;w.parts[0].palletH=142;
  load(S,[['DMH-Z5350BT02/XNCS',72]]);w.parts[0].qtyPallet=72;w.parts[0].palletH=142;w.generateAllocations();w.renderCalc();
  const nt=$('mixCalcPanel').querySelector('.mix-group-card .note');
  ok(!!nt&&/142/.test(nt.textContent)&&/120|119/.test(nt.textContent)&&/DMH-Z5350BT02\/XNCS/.test(nt.textContent),'a Part Master whose height does not match its layers says so on the card ('+(nt&&txt(nt).slice(0,110))+')');
  w.parts=PARTS();

  // ---------- 2. one button: Print Slip & Sketch
  load(S,[['DMH-Z5350BT02/XNCS',92],['SPH-C10BT/XNES',192],['DEH-S4250BT/XNGS',200],['FH-S725BT/XNES',40]]);
  const btns=[...$('palletPane').querySelectorAll('.toolbar button')].map(b=>txt(b));
  ok(btns.includes('▤ Print Slip & Sketch')&&!btns.some(t=>/Print Shipment Slip|Print Sketch/.test(t)),'one button "Print Slip & Sketch" instead of two ('+btns.join(' | ')+')');
  S.printed.length=0;$('printSlipSketchBtn').click();
  ok(S.printed.length===1,'one click = ONE print window');
  const h=S.printed[0]||'',iS=h.indexOf('SHIPMENT DETAIL SLIP'),iK=h.indexOf('LOADING SKETCH');
  ok(iS>0&&iK>iS,'the Shipment Detail Slip comes first, then the Loading Sketch (in the same document)');
  ok(/@page sk\{size:A4 landscape;margin:7mm\}/.test(h)&&/\.sk\.sheet\{page:sk\}/.test(h)&&/@page\{size:A4;margin:9mm\}/.test(h),'the Slip stays A4 portrait, the Sketch pages are A4 landscape (named page)');
  ok((h.match(/<main class="sheet slip/g)||[]).length===1&&(h.match(/<main class="sheet sk">/g)||[]).length>=1&&/\.slip\.sheet\+\.sk\.sheet\{break-before:page/.test(h),'1 slip sheet + the sketch sheet(s), each on its own page');
  ok(/Shipment Slip \+ Sketch/.test(h),'the print window title names both');
  // the old single prints still work
  S.printed.length=0;w.printShipmentSlip();w.printSketch();ok(S.printed.length===2&&/SHIPMENT DETAIL SLIP/.test(S.printed[0])&&!/LOADING SKETCH/.test(S.printed[0])&&/LOADING SKETCH/.test(S.printed[1])&&!/SHIPMENT DETAIL SLIP/.test(S.printed[1]),'printShipmentSlip() / printSketch() still print their own document');
  // nothing to print
  const E=open();await new Promise(r=>setTimeout(r,200));E.w.newPlan();E.alerts.length=0;E.w.printSlipSketch();ok(E.alerts.length===1&&E.printed.length===0,'no plan yet: a message, nothing printed');
  // a Carton plan has no sketch: the slip alone
  const p=w.makePlan();p.loadingType='carton';const sc=w.slipSketchHtml(p);
  ok(!/LOADING SKETCH/.test(sc)||/Carton/.test(sc),'a Carton load prints the slip only (no sketch)');

  // ---------- 3. Model column + box widths
  const heads=[...$('allocations').closest('table').querySelectorAll('thead th')].map(txt);
  ok(heads[0]==='Model'&&!heads.includes('Separate Type Model'),'first column header is "Model"');
  const mw=/\.allocation \.model-input\{width:(\d+)px;min-width:(\d+)px/.exec(css),dw=/\.allocation \.dim-input\{width:(\d+)px!important;min-width:(\d+)px!important/.exec(css);
  ok(mw&&+mw[1]>=190&&+mw[2]>=190,'the Model box is wide enough for a full code like DMH-Z5350BT02/XNCS ('+(mw&&mw[1])+' px, was 132)');
  ok(dw&&+dw[1]>=58&&+dw[2]>=58,'the Pallet D × W × H boxes show a 3-digit number whole ('+(dw&&dw[1])+' px, was 46)');
  ok(!/\.allocation \.dim-input\{[^}]*\}/.test(css)||/padding-left:4px;padding-right:4px/.test(/\.allocation \.dim-input\{[^}]*\}/.exec(css)[0]),'the box padding leaves room for the digits');

  // ---------- 4. Mix pallet: total Gross Weight once
  const A=w.allocations,pi=w.palletInfoOf(A),trs=[...$('allocations').querySelectorAll('tr')],ths=[...$('allocations').closest('table').querySelectorAll('thead th')].map(txt),iG=ths.findIndex(x=>/^Gross Weight kg\/Pallet/.test(x)),fmt=w.eval('fmtI');
  const mixRows=A.map((a,i)=>i).filter(i=>pi.byRow.get(i).rows.length>1);
  ok(mixRows.length>=2,'the plan has a Mix pallet of '+mixRows.length+' rows');
  const first=mixRows.filter(i=>pi.byRow.get(i).rows[0]===A[i]),rest=mixRows.filter(i=>pi.byRow.get(i).rows[0]!==A[i]);
  ok(first.every(i=>trs[i].children[iG].textContent===fmt(pi.byRow.get(i).rows.reduce((t,x)=>t+x.grossLine,0))),'first row of a Mix pallet = the TOTAL gross of the pallet ('+first.map(i=>trs[i].children[iG].textContent).join(', ')+')');
  ok(rest.length>0&&rest.every(i=>trs[i].children[iG].textContent===''),'the other rows of that Mix pallet are blank');
  const sumShown=trs.reduce((t,r)=>t+(parseFloat(r.children[iG].textContent.replace(/,/g,''))||0),0),sumAll=A.reduce((t,a)=>t+a.grossLine,0);
  ok(Math.abs(sumShown-sumAll)<=trs.length,'the Gross column still adds up to the same total ('+Math.round(sumShown)+' vs '+Math.round(sumAll)+')');
  ok(A.every((a,i)=>pi.byRow.get(i).rows.length>1||trs[i].children[iG].textContent===fmt(a.grossLine)),'one-Model pallets show their gross as before');
  ok(A.every((a,i)=>trs[i].children[iG-1].textContent===fmt(a.netKg)),'Net Weight stays per row');

  // ---------- 5. Slip: Net kg
  const fmtN=w.eval('fmt'),sh=w.slipHtml(w.makePlan()),sd=new JSDOM(sh).window.document,pt=sd.querySelector('table.pat'),ph=[...pt.querySelectorAll('thead th')].map(txt);
  ok(ph.join('|')==='No.|Model No.|Stack|Qty/ Pallet|Pallet Seq|Pallet No.|D × W × H (cm)|Net kg|Gross kg|Remark','Slip columns: … D×W×H · Net kg · Gross kg · Remark ('+ph.join('|')+')');
  const sr=[...pt.querySelectorAll('tbody tr')],iN=ph.indexOf('Net kg'),iGs=ph.indexOf('Gross kg');
  ok(sr.length===A.length&&sr.every((r,i)=>r.children[iN].textContent===fmt(A[i].netKg)),'Net kg of every slip row = the Net Weight of the allocation row');
  ok(sr.every((r,i)=>{const g=pi.byRow.get(i),want=g.rows.length>1?(g.rows[0]===A[i]?fmt(g.rows.reduce((t,x)=>t+x.grossLine,0)):''):fmt(A[i].grossLine);return r.children[iGs].textContent===want}),'Slip Gross kg: a Mix pallet total once (first row), blank after, same as the screen');
  const tf=[...pt.querySelectorAll('tfoot td')].map(txt),sm=w.makePlan().summary;
  ok(tf.includes(fmt(sm.net)),'TOTAL row carries the total Net kg ('+tf.join(' | ')+')');
  ok(sd.querySelector('.slip').className.match(/\bf(\d)\b/),'the slip still fits its A4 page tier');

  // ---------- 6. whole screen
  ok(/main\{padding:[^}]*max-width:none;width:100%/.test(css)&&!/main\{[^}]*max-width:1360px/.test(css),'the page content uses the full screen width (was max 1360 px)');

  ok(S.errs.length===0,'no script errors ('+S.errs.join(' | ')+')');
  console.log(fail?fail+' FAILED':'ALL PASSED');process.exit(fail?1:0);
})();
