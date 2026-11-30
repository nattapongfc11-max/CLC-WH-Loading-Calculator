// v3.9: Forwarder flow aligned with the real on-site flow —
//  (1) the ETD PTM confirmed in "Logistics Confirm Schedule" (first round) = Firm schedule of the Delivery Truck plan + KPI baseline (derived, plan columns untouched)
//  (2) Slide needs no second date entry: the new date comes from the Logistics Confirm Schedule of the next Forwarder round
//  (3) Booking Request helper (e-mail text + A4 print: Dimension · Order · Container Assignment) and Forwarder / Dimension status in the Booking list + Delivery Board
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),TH=/[฀-๿]/;

(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
  const alerts=[];w.alert=m=>alerts.push(m);w.confirm=()=>true;
  let saved=null,saveOk=true;w.savePlanRecord=async p=>{if(!saveOk)return false;saved=JSON.parse(JSON.stringify(p));return true};
  await sleep(150);
  const day=w.localDay(),$=id=>d.getElementById(id),set=(k,v)=>{$('bk_'+k).value=v},sh=n=>w.shiftDay(day,n);
  const P=(id,extra)=>Object.assign({planId:id,requestDate:day,etd:sh(5),deliveryTime:'23:59',destination:'X',port:'Y',shipBy:'Sea',summary:{pallets:2,gross:500,cbm:3}},extra||{});
  const rnd=(n,o)=>Object.assign({round:n,forwarder:'Forwarder A',reqDate:day,confDate:'',confTime:'',at:'2026-06-0'+n+'T00:00:00.000Z'},o||{});
  const fillFwd=o=>{Object.keys(o).forEach(k=>set('fwd'+k,o[k]))};
  const full=(date,time)=>({containerNo:'ABCD1234567',sealNo:'S1',loadingBy:'A',loadDate:date,loadTime:time,invoiceNo:'I1',driver:'D',subTruck:'T'});

  // =========================================================================================================== 1 · baseline = ETD PTM confirmed by the Forwarder
  const A=P('A1'),B=P('B1',{fwd:[rnd(1,{confDate:sh(2),confTime:'10:00'})]});
  w.plans=[A,B];
  ok(w.planDay(A)===sh(5)&&w.planTime(A)==='23:59'&&w.plannedAt(A).getTime()===new Date(sh(5)+'T23:59:00+07:00').getTime(),'plan WITHOUT Forwarder data: schedule is exactly as before (etd + delivery time)');
  ok(w.planDay(B)===sh(2)&&w.planTime(B)==='10:00'&&w.plannedAt(B).getTime()===new Date(sh(2)+'T10:00:00+07:00').getTime(),'plan with a confirmed round 1: schedule = ETD PTM Date / Time of the Logistics Confirm Schedule');
  ok(B.etd===sh(5)&&B.deliveryTime==='23:59','…derived only: the plan\'s own etd / delivery time are not rewritten');
  const C=P('C1',{fwd:[rnd(1)]});
  ok(w.planDay(C)===sh(5)&&w.planTime(C)==='23:59','round 1 requested but NOT confirmed yet: schedule stays on the Key Data date');
  const D2=P('D1',{fwd:[rnd(1,{confDate:sh(3)})]});
  ok(w.planDay(D2)===sh(3)&&w.planTime(D2)==='23:59','ETD PTM Date without Time: date follows the Forwarder, time falls back to the plan\'s delivery time');
  const E=P('E1',{fwd:[rnd(1,{confDate:sh(2),confTime:'10:00',at:'2026-06-10T00:00:00.000Z'})],slides:[{fromDate:sh(5),fromTime:'23:59',toDate:sh(6),toTime:'09:00',at:'2026-05-01T00:00:00.000Z'}]});
  ok(w.planDay(E)===sh(5),'plan slid BEFORE the Forwarder step was used keeps its original schedule (history is not reinterpreted)');
  w.plans=[A,B,C];
  ok(w.boardRows(sh(2),new Date()).map(r=>r.p.planId).join()==='B1'&&!w.boardRows(sh(5),new Date()).some(r=>r.p.planId==='B1')&&w.boardRows(sh(5),new Date()).some(r=>r.p.planId==='A1'),'Delivery Board: the confirmed plan sits on the confirmed day; the others stay on theirs');
  // KPI baseline
  const K=P('K1',{etd:sh(-3),deliveryTime:'23:59',fwd:[rnd(1,{confDate:sh(-6),confTime:'10:00'})],booking:full(sh(-6),'12:00')}),K2=P('K2',{etd:sh(-3),deliveryTime:'23:59',booking:full(sh(-6),'12:00')});
  const iK=w.delivInfo(K,new Date()),iK2=w.delivInfo(K2,new Date());
  ok(iK.key==='delivered'&&iK.delay&&iK.late===120&&/Delay 2h/.test(iK.label),'KPI: delivered 2 h after the CONFIRMED ETD PTM = Delay 2h (baseline is the confirmed schedule): '+iK.label);
  ok(iK2.key==='delivered'&&!iK2.delay,'KPI: same delivery on a plan without Forwarder data = On time (unchanged)');
  // slip / sketch show the confirmed ETD PTM
  w.plans=[B,A];const slB=w.slipHtml(B),slA=w.slipHtml(A);
  ok(slB.includes('<span>ETD PTM</span><b>'+w.dmy(sh(2))+'</b>')&&slB.includes('10:00'),'printed Shipment Slip shows the confirmed ETD PTM date / time');
  ok(slA.includes('<span>ETD PTM</span><b>'+w.dmy(sh(5))+'</b>'),'…and the Key Data date for a plan without Forwarder data');
  // booking dialog says where the date comes from
  w.openBooking('B1');ok(/ETD PTM ตาม Logistics Confirm Schedule \(Key Data เดิม/.test($('bkPlanInfo').textContent)&&$('bkPlanInfo').textContent.includes(w.dmy(sh(5))),'Booking dialog: confirmed schedule + the original Key Data date are both visible');
  w.openBooking('A1');ok(!/Logistics Confirm Schedule/.test($('bkPlanInfo').textContent),'…no such note for a plan without Forwarder data');
  // re-saving from New Shipment must keep the Forwarder / Dimension data
  {const keep=Object.assign(P('R1',{fwd:[rnd(1,{confDate:sh(2)})],dimApproval:{result:'ok',at:'2026-06-01T00:00:00.000Z'},prep:'ready'}));w.plans=[keep];$('planId').value='R1';
   const m=w.makePlan();ok(JSON.stringify(m.fwd)===JSON.stringify(keep.fwd)&&m.dimApproval&&m.dimApproval.result==='ok'&&m.prep==='ready','re-saving a plan from New Shipment keeps fwd / dimApproval (they used to be dropped)');$('planId').value=''}

  // =========================================================================================================== 2 · Slide takes the new date from the next round
  const S1=P('S1',{fwd:[rnd(1,{confDate:sh(1),confTime:'10:00',bookingNo:'BK1'})]});w.plans=[S1];saved=null;w.openBooking('S1');
  ok($('bk_slideDate').value===''&&$('bk_slideTime').value===''&&/ไม่ต้องกรอกวัน\/เวลาใหม่/.test($('bkSlideHint').textContent),'plan with Forwarder rounds: Slide date / time start empty, hint says no double entry');
  $('bk_slideReason').value='truck late';await w.slideBooking();
  const s0=saved&&saved.slides&&saved.slides[0];
  ok(s0&&s0.toDate===''&&s0.pending===true&&s0.fromDate===sh(1)&&s0.fromTime==='10:00'&&s0.reason==='truck late'&&s0.fwd&&s0.fwd.round===1,'Slide without a date is saved as PENDING (from = confirmed schedule, Forwarder round snapshot kept)');
  ok(!alerts.some(a=>/เลือกวันที่ส่งใหม่/.test(a))&&$('bookModal').classList.contains('open'),'no date prompt, dialog stays open for the next step');
  ok(/ต้องส่ง Forwarder Booking Request ใหม่/.test($('bkFwdState').textContent)&&/วันใหม่ของ Slide ตามจาก ETD PTM/.test($('bkFwdState').textContent),'dialog: new Booking Request needed, Slide date will follow the Forwarder\'s ETD PTM');
  ok(/รอวันใหม่จาก Forwarder/.test($('bkState').textContent)&&/รอวันใหม่จาก Forwarder/.test($('bkSlideHint').textContent),'history + hint show the Slide waiting for the Forwarder');
  const bs=w.boardStatus(S1,new Date());
  ok(bs.key==='slide'&&/รอวันใหม่จาก Forwarder/.test(bs.sub)&&/ต้องส่ง Forwarder Booking Request ใหม่/.test(bs.sub),'Delivery Board status: Slide · waiting for the new date · new Booking Request needed');
  ok(w.effDay(S1)===sh(1)&&w.boardRows(sh(1),new Date()).some(r=>r.p.planId==='S1')&&w.tripState(S1,new Date())==='sl','pending Slide: trip stays on the previous schedule day and counts as a Slide');
  ok(/Slide → รอวันใหม่จาก Forwarder/.test(w.delivInfo(S1,new Date()).label),'status vs plan label: Slide → waiting for the Forwarder');
  alerts.length=0;await w.slideBooking();
  ok(alerts.some(a=>/รอวันใหม่จาก Forwarder อยู่แล้ว/.test(a))&&saved.slides.length===1,'a second Slide while one is waiting is refused (no duplicate)');
  // plans without any round still need a date
  const N1=P('N1');w.plans=[N1];saved=null;w.openBooking('N1');alerts.length=0;$('bk_slideDate').value='';await w.slideBooking();
  ok(alerts.some(a=>/เลือกวันที่ส่งใหม่/.test(a))&&saved===null,'plan WITHOUT Forwarder data: Slide still requires the new date (unchanged)');
  $('bk_slideDate').value=sh(7);$('bk_slideTime').value='09:00';await w.slideBooking();
  ok(saved&&saved.slides[0].toDate===sh(7)&&saved.slides[0].toTime==='09:00'&&!('pending' in saved.slides[0]),'…and a typed date works exactly as before');
  // overdue pending Slide is not asked to be judged again
  const O1=P('O1',{etd:sh(-2),fwd:[],slides:[{fromDate:sh(-2),fromTime:'23:59',toDate:'',toTime:'',pending:true,reason:'x',at:'2026-06-01T00:00:00.000Z'}]});w.plans=[O1];
  ok(w.needJudge(new Date()).length===0&&w.boardStatus(O1,new Date()).key==='delay'&&/รอวันใหม่จาก Forwarder/.test(w.boardStatus(O1,new Date()).sub),'overdue pending Slide: shown as Delay (waiting for the new date), not in the "must Judge" prompt');
  // new round: request first, confirmation later
  const S2=P('S2',{fwd:[rnd(1,{confDate:sh(1),confTime:'10:00',bookingNo:'BK1'})]});w.plans=[S2];w.openBooking('S2');$('bk_slideReason').value='no truck';await w.slideBooking();
  saved=null;fillFwd({Name:'Forwarder B',ReqDate:day,ConfDate:'',ConfTime:'',BookingNo:'',Carrier:''});await w.saveFwd();
  ok(saved.fwd.length===2&&saved.fwd[1].round===2&&saved.slides[0].pending===true&&saved.slides[0].toDate==='','round 2 requested (not confirmed): the Slide is still waiting');
  ok(/Slide รอวันใหม่จากรอบนี้/.test($('bkFwdState').textContent),'dialog: "the Slide takes its new date from this round"');
  ok(w.planDay(S2)===sh(1),'baseline still = round 1 (the original confirmed schedule)');
  fillFwd({ConfDate:sh(7),ConfTime:'09:30',BookingNo:'bk2',Carrier:'Carrier Y'});await w.saveFwd();
  const sl1=saved.slides[0];
  ok(sl1.toDate===sh(7)&&sl1.toTime==='09:30'&&!('pending' in sl1)&&sl1.src==='fwd'&&sl1.fwdRound===2&&saved.slides.length===1,'round 2 confirmed: the Slide\'s new date / time = ETD PTM Date / Time of that round (typed once, no new Slide)');
  ok(sl1.fromDate===sh(1)&&sl1.fromTime==='10:00'&&sl1.reason==='no truck'&&sl1.fwd.round===1&&sl1.fwd.bookingNo==='BK1','…from / reason / Forwarder snapshot of the Slide are untouched');
  ok(w.effDay(S2)===sh(7)&&w.effTime(S2)==='09:30'&&w.boardRows(sh(7),new Date()).some(r=>r.p.planId==='S2')&&!w.boardRows(sh(1),new Date()).some(r=>r.p.planId==='S2'),'Delivery Board moves the trip to the new day');
  ok(w.planDay(S2)===sh(1)&&/เดิม/.test(w.delivInfo(S2,new Date()).label),'KPI baseline stays on the ORIGINAL confirmed schedule (Slide still counts against the plan)');
  ok(!w.needRebook(S2)&&/Slide ย้ายไป/.test($('clcToast').textContent)&&$('clcToast').textContent.includes(w.dmy(sh(7))),'toast tells that the Slide followed the confirmed ETD PTM');
  ok(w.pendSlide(S2)===null&&$('bkState').textContent.includes(w.dmy(sh(7)))&&!/รอวันใหม่/.test($('bkSlideHint').textContent),'no waiting Slide any more');
  // correcting the confirmation moves the Slide with it (still one Slide)
  fillFwd({ConfDate:sh(8)});await w.saveFwd();
  ok(saved.slides.length===1&&saved.slides[0].toDate===sh(8)&&saved.slides[0].toTime==='09:30','correcting round 2\'s ETD PTM Date moves the same Slide (no duplicate)');
  // a typed date is replaced by the Forwarder\'s confirmed date of the next round; the earlier Slide keeps its date
  w.openBooking('S2');set('slideDate',sh(10));set('slideTime','10:00');$('bk_slideReason').value='again';await w.slideBooking();
  ok(saved.slides.length===2&&saved.slides[1].toDate===sh(10)&&!saved.slides[1].pending,'second Slide with a typed date');
  w.openBooking('S2');fillFwd({Name:'Forwarder B',ConfDate:sh(12),ConfTime:'08:00'});await w.saveFwd();
  ok(saved.fwd.length===3&&saved.slides[1].toDate===sh(12)&&saved.slides[1].toTime==='08:00'&&saved.slides[0].toDate===sh(8),'round 3 confirmed: Slide 2 follows it, Slide 1 keeps its date');
  // a Slide made before any round existed is left alone
  const L1=P('L1',{slides:[{fromDate:sh(5),fromTime:'23:59',toDate:sh(6),toTime:'10:00',at:'2026-01-01T00:00:00.000Z'}]});w.plans=[L1];w.openBooking('L1');
  fillFwd({Name:'Forwarder A',ReqDate:day,ConfDate:sh(4),ConfTime:'11:00'});await w.saveFwd();
  ok(saved.slides.length===1&&saved.slides[0].toDate===sh(6)&&saved.slides[0].toTime==='10:00','an old Slide (before the first round) is not rewritten');
  ok(w.planDay(L1)===sh(5)&&w.effDay(L1)===sh(6),'…and its schedule is unchanged');
  // manual date closes a waiting Slide
  const M1=P('M1',{fwd:[rnd(1,{confDate:sh(1),confTime:'10:00'})]});w.plans=[M1];w.openBooking('M1');await w.slideBooking();
  w.openBooking('M1');set('slideDate',sh(3));set('slideTime','13:00');await w.slideBooking();
  ok(saved.slides.length===1&&saved.slides[0].toDate===sh(3)&&saved.slides[0].toTime==='13:00'&&!('pending' in saved.slides[0]),'a date typed by hand closes the waiting Slide (escape hatch when no new round is needed)');
  // failure restores
  const F1=P('F1',{fwd:[rnd(1,{confDate:sh(1),confTime:'10:00'})]});w.plans=[F1];w.openBooking('F1');saveOk=false;await w.slideBooking();saveOk=true;
  ok(!(F1.slides&&F1.slides.length),'save failure: no waiting Slide is left in memory');
  // Slide log / Booking table text
  const G1=P('G1',{fwd:[rnd(1,{confDate:sh(1),confTime:'10:00'})],slides:[{fromDate:sh(1),fromTime:'10:00',toDate:'',toTime:'',pending:true,reason:'r',at:'2026-06-05T00:00:00.000Z',fwd:{round:1,forwarder:'Forwarder A',carrier:'',bookingNo:'BKG'}}]});w.plans=[G1];
  w.renderBooking();ok(/รอวันใหม่จาก Forwarder/.test($('bookTable').textContent),'Booking list: Slide history shows "waiting for the new date"');
  w.renderMgmtPerf();ok(/รอวันใหม่จาก Forwarder/.test($('mgmtFwd').textContent),'Slide / Cancel log shows it too');

  // =========================================================================================================== 3 · Booking Request helper + status chips
  const MODEL='ZZ-1000',plan3=P('H1',{etd:sh(5),requestDate:day,deliveryTime:'10:00',orderType:'Firm',shipmentType:'40HC',remark:'handle with care',
    models:[{model:MODEL,planQty:100,shipQty:100}],allocations:[{shipmentModel:MODEL,qtyPallet:50,palletD:110,palletW:100,palletH:120,grossLine:300,stack:'N'},{shipmentModel:MODEL,qtyPallet:50,palletD:110,palletW:100,palletH:120,grossLine:300,stack:'N'}],
    summary:{models:1,pallets:2,qty:100,net:500,gross:640,cbm:2.64,containerType:'40HC',floorUsed:2,floorCap:20,stackPairs:0}});
  w.plans=[plan3];w.openBooking('H1');
  const q1=w.fwdReqData(plan3,day),t1=w.fwdReqText(q1);
  ok(q1.round===1&&!q1.re&&q1.subject==='Booking Request - H1 - X / Y','request data: round 1 subject "Booking Request - Plan - Destination / Port"');
  ok(['1. SHIPMENT','2. DIMENSION','3. ORDER','4. CONTAINER ASSIGNMENT'].every(x=>t1.includes(x))&&t1.includes(MODEL)&&t1.includes('Plan ID')&&t1.includes('Requested ETD PTM')&&t1.includes(w.dmy(sh(5))+' 10:00')&&t1.includes('handle with care'),'text has Shipment, Dimension, Order and Container Assignment + remark + requested ETD PTM');
  ok(/Container\s+: 40HC · Floor 2\/20/.test(t1)&&/Physical pallets\s+: 2/.test(t1)&&/Gross weight \(kg\)\s+: 640/.test(t1)&&/Volume \(m3\)\s+: 2\.64/.test(t1),'Dimension block: container, pallets, weight, volume');
  ok(/110 x 100 x 120/.test(t1)&&(t1.match(/110 x 100 x 120/g)||[]).length===2&&/1\/2/.test(t1)&&/2\/2/.test(t1),'Container Assignment lists every pallet: D x W x H and skid no.');
  ok(!TH.test(t1)&&!/yusen/i.test(t1)&&/Dear Forwarder/.test(t1)&&/Please reply with: ETD PTM Date \/ Time, Carrier Name, Booking No., Invoice No., Ref No. and Remark/.test(t1),'e-mail text is English, generic "Forwarder", asks for the Logistics Confirm Schedule fields');
  ok(/Not confirmed yet/.test(t1),'Dimension not confirmed is stated honestly');
  // dialog: open, warning, copy, print
  w.fwdReqOpen();ok($('bkReqBox').style.display===''&&$('bkReqText').value===t1.replace(w.dmy(day),w.dmy(day))&&/ยังไม่ยืนยัน Dimension/.test($('bkReqWarn').textContent),'dialog: text box opens with the request and warns that WH FG has not confirmed the Dimension');
  await w.saveDim('ok');w.fwdReqOpen();ok(!/ยังไม่ยืนยัน Dimension/.test($('bkReqWarn').textContent)&&/Approved/.test($('bkReqText').value)&&!/Not confirmed yet/.test($('bkReqText').value),'after WH FG approves: no warning, text says Approved');
  $('bkReqText').value+='\nP.S. edited';let copied='';Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async s=>{copied=s}},configurable:true});
  await w.fwdReqCopy();ok(copied.endsWith('P.S. edited')&&/คัดลอกแล้ว/.test($('bkReqMsg').textContent),'copy sends the (editable) text to the clipboard');
  let printed='';w.open=()=>({document:{open(){},write(x){printed=x},close(){}}});w.fwdReqPrint();
  ok(/FORWARDER BOOKING REQUEST/.test(printed)&&printed.includes('H1')&&/Container Assignment/.test(printed)&&/Dimension/.test(printed)&&printed.includes(MODEL)&&printed.includes('110 × 100 × 120')&&/Round 1/.test(printed)&&!/yusen/i.test(printed),'print: A4 "Forwarder Booking Request" with Dimension, Order, Container Assignment');
  ok(/clcPrint\(\)/.test(printed),'print window has the Print / Save PDF button');
  // after a Slide: round 2 + re-booking wording
  w.openBooking('H1');fillFwd({Name:'Forwarder A',ConfDate:sh(5),ConfTime:'10:00'});await w.saveFwd();w.openBooking('H1');$('bk_slideReason').value='customer asked';await w.slideBooking();
  const q2=w.fwdReqData(plan3,day),t2=w.fwdReqText(q2);
  ok(q2.round===2&&q2.re&&/Round 2/.test(q2.subject)&&/RE-BOOKING \(round 2\)/.test(t2)&&t2.includes('customer asked')&&/Please advise the next available ETD PTM/.test(t2)&&t2.includes(w.dmy(sh(5))+' 10:00'),'after a pending Slide: round 2, RE-BOOKING paragraph with the previous schedule + reason, Forwarder asked to advise the date');
  w.openBooking('H1');set('slideDate',sh(9));set('slideTime','14:00');await w.slideBooking();
  ok(/Requested new ETD PTM: /.test(w.fwdReqText(w.fwdReqData(plan3,day)))||/Requested new ETD PTM\s+: /.test(w.fwdReqText(w.fwdReqData(plan3,day))),'a Slide that already has a date asks the Forwarder for that new ETD PTM');
  // statuses
  const mk=(id,extra)=>P(id,Object.assign({destination:'Dst-'+id},extra||{}));
  const T1=mk('T1'),T2=mk('T2',{dimApproval:{result:'ok'},fwd:[rnd(1)]}),T3=mk('T3',{dimApproval:{result:'ng'},fwd:[rnd(1,{confDate:sh(2),confTime:'10:00',bookingNo:'BKT3'})]}),
    T4=mk('T4',{dimApproval:{result:'ok'},fwd:[rnd(1,{confDate:sh(2)})],slides:[{fromDate:sh(2),fromTime:'',toDate:sh(4),toTime:'',at:'2026-06-09T00:00:00.000Z'}]}),T5=mk('T5',{booking:full(sh(-1),'10:00')}),T6=mk('T6',{cancel:{reason:'x',at:'2026-06-01T00:00:00.000Z'}});
  w.plans=[T1,T2,T3,T4,T5,T6];w.renderBooking();
  const row=id=>[...d.querySelectorAll('#bookTable tbody tr')].find(r=>r.textContent.includes(id)),cell=id=>row(id).children[8].textContent;
  ok([...d.querySelectorAll('#bookTable th')].map(x=>x.textContent).join('|').includes('Status vs Plan|Forwarder / Dimension|Slide history'),'Booking list has a "Forwarder / Dimension" column');
  ok(/Dimension ยังไม่ยืนยัน/.test(cell('T1'))&&/ยังไม่ส่ง Booking Request/.test(cell('T1')),'T1: Dimension not confirmed · Booking Request not sent');
  ok(/Dimension OK/.test(cell('T2'))&&/รอ Forwarder ยืนยัน · รอบที่ 1/.test(cell('T2')),'T2: Dimension OK · waiting for the Forwarder (round 1)');
  ok(/Dimension NG → Approved/.test(cell('T3'))&&/Forwarder ยืนยันแล้ว · รอบที่ 1/.test(cell('T3'))&&/ETD PTM/.test(cell('T3'))&&/BKT3/.test(cell('T3')),'T3: Dimension NG → Approved · confirmed, ETD PTM + Booking No. shown');
  ok(/ต้องส่ง Booking Request ใหม่/.test(cell('T4')),'T4: after a Slide → new Booking Request needed');
  ok(cell('T5')==='-'&&cell('T6')==='-','Delivered / Cancelled plans with no Forwarder data: nothing shown ("-")');
  const flt=v=>{$('bkFwd').value=v;w.renderBooking();return [...d.querySelectorAll('#bookTable tbody tr')].map(r=>r.querySelector('td b').textContent).sort().join()};
  ok(flt('none')==='T1'&&flt('wait')==='T2'&&flt('ok')==='T3'&&flt('rebook')==='T4'&&flt('nodim')==='T1'&&flt('')==='T1,T2,T3,T4,T5,T6','filter: not sent / waiting / confirmed / new request needed / Dimension not confirmed');
  $('bkFwd').value='';$('bkSearch').value='bkt3';w.renderBooking();ok([...d.querySelectorAll('#bookTable tbody tr')].length===1&&row('T3'),'search finds a plan by the Forwarder\'s Booking No.');$('bkSearch').value='';w.clearBookingFilter();ok($('bkFwd').value==='','Clear resets the Forwarder filter');
  // Delivery Board
  w.plans=[T1,T2,T3,T4,T5,T6];
  const brow=id=>[...d.querySelectorAll('#deliveryBoard tr.brow')].find(r=>r.textContent.includes(id)),fw=id=>{const r=brow(id);return r?r.querySelector('.fwl'):null};
  w.setBoardDay(sh(5));
  ok(fw('T1')&&/Dimension ยังไม่ยืนยัน/.test(fw('T1').textContent)&&/ยังไม่ส่ง Booking Request/.test(fw('T1').textContent),'Delivery Board: Dimension / Forwarder chips under the status of an open trip');
  ok(brow('T5')===undefined||!fw('T5'),'…no chips for a Delivered plan without Forwarder data');
  w.setBoardDay(sh(2));
  ok(fw('T3')&&/Forwarder ยืนยันแล้ว/.test(fw('T3').textContent)&&brow('T3').querySelector('.bst b').textContent.length>0,'Delivery Board: confirmed trip sits on its ETD day with its chips (status symbol unchanged)');
  ok([...d.querySelectorAll('#deliveryBoard table.btable thead th')].length===8,'Delivery Board keeps its 8 columns');

  // =========================================================================================================== languages
  w.plans=[Object.assign(P('Z1',{dimApproval:{result:'ok'},fwd:[rnd(1,{confDate:sh(2),confTime:'10:00',bookingNo:'BKZ'}),rnd(2)],slides:[{fromDate:sh(2),fromTime:'10:00',toDate:'',toTime:'',pending:true,reason:'r',at:'2026-06-04T00:00:00.000Z',fwd:{round:1,forwarder:'Forwarder A',carrier:'',bookingNo:'BKZ'}}]}),{}),P('Z2'),P('Z3',{fwd:[rnd(1)]})];
  w.setBoardDay(sh(2));
  for(const L of ['en','ja']){
    w.clcSetLang(L);await sleep(30);w.openBooking('Z1');w.fwdReqOpen();w.renderBooking();w.renderDeliveryBoard();w.renderMgmtPerf();await sleep(80);
    const bits={'booking table':$('bookTable').textContent,'board':$('deliveryBoard').textContent,'dialog sections':[...$('bookModal').querySelectorAll('.section,.sub,label,button,.chip,.note,option')].map(e=>e.textContent).join(' '),'filter':[...$('bkFwd').options].map(o=>o.textContent).join(' ')};
    Object.keys(bits).forEach(k=>ok(!TH.test(bits[k]),L+': '+k+' has no Thai left'+(TH.test(bits[k])?' — '+(bits[k].match(/[^|·]{0,30}[฀-๿][^|·]{0,50}/)||[''])[0]:'')));
    ok(!TH.test(w.clcTr('Slide ครั้งล่าสุดรอวันใหม่จาก Forwarder อยู่แล้ว — ส่ง Forwarder Booking Request รอบใหม่ แล้วกรอก Logistics Confirm Schedule (หรือเลือกวันใหม่เองเพื่อปิด Slide นี้)'))&&!TH.test(w.clcTr('✓ บันทึก Slide แล้ว (รอวันใหม่) · ส่ง Forwarder Booking Request รอบใหม่ แล้วกรอก Logistics Confirm Schedule — วันใหม่ของ Slide จะตามมาเอง'))&&!TH.test(w.clcTr('✓ Slide ย้ายไป 01/12/2026 09:30 ตาม ETD PTM ที่ Forwarder ยืนยัน (ไม่ต้องกรอก Slide ซ้ำ)')),L+': alert / toast texts translated');
    const pr=w.fwdReqHtml(w.plans[0],w.fwdReqData(w.plans[0],day));ok(!TH.test(w.clcTrHtml(pr).replace(/<(script|style)[\s\S]*?<\/\1>/g,'')),L+': printed Booking Request has no Thai left');
  }
  w.clcSetLang('th');await sleep(30);
  ok(errs.length===0,'no script errors'+(errs.length?': '+errs[0]:''));
  console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
})();
