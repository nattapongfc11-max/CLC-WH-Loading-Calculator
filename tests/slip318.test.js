// v3.18 · Shipment Detail Slip (Remark for Pallet เศษ / Mix Pallet, big Pallet Allocation table, compact Shipment Information, no Stack Pallet section)
//        + delivery date = ETD PTM from Logistics (Firm) only - never the Log Request Container Date; no ETD PTM -> "Wait Log Confirm Schedule"
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};
const $=id=>d.getElementById(id);const TH=/[\u0E00-\u0E7F]/;
const part=(model,o)=>Object.assign({model,description:model,qtyCarton:10,cartonD:40,cartonW:30,cartonH:25,qtyPallet:200,palletD:110,palletW:110,palletH:60,netPC:1.2,grossCarton:13,grossPallet:200},o||{});
const cells=(sl,label)=>{const m=new RegExp('<div class="c([^"]*)"><span>'+label.replace(/[()+]/g,'\\$&')+'</span><b>([^<]*)</b>').exec(sl);return m?{cls:m[1],v:m[2]}:null};
const tick=(ms=30)=>new Promise(r=>setTimeout(r,ms));

setTimeout(async()=>{
  w.fillSelect('shipType',['20FT','40HC','Air','LCL']);
  w.parts=[part('A'),part('B'),part('C'),part('D')];
  w.models=[['A',450],['B',120],['C',90],['D',200]].map(([m,q])=>({model:m,planQty:q,actualQty:null,packingModel:m}));
  $('shipType').value='40HC';w.syncContFromShipType();w.generateAllocations();
  // rows: A full, A full, D full, A 50 + B 120 + C 90 on "Mix Pallet 1" -> take A's 50 off the Mix Pallet: it becomes a Pallet เศษ of ONE Model
  const ia=w.allocations.findIndex(a=>a.shipmentModel==='A'&&Number(a.qtyPallet)===50);w.allocations[ia].mixGroup='';w.allocations[ia].skidNo='';
  w.allocations[ia].remark='';const full=w.allocations.findIndex(a=>a.shipmentModel==='D');w.allocations[full].remark='Fragile';
  w.renderCalc();$('planId').value='PTM-261201-S-901';
  const p=w.makePlan();p.planId='PTM-261201-S-901';p.destination='PEC';p.port='KOSAI';p.shipBy='Sea';p.shipmentType='40HC';p.orderType='OEM';p.requestDate='2026-11-27';
  const sl=w.slipHtml(p);
  const doc=new w.DOMParser().parseFromString(sl,'text/html');
  const rows=[...doc.querySelectorAll('table.big tbody tr')];
  const rem=r=>(r.querySelector('td.rkc')||{}).innerHTML||'';
  const byModel=(m,q)=>rows.find(r=>r.children[1].textContent.trim()===m&&Number(r.children[3].textContent.replace(/,/g,''))===q);

  // ---------- 1. Remark
  ok(rows.length===w.allocations.length,'the Pallet Allocation table has one row per allocation ('+rows.length+')');
  ok(/rk rm">Pallet เศษ</.test(rem(byModel('A',50))),'Remark: a partial pallet of ONE Model (A 50 pcs) says "Pallet เศษ"');
  ok(/rk mx">Mix Pallet 1</.test(rem(byModel('B',120)))&&/rk mx">Mix Pallet 1</.test(rem(byModel('C',90))),'Remark: every Model on the Mix Pallet says "Mix Pallet 1" (B and C)');
  ok(rem(rows[0])===''&&rem(byModel('D',200))==='Fragile','Remark: a full pallet gets no tag - only the remark typed on the row (D: "Fragile")');
  w.allocations[ia].remark='Ship first';w.renderCalc();const sl2=w.slipHtml(Object.assign({},p,{allocations:JSON.parse(JSON.stringify(w.allocations))}));
  ok(/rk rm">Pallet เศษ<\/span> Ship first/.test(sl2),'Remark: the tag and the typed remark are printed together ("Pallet เศษ Ship first")');
  w.allocations[ia].remark='';

  // ---------- 2. big table, compact Shipment Information, no Stack Pallet
  ok(/<table class="t big">/.test(sl)&&/<div class="sec big">Pallet Allocation Detail/.test(sl),'Pallet Allocation Detail: big table + big section title');
  const css=sl.match(/<style>([\s\S]*?)<\/style>/)[1];
  const fs_=(sel)=>{const m=new RegExp(sel.replace(/[.]/g,'\\.')+'\\{[^}]*font-size:([\\d.]+)px').exec(css);return m?Number(m[1]):0};
  ok(fs_('table.t.big')>=12&&fs_('table.t')===10&&fs_('.sec.big')>=16&&fs_('.sec')<=13,'font sizes: Pallet Allocation rows '+fs_('table.t.big')+' px (was 10), title '+fs_('.sec.big')+' px (was 12.5)');
  {const big=[];for(let i=0;i<40;i++)big.push(Object.assign({},w.allocations[0],{shipmentModel:'A'}));
   const slBig=w.slipHtml(Object.assign({},p,{allocations:big,summary:Object.assign({},p.summary,{pallets:40})}));
   ok(/<table class="t big">/.test(slBig)&&!/<table class="t big sm/.test(slBig),'40 pallets: the Pallet Allocation table keeps its size (it flows to the next page, it is not shrunk)');}
  ok(/<div class="grid g4 cmp">/.test(sl)&&/<div class="kp cmp">/.test(sl)&&/\.grid\.cmp \.c\{padding:2px 7px/.test(css)&&/\.grid\.cmp \.c b\{font-size:11px/.test(css),'Shipment Information + KPI strip use the compact style (cells 11 px / 7.5 px labels, was 12.5 / 8.5)');
  ok(!/Stack Pallet/.test(sl)&&!/Layer 1 · Bottom/.test(sl)&&!/Layer 2 · Top/.test(sl),'the "Stack Pallet" section is not on the Slip');
  ok(/Shipment Remark/.test(sl)&&/Prepared by/.test(sl)&&/Shipment Model Detail/.test(sl),'the rest of the Slip is unchanged (Shipment Model Detail, Remark, signatures)');

  // ---------- 3. ETD PTM on the Slip
  ok(cells(sl,'Request Date')&&cells(sl,'Request Date').v==='27/11/2026','Slip: "Request Date" still shows the Log Request Container Date, labelled as the request date');
  {const e=cells(sl,'ETD PTM'),t=cells(sl,'Delivery Time (TH, UTC+7)');
   ok(e&&e.v==='Wait Log Confirm Schedule'&&/ wait/.test(e.cls)&&t&&t.v==='-','Slip of a plan Logistics has not confirmed: ETD PTM = "Wait Log Confirm Schedule" (not 27/11/2026), Delivery Time "-"');}
  const firm=Object.assign({},p,{fwd:[{confDate:'2026-12-09',confTime:'14:00',at:'2026-11-28T03:00:00Z'}]});
  {const s=w.slipHtml(firm),e=cells(s,'ETD PTM'),t=cells(s,'Delivery Time (TH, UTC+7)');
   ok(e&&e.v==='09/12/2026'&&!/wait/.test(e.cls)&&t&&t.v==='14:00','Slip of a plan Logistics confirmed (Firm): ETD PTM 09/12/2026 and the confirmed time 14:00');}
  {const s=w.slipHtml(Object.assign({},p,{etd:'2026-12-04',deliveryTime:'15:00'})),e=cells(s,'ETD PTM');
   ok(e&&e.v==='04/12/2026','a plan saved before v3.10 keeps the ETD PTM it was saved with (04/12/2026)');}
  {const sk=w.sketchHtml(p),sk2=w.sketchHtml(firm);
   ok(/<span>ETD PTM<\/span><b>Wait Log Confirm Schedule<\/b>/.test(sk)&&/<span>Delivery<\/span><b>-<\/b>/.test(sk)&&/<span>ETD PTM<\/span><b>09\/12\/2026<\/b>/.test(sk2)&&/<span>Delivery<\/span><b>14:00 น\.<\/b>/.test(sk2),'Print Sketch: same rule (Wait Log Confirm Schedule / confirmed ETD PTM 09/12/2026 14:00)');}

  // ---------- 4. functions
  ok(w.planDay(p)===''&&w.planDay(firm)==='2026-12-09'&&w.planDay({etd:'2026-12-04',requestDate:'2026-11-27'})==='2026-12-04','planDay: Firm ETD PTM, else the plan\'s own etd, never the request date');
  ok(w.etdText(p)==='Wait Log Confirm Schedule'&&w.etdText(firm)==='09/12/2026 14:00','etdText: status text or "dd/mm/yyyy hh:mm"');
  ok(w.delivInfo(p,new Date('2026-12-01T10:00:00+07:00')).key==='waitconf'&&w.delivInfo(p).label==='Wait Log Confirm Schedule','delivInfo: key waitconf, label Wait Log Confirm Schedule (no "Firm · รอส่ง", no Delay)');
  ok(w.delivInfo(Object.assign({},p,{booking:{containerNo:'X1',sealNo:'S',loadingBy:'A',loadDate:'2026-12-02',loadTime:'09:00',invoiceNo:'I',driver:'D',subTruck:'T'}})).key==='delivered','a plan that is already delivered is Delivered Complete whatever its schedule');
  ok(w.planIdBase(p)==='PTM-261127-','Plan ID date code is not affected (request date when there is no ETD PTM)');

  // ---------- 5. Delivery Board
  const day=w.localDay(),mkp=(id,ex)=>Object.assign({planId:id,requestDate:day,destination:'DEST-'+id,port:'PORT',shipBy:'Sea',orderType:'OEM',summary:{pallets:3,gross:900,cbm:5,containerType:'40HC'},slides:[]},ex||{});
  const waiting=mkp('W-1'),confirmed=mkp('C-1',{fwd:[{confDate:day,confTime:'13:30',at:new Date().toISOString()}],deliveryTime:'13:30'}),legacy=mkp('L-1',{etd:day,deliveryTime:'09:00'});
  w.plans=[waiting,confirmed,legacy];w.BOARD&&0;w.setBoardDay(day);w.renderDeliveryBoard();
  const board=$('deliveryBoard'),grp=board.querySelector('#waitConfGroup');
  const rowsOf=id=>[...board.querySelectorAll('tr.brow')].filter(r=>r.textContent.includes(id));
  ok(!!grp&&/Wait Log Confirm Schedule · 1 เที่ยว/.test(grp.textContent)&&/ไม่ใช้ Log Request Container Date/.test(grp.textContent),'Delivery Board: a group "Wait Log Confirm Schedule" lists the plans without an ETD PTM from Logistics (1)');
  {const r=rowsOf('W-1')[0],tds=r&&[...r.children].map(x=>x.textContent);
   ok(r&&tds[0]==='-'&&tds[1]==='-'&&/Wait Log Confirm Schedule/.test(tds[7])&&tds[2].includes('-')&&!tds[0].includes(w.dmy(day)),'the waiting plan has NO วันที่ส่ง / เวลา (the Log Request Container Date is not shown) and its status is Wait Log Confirm Schedule');}
  ok(rowsOf('C-1').length===1&&rowsOf('C-1')[0].children[0].textContent.includes(w.dmy(day))&&rowsOf('C-1')[0].children[1].textContent.includes('13:30'),'a plan Logistics confirmed (Firm) shows its ETD PTM date and time as วันที่ส่ง / เวลา');
  ok(rowsOf('L-1').length===1&&rowsOf('L-1')[0].children[0].textContent.includes(w.dmy(day)),'a plan with its own etd (saved before v3.10) is placed on that day');
  ok(w.boardRows(day,new Date()).map(r=>r.p.planId).sort().join()==='C-1,L-1','the day list and the day counters hold only plans that have an ETD PTM (2) - the waiting plan is in no day');
  ok([...$('statusLegend').querySelectorAll('.sdot')].length===8&&/Wait Log Confirm Schedule\s*1(?!\d)/.test($('statusLegend').textContent),'Status Symbol legend: Wait Log Confirm Schedule has its own circle and count (1)');
  ok(/Wait Log Confirm Schedule · 1 trip/.test($('upcomingPlans').textContent),'the upcoming-plans strip shows a Wait Log Confirm Schedule chip (1 trip)');
  ok(w.waitRows(new Date()).map(r=>r.p.planId).join()==='W-1','waitRows(): only active plans without ETD PTM (not cancelled, not delivered)');
  w.plans=[Object.assign({},waiting,{cancel:{reason:'x',at:new Date().toISOString()}}),Object.assign({},waiting,{planId:'W-2',booking:{containerNo:'X1',sealNo:'S',loadingBy:'A',loadDate:day,loadTime:'09:00',invoiceNo:'I',driver:'D',subTruck:'T'}})];
  ok(w.waitRows(new Date()).length===0,'a cancelled or delivered plan is not "waiting for Log Confirm Schedule"');
  w.plans=[waiting,confirmed];
  // Booking list + Plan Detail + History
  w.renderBooking();ok(/Wait Log Confirm Schedule/.test($('bookTable').textContent)&&/13:30/.test($('bookTable').textContent),'Delivery Booking list: the waiting plan shows Wait Log Confirm Schedule, the confirmed one its date and time');
  $('bkStatus').value='waiting';w.renderBooking();ok(/W-1/.test($('bookTable').textContent)&&/C-1/.test($('bookTable').textContent),'filter "waiting to ship" still lists the waiting plan');$('bkStatus').value='';
  w.planDetailOpen('W-1');ok(/Wait Log Confirm Schedule/.test($('pdHead').textContent)&&!new RegExp(w.dmy(day)).test(($('pdHead').textContent.match(/ETD PTM[^]*?Last updated/)||[''])[0]),'Plan Detail: ETD PTM = Wait Log Confirm Schedule');w.planDetailClose();
  w.openBooking('W-1');ok(/Wait Log Confirm Schedule/.test($('bkPlanInfo').textContent)&&/Wait Log Confirm Schedule/.test($('bkState').textContent),'Booking dialog of a waiting plan: status Wait Log Confirm Schedule');w.closeModal('bookModal');

  // ---------- 6. languages: the new texts and the print documents have no Thai left
  w.plans=[waiting,confirmed];w.renderDeliveryBoard();
  for(const L of ['en','ja']){
    w.clcSetLang(L);await tick();
    const txt=h=>w.clcTrHtml(h).replace(/<style[\s\S]*?<\/style>/g,'').replace(/<script[\s\S]*?<\/script>/g,'');
    ok(!TH.test(txt(sl)),L+': the Slip (with Pallet เศษ / Mix Pallet remarks) has no Thai left'+(TH.test(txt(sl))?' — '+txt(sl).match(/[^<>]*[\u0E00-\u0E7F][^<>]*/)[0]:''));
    const g=$('waitConfGroup');ok(g&&!TH.test(g.textContent),L+': the Wait Log Confirm Schedule group is translated ('+(g?g.textContent.slice(0,90):'-')+')');
  }
  w.clcSetLang('th');
  ok(errs.length===0,'no script errors '+errs.join('|'));
  console.log(fail?fail+' FAILED':'ALL PASSED');process.exit(fail?1:0);
},300);
