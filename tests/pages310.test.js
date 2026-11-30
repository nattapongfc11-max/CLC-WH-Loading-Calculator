// v3.10: Shipment Information without ETD / Delivery Time · page "WH FG · Dimension" · page "Logistics · Schedule" · sortable table headers (default Plan ID high → low).
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),TH=/[฀-๿]/;

(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
  const alerts=[];w.alert=m=>alerts.push(m);w.confirm=()=>true;
  let saved=null,saves=0;w.savePlanRecord=async p=>{saves++;saved=JSON.parse(JSON.stringify(p));return true};
  await sleep(200);
  const $=id=>d.getElementById(id),day=w.localDay(),sh=n=>w.shiftDay(day,n);
  const heads=id=>[...$(id).querySelectorAll('thead th')].map(x=>x.textContent.trim()).filter(Boolean);
  const ids=id=>[...$(id).querySelectorAll('tbody tr')].map(r=>r.querySelector('td b,td').textContent.trim());
  const P=(id,o)=>Object.assign({planId:id,requestDate:day,destination:'JAKARTA',port:'TJP',shipBy:'Sea',shipmentType:'Firm',summary:{models:2,pallets:5,gross:900,cbm:7},models:[{model:'A'}],slides:[],updatedAt:'2026-11-30T17:05:00.000Z'},o||{});
  const fullB=(date,time)=>({containerNo:'ABCD1234567',sealNo:'S1',loadingBy:'A',loadDate:date,loadTime:time,invoiceNo:'I1',driver:'D',subTruck:'T'});

  // ======================================================================================================== 1. Shipment Information
  ok(!$('etd')&&!$('deliveryTime'),'item 1: "FG Ship Container Date (ETD PTM)" and "Delivery Time" are removed from Shipment Information');
  const shipTxt=$('calculate').textContent;
  ok(!/FG Ship Container Date/.test(shipTxt)&&/ยึดตาม Logistics Confirm Schedule/.test($('shipSchedNote').textContent),'a note says the schedule follows the Logistics Confirm Schedule');
  ok(!!$('reqDate')&&!!$('orderType')&&!!$('shipBy')&&!!$('destination')&&!!$('port'),'the other Shipment Information fields are untouched (Log Request Container Date, Order type, Ship by, Destination, Port)');
  // a plan saved by an older version keeps its stored ETD / time / Forwarder rounds / dimension result when it is saved again
  const old=P('PTM-261120-S-001',{etd:'2026-11-25',deliveryTime:'08:30',fwd:[{round:1,forwarder:'OldFwd',confDate:'2026-11-26',at:'2026-11-20T00:00:00.000Z'}],dimApproval:{result:'ok',at:'2026-11-20T00:00:00.000Z'},slides:[],createdBy:'x'});
  w.parts=[{model:'A',description:'A',qtyPallet:100,qtyCarton:10,palletStack:'N',netPC:1,grossCarton:2,cartonL:30,cartonW:30,cartonH:30,palletL:110,palletW:110,palletH:110}];
  w.plans=[old];w.loadPlan('PTM-261120-S-001');const mp=w.makePlan();
  ok(mp.etd==='2026-11-25'&&mp.deliveryTime==='08:30'&&mp.fwd&&mp.fwd[0].forwarder==='OldFwd'&&mp.dimApproval&&mp.dimApproval.result==='ok','re-saving an old plan keeps its stored etd / delivery time / Forwarder rounds / dimension result (nothing is wiped by the removed inputs)');
  w.newPlan();const np=w.makePlan();
  ok(np.etd===''&&np.deliveryTime==='','a new plan stores no ETD / delivery time (the schedule comes from the Logistics Confirm Schedule)');

  // ======================================================================================================== 2. menu + pages exist
  const navs=[...d.querySelectorAll('.navbtn')].map(b=>b.dataset.page+':'+b.textContent.trim());
  ok(navs.some(x=>/^dimension:.*WH FG/.test(x))&&navs.some(x=>/^schedule:.*Logistics/.test(x)),'menu has "WH FG · Dimension" and "Logistics · Schedule"');
  ok(/WH FG · ยืนยัน Dimension \(Simulate Container\)/.test($('dimension').textContent)&&/Logistics · ยืนยัน Schedule Delivery \(Logistics Confirm Schedule\)/.test($('schedule').textContent),'page titles as requested');

  // data: five plans
  const A=P('PTM-261201-S-003',{requestDate:sh(0),summary:{models:3,pallets:12,gross:2000,cbm:20},updatedAt:'2026-11-30T20:30:00.000Z',dimApproval:{result:'ng',at:'2026-11-30T00:00:00.000Z'},prep:'ready'});
  const B=P('PTM-261130-S-010',{requestDate:sh(-1),summary:{models:1,pallets:2,gross:300,cbm:3},updatedAt:'2026-11-29T01:00:00.000Z'});
  const C=P('PTM-261130-A-002',{requestDate:sh(-1),shipBy:'Air',destination:'OSAKA',port:'KIX',dimApproval:{result:'ok',at:'2026-11-30T00:00:00.000Z'},fwd:[{round:1,forwarder:'',carrier:'Carrier Q',bookingNo:'BKQ1',invoiceNo:'INV1',refNo:'R1',reqDate:sh(-1),confDate:sh(3),confTime:'09:00',remark:'',at:'2026-11-30T00:00:00.000Z'}]});
  const D=P('PTM-261125-S-001',{booking:fullB(sh(-2),'10:00'),requestDate:sh(-6)});
  const E=P('PTM-261126-S-004',{cancel:{reason:'x',at:'2026-11-27T00:00:00.000Z'},requestDate:sh(-5)});
  w.plans=[B,D,A,E,C];w.renderAll();

  // ======================================================================================================== 3. WH FG · Dimension
  w.showPage('dimension');await sleep(20);
  ok(JSON.stringify(heads('dimTable'))===JSON.stringify(['Plan ID','Request Date','Destination-Port','Port','Type','Models','Pallet','Last updated','Status (Preparation)','Status (Confirm Dimension)']),'item 2: columns = Plan ID · Request Date · Destination-Port · Port · Type · Models · Pallet · Last updated · Status (Preparation) · Status (Confirm Dimension)');
  ok(ids('dimTable').join()==='PTM-261201-S-003,PTM-261130-S-010,PTM-261130-A-002','default order = Plan ID high → low; Delivered / Cancel plans are hidden');
  const r0=$('dimTable').querySelector('tbody tr').children;
  ok(r0[1].textContent===w.dmy(day)&&r0[5].textContent==='3'&&r0[6].textContent==='12'&&/01\/12\/2026 03:30/.test(r0[7].textContent),'row shows Request Date (dd/mm/yyyy), Models, Pallet and Last updated in Bangkok time (UTC 20:30 → 03:30 next day)');
  ok(/Ready|พร้อม|Prepar/i.test(r0[8].textContent)||r0[8].querySelector('.sdot'),'Status (Preparation) has a symbol');
  ok($('dimTable').querySelector('tbody tr').querySelector('.sdot')&&/NG · Re-calculate → Approve/.test(r0[9].textContent),'Status (Confirm Dimension) shows its symbol + text');
  ok(/Status Symbol/.test($('dimLegend').textContent)&&$('dimLegend').querySelectorAll('.sdot').length===3,'legend with the three Dimension symbols');
  ok($('dimCount').textContent==='3 / 5 plans','count: shown / all');
  $('dimClosed').checked=true;w.renderDimPage();ok($('dimTable').querySelectorAll('tbody tr').length===5,'"include closed plans" shows Delivered + Cancel too');
  $('dimClosed').checked=false;$('dimStatus').value='ok';w.renderDimPage();ok(ids('dimTable').join()==='PTM-261130-A-002','filter: OK only');
  $('dimStatus').value='none';w.renderDimPage();ok(ids('dimTable').join()==='PTM-261130-S-010','filter: not confirmed yet');
  $('dimStatus').value='';$('dimSearch').value='osaka';w.renderDimPage();ok(ids('dimTable').join()==='PTM-261130-A-002','search by destination');
  w.clearDimFilter();ok($('dimSearch').value===''&&$('dimTable').querySelectorAll('tbody tr').length===3,'Clear resets the filters');
  // confirm Dimension from the page
  saved=null;saves=0;const sel=[...$('dimTable').querySelectorAll('tbody tr')].find(r=>r.textContent.includes('PTM-261130-S-010')).querySelector('select');
  sel.value='ok';sel.dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(30);
  ok(saves===1&&saved.planId==='PTM-261130-S-010'&&saved.dimApproval&&saved.dimApproval.result==='ok','choosing OK in the row confirms the Dimension: the plan is saved with dimApproval = ok');
  ok(/OK · Approve/.test([...$('dimTable').querySelectorAll('tbody tr')].find(r=>r.textContent.includes('PTM-261130-S-010')).children[9].textContent),'the row shows the new symbol at once');
  ok(w.plans.find(p=>p.planId==='PTM-261130-S-010').dimApproval.result==='ok','Booking dialog + Logistics page read the same result (one value, one place)');
  const sel2=[...$('dimTable').querySelectorAll('tbody tr')].find(r=>r.textContent.includes('PTM-261201-S-003')).querySelector('select');
  sel2.value='';sel2.dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(30);
  ok(saved.planId==='PTM-261201-S-003'&&saved.dimApproval===null,'"ยังไม่ตรวจ" clears the result');
  // read-only without plans.slide
  const keep=w.clcCan;w.clcCan=k=>k==='plans.view';w.renderDimPage();ok([...$('dimTable').querySelectorAll('select')].every(s=>s.disabled),'without plans.slide / plans.edit the Dimension selects are disabled (view only)');w.clcCan=keep;w.renderDimPage();

  // ======================================================================================================== 4. Logistics · Schedule
  w.showPage('schedule');await sleep(60);
  ok(JSON.stringify(heads('schedTable'))===JSON.stringify(['Plan ID','Request Date','Destination-Port','Port','Type','ETD PTM Date','ETD PTM Time','Carrier Name','Booking No.','Invoice No.','Ref No.','Last updated','Status (Confirm Dimension)','Status (Confirm Schedule)']),'item 4: columns = Plan ID · Request Date · Destination-Port · Port · Type · ETD PTM Date · ETD PTM Time · Carrier Name · Booking No. · Invoice No. · Ref No. · Last updated · Status (Confirm Dimension) · Status (Confirm Schedule)');
  ok(ids('schedTable').join()==='PTM-261201-S-003,PTM-261130-S-010,PTM-261130-A-002','default order = Plan ID high → low, open plans only');
  const rowOf=id=>[...$('schedTable').querySelectorAll('tbody tr')].find(r=>r.textContent.includes(id)),inp=(id,k)=>rowOf(id).querySelector('[data-k="'+k+'"]');
  ok(inp('PTM-261130-A-002','carrier').value==='Carrier Q'&&inp('PTM-261130-A-002','bookingNo').value==='BKQ1'&&inp('PTM-261130-A-002','confDate').value===sh(3)&&inp('PTM-261130-A-002','confTime').value==='09:00'&&inp('PTM-261130-A-002','invoiceNo').value==='INV1'&&inp('PTM-261130-A-002','refNo').value==='R1','a plan with a confirmed round shows its ETD PTM / Carrier / Booking / Invoice / Ref in the row');
  ok(/Schedule confirmed|ยืนยันแล้ว/.test(rowOf('PTM-261130-A-002').children[13].textContent)&&/OK · Approve/.test(rowOf('PTM-261130-A-002').children[12].textContent)&&/ยังไม่ยืนยัน/.test(rowOf('PTM-261130-S-010').children[13].textContent),'both status symbols: Confirm Dimension + Confirm Schedule');
  ok($('schedLegend').querySelectorAll('.sdot').length===3+4&&/Confirm Dimension:/.test($('schedLegend').textContent)&&/Confirm Schedule:/.test($('schedLegend').textContent),'legend lists the symbols of both statuses');
  ok(d.querySelector('#schedTable td input[data-k="confDate"]').classList.contains('dmyin')||!!d.querySelector('#schedTable .dmypk'),'ETD PTM Date in the row is a dd/mm/yyyy box');
  // confirm without a date
  alerts.length=0;saves=0;await w.schedSave('PTM-261130-S-010');
  ok(saves===0&&alerts.some(a=>/ระบุ ETD PTM Date ก่อน Confirm Schedule/.test(a)),'Confirm without ETD PTM Date is refused');
  // type, re-render keeps what was typed (draft), then confirm
  const iB=(k,v)=>{const e=inp('PTM-261130-S-010',k);e.value=v;e.dispatchEvent(new w.Event('input',{bubbles:true}))};
  iB('confDate',sh(2));iB('confTime','14:30');iB('carrier','Carrier Z');iB('bookingNo','bk 77');iB('invoiceNo','INV-9');iB('refNo','R-9');
  w.renderSchedPage();await sleep(40);
  ok(inp('PTM-261130-S-010','carrier').value==='Carrier Z'&&inp('PTM-261130-S-010','confDate').value===sh(2),'typed values survive a re-render (a refresh of the page data does not wipe the row)');
  saved=null;saves=0;await w.schedSave('PTM-261130-S-010');await sleep(30);
  const rr=saved&&saved.fwd&&saved.fwd[0];
  ok(saves===1&&rr&&rr.round===1&&rr.confDate===sh(2)&&rr.confTime==='14:30'&&rr.carrier==='Carrier Z'&&rr.bookingNo==='BK77'&&rr.invoiceNo==='INV-9'&&rr.refNo==='R-9'&&rr.forwarder===''&&rr.reqDate===day,'Confirm saves a Logistics Confirm Schedule round (Booking No. upper-cased, no Forwarder name asked, Booking Request date = today)');
  ok(w.eval('SCHED.draft["PTM-261130-S-010"]')===undefined,'after Confirm the typed draft is dropped (the row shows what was saved from now on)');
  ok(w.planDay(w.plans.find(p=>p.planId==='PTM-261130-S-010'))===sh(2)&&w.planTime(w.plans.find(p=>p.planId==='PTM-261130-S-010'))==='14:30','the Delivery Board schedule of that plan is now the confirmed ETD PTM (derived, stored etd untouched)');
  ok(/Schedule confirmed|ยืนยันแล้ว/.test(rowOf('PTM-261130-S-010').children[13].textContent)&&/Delivery Board/.test($('clcToast').textContent),'row status turns to confirmed and a toast says the Delivery Board moved');
  w.setBoardDay(sh(2));ok(/PTM-261130-S-010/.test($('deliveryBoard').textContent),'the plan appears on the Delivery Board on its ETD PTM day');
  // Slide → needs a new confirmation → the page takes the new date for the Slide
  const SL=P('PTM-261202-S-001',{fwd:[{round:1,forwarder:'',carrier:'C1',bookingNo:'B1',reqDate:sh(-3),confDate:sh(1),confTime:'10:00',at:'2026-11-01T00:00:00.000Z'}],slides:[{fromDate:sh(1),fromTime:'10:00',toDate:'',toTime:'',pending:true,reason:'no truck',at:'2026-11-05T00:00:00.000Z'}]});
  w.plans=[SL];w.renderAll();
  ok(/Re-confirm needed|ต้องยืนยันใหม่/.test(rowOf('PTM-261202-S-001').children[13].textContent)&&/ส่ง Booking Request ใหม่ทางอีเมล/.test(rowOf('PTM-261202-S-001').children[13].textContent),'after a Slide the row asks for a new confirmation (and a new e-mail request)');
  ok(inp('PTM-261202-S-001','confDate').value===''&&inp('PTM-261202-S-001','carrier').value==='','the row is blank for the new round (nothing carried over)');
  const iS=(k,v)=>{const e=inp('PTM-261202-S-001',k);e.value=v;e.dispatchEvent(new w.Event('input',{bubbles:true}))};
  iS('confDate',sh(6));iS('confTime','11:00');iS('carrier','C2');saved=null;await w.schedSave('PTM-261202-S-001');await sleep(30);
  ok(saved&&saved.fwd.length===2&&saved.fwd[1].round===2&&saved.slides[0].toDate===sh(6)&&saved.slides[0].toTime==='11:00'&&!('pending' in saved.slides[0]),'Confirm on the new round also fills the pending Slide with that date / time (typed once)');
  // helper button
  w.plans=[A,B,C];w.renderAll();rowOf('PTM-261130-A-002').querySelector('button[onclick^="fwdReqOpen"]').click();
  ok($('reqModal').classList.contains('open')&&/Booking Request - PTM-261130-A-002/.test($('reqText').value),'✉ opens the Booking Request e-mail text for that plan');w.closeModal('reqModal');
  // filters + read-only
  $('schedStatus').value='ok';w.renderSchedPage();ok(ids('schedTable').join()==='PTM-261130-S-010,PTM-261130-A-002','filter: Schedule confirmed (the plan confirmed above + the one that already was)');$('schedStatus').value='none';w.renderSchedPage();ok(ids('schedTable').join()==='PTM-261201-S-003','filter: not confirmed yet');
  w.clearSchedFilter();$('schedSearch').value='bkq1';w.renderSchedPage();ok(ids('schedTable').join()==='PTM-261130-A-002','search finds a plan by Booking No.');w.clearSchedFilter();
  w.clcCan=k=>k==='plans.view';w.renderSchedPage();ok([...$('schedTable').querySelectorAll('input,button.btn:not(.secondary)')].every(e=>e.disabled),'view only: inputs and Confirm are disabled');w.clcCan=keep;w.renderSchedPage();

  // ======================================================================================================== 5. sorting
  w.plans=[A,B,C,D,E];w.renderAll();
  const bkIds=()=>[...$('bookTable').querySelectorAll('tbody tr')].map(r=>r.querySelector('td b').textContent.trim());
  const hiIds=()=>[...$('historyTable').querySelectorAll('tbody tr')].map(r=>r.children[0].textContent.trim());
  const DESC='PTM-261201-S-003,PTM-261130-S-010,PTM-261130-A-002,PTM-261126-S-004,PTM-261125-S-001';
  ok(bkIds().join()===DESC&&hiIds().join()===DESC,'item 6: Booking list and Loading History default to Plan ID high → low');
  w.showPage('dimension');$('dimClosed').checked=true;w.renderDimPage();$('schedClosed')&&0;
  ok(ids('dimTable').join()===DESC,'WH FG · Dimension default Plan ID high → low');
  w.showPage('schedule');$('schedClosed').checked=true;w.renderSchedPage();ok(ids('schedTable').join()===DESC,'Logistics · Schedule default Plan ID high → low');
  const th=(tid,k)=>d.querySelector('#'+tid+' th[data-k="'+k+'"]');
  ok(th('historyTable','planId').classList.contains('desc')&&th('historyTable','planId').getAttribute('aria-sort')==='descending'&&th('historyTable','pallet').getAttribute('aria-sort')==='none','the sorted header shows ▼ (aria-sort) and the others are neutral');
  th('historyTable','pallet').click();
  ok(hiIds().join()==='PTM-261130-S-010,PTM-261130-A-002,PTM-261126-S-004,PTM-261125-S-001,PTM-261201-S-003','click a header: sorts ascending (Pallet is compared as a number, 2 before 12; equal values keep Plan ID high → low)');
  ok(th('historyTable','pallet').classList.contains('asc')&&th('historyTable','pallet').getAttribute('aria-sort')==='ascending','the header shows ▲');
  th('historyTable','pallet').click();ok(hiIds()[0]==='PTM-261201-S-003'&&th('historyTable','pallet').classList.contains('desc'),'click again: reversed');
  th('historyTable','planId').click();ok(hiIds().join()===DESC.split(',').reverse().join()&&th('historyTable','planId').classList.contains('asc'),'clicking Plan ID once more: low → high');
  th('historyTable','planId').click();ok(hiIds().join()===DESC,'and back to high → low');
  th('historyTable','dest').click();
  const dsts=[...$('historyTable').querySelectorAll('tbody tr')].map(r=>r.children[3].textContent);ok(dsts.join()===dsts.slice().sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'})).join(),'Destination ascending is alphabetical');
  w.showPage('dimension');d.querySelector('#dimTable th[data-k="pallet"]').click();ok(ids('dimTable')[ids('dimTable').length-1]==='PTM-261201-S-003','WH FG · Dimension: Pallet ascending puts the biggest plan last');
  d.querySelector('#dimTable th[data-k="dim"]').click();ok(/Not confirmed|ยังไม่ยืนยัน/.test($('dimTable').querySelector('tbody tr').children[9].textContent),'WH FG · Dimension: sort by Status (Confirm Dimension) puts "not confirmed" first');
  w.showPage('schedule');d.querySelector('#schedTable th[data-k="date"]').click();ok(!!$('schedTable').querySelector('tbody tr'),'Logistics · Schedule: ETD PTM Date sorts');
  ok(ids('dimTable').length===5,'sorting never drops rows');
  w.showPage('booking');d.querySelector('#bookTable th[data-k="dest"]').click();ok(!!$('bookTable').querySelector('tbody tr'),'Booking list header click re-sorts the list');
  // sort order is independent per table
  const TS=JSON.parse(w.eval('JSON.stringify(TSORT)'));ok(TS.histTable.k==='dest'&&TS.dimTable.k==='dim'&&TS.schedTable.k==='date'&&TS.bookTable.k==='dest','each table keeps its own sort column');
  // the header text itself is unchanged (arrows are drawn by CSS)
  ok([...d.querySelectorAll('#historyTable th.srt')].every(x=>!/[▲▼↕]/.test(x.textContent))&&/\.srt:after/.test(html),'arrows come from CSS, so header text (and translations) are unchanged');

  // ======================================================================================================== 6. languages (the new pages with data)
  w.plans=[A,B,C,D,E,SL];w.renderAll();w.showPage('dimension');w.showPage('schedule');
  for(const L of ['en','ja']){
    w.clcSetLang(L);await sleep(40);
    const out=[];for(const pg of ['dimension','schedule']){w.showPage(pg);await sleep(60);const txt=[...d.querySelectorAll('#'+pg+' *')].filter(e=>e.children.length===0||e.tagName==='SELECT').map(e=>e.tagName==='SELECT'?[...e.options].map(o=>o.textContent).join(' '):e.textContent).join(' ')+' '+[...d.querySelectorAll('#'+pg+' [title],#'+pg+' [placeholder]')].map(e=>(e.title||'')+' '+(e.placeholder||'')).join(' ');if(TH.test(txt))out.push(pg+': '+(txt.match(/.{0,25}[฀-๿].{0,25}/)||[''])[0])}
    ok(out.length===0,L+': both new pages (rows, selects, tooltips, legend, notes) have no Thai left'+(out.length?' — '+out[0]:''));
    w.showPage('booking');await sleep(30);
    ok(!TH.test($('bookTable').textContent+$('historyTable').textContent),L+': sortable headers / list statuses have no Thai left');
  }
  w.clcSetLang('th');await sleep(40);
  ok(errs.length===0,'no script errors'+(errs.length?': '+errs[0]:''));
  console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
})();
