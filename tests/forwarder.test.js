// v3.7: Forwarder booking (rounds) · WH FG dimension approval · Slide = book the Forwarder again · Cancel = process ends + performance record by Forwarder.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sbjs=fs.readFileSync(path.join(__dirname,'..','supabase.js'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),TH=/[฀-๿]/;
const full=(date,time)=>({containerNo:'ABCD1234567',sealNo:'S1',loadingBy:'A',loadDate:date,loadTime:time,invoiceNo:'I1',driver:'D',subTruck:'T'});

(async()=>{
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
  const alerts=[];w.alert=m=>alerts.push(m);w.confirm=()=>true;
  let saved=null,saveOk=true;w.savePlanRecord=async p=>{if(!saveOk)return false;saved=JSON.parse(JSON.stringify(p));return true};
  await sleep(150);
  const day=w.localDay(),$=id=>d.getElementById(id),set=(k,v)=>{$('bk_'+k).value=v};
  const P=(id,extra)=>Object.assign({planId:id,requestDate:day,deliveryTime:'23:59',destination:'X',port:'Y',shipBy:'Sea',summary:{pallets:2,gross:500,cbm:3}},extra||{});
  const fillFwd=o=>{Object.keys(o).forEach(k=>set('fwd'+k,o[k]))};

  // ---- 1. first booking round ----
  w.plans=[P('F1')];const p=w.plans[0];w.openBooking('F1');
  ok(/ยังไม่ได้ Booking Forwarder/.test($('bkFwdState').textContent),'new plan: "no Forwarder booking yet"');
  ok($('bk_fwdName').value==='Yusen'&&$('bk_fwdReqDate').value===day,'first round is prefilled: Forwarder Yusen, Booking Request date = today');
  ok($('bkFwdHead').textContent==='Forwarder Booking','no round number before the first booking');
  set('fwdName','');await w.saveFwd();
  ok(alerts.some(a=>/ชื่อ Forwarder/.test(a))&&saved===null,'Forwarder name is required (nothing saved)');
  fillFwd({Name:'Yusen',Carrier:'ONE',BookingNo:' ysn 12345 ',RefNo:'R-1',ConfTime:'10:30',ConfDate:''});await w.saveFwd();
  ok(alerts.some(a=>/วันที่ที่ Forwarder Confirm/.test(a))&&saved===null,'a Confirm time without a date is refused');
  fillFwd({ConfDate:day,ConfTime:'10:30',Remark:'40HC'});await w.saveFwd();
  ok(saved&&saved.fwd.length===1&&saved.fwd[0].round===1&&saved.fwd[0].bookingNo==='YSN12345'&&saved.fwd[0].forwarder==='Yusen'&&saved.fwd[0].carrier==='ONE'&&saved.fwd[0].refNo==='R-1'&&saved.fwd[0].confTime==='10:30','round 1 saved: Booking No. upper-cased without spaces, Carrier / Ref / Confirm kept');
  ok(/Forwarder Confirm แล้ว/.test($('bkFwdState').textContent)&&!w.needRebook(p),'state: Forwarder confirmed, no re-booking needed');
  ok($('bkFwdHead').textContent==='Forwarder Booking · รอบที่ 1','header shows the round');
  set('fwdBookingNo','YSN-777');await w.saveFwd();
  ok(saved.fwd.length===1&&saved.fwd[0].bookingNo==='YSN-777'&&saved.fwd[0].updAt,'saving again edits the SAME round (no new round without a Slide)');

  // ---- 2. WH FG dimension: OK, or NG = re-calculate then approve, never a loop ----
  await w.saveDim('ng');
  ok(saved.dimApproval&&saved.dimApproval.result==='ng'&&/ไม่ตรวจซ้ำ/.test($('bkDimMsg').textContent),'WH FG NG recorded: "Re-calculate → Approve, no second check"');
  await w.saveDim('ok');ok(saved.dimApproval.result==='ok'&&$('bkDimMsg').textContent==='OK · Approve','WH FG OK recorded');
  await w.saveDim('');ok(saved.dimApproval===null&&$('bk_dim').value==='','cleared -> null (removes the key through plan_delivery_update)');
  saveOk=false;const before=JSON.stringify(p.fwd);fillFwd({BookingNo:'LOST'});await w.saveFwd();
  ok(JSON.stringify(p.fwd)===before,'save failure: the plan in memory is restored');
  await w.saveDim('ng');ok(!p.dimApproval||p.dimApproval===undefined||$('bk_dim').value==='','dimension save failure: select goes back');
  saveOk=true;

  // ---- 3. Slide -> the Forwarder must be booked again ----
  await sleep(8);
  w.openBooking('F1');set('slideDate',w.shiftDay(day,2));set('slideTime','09:00');set('slideReason','Forwarder เลื่อนเรือ');await w.slideBooking();
  const sl=saved.slides[0];
  ok(sl.fwd&&sl.fwd.forwarder==='Yusen'&&sl.fwd.bookingNo==='YSN-777'&&sl.fwd.round===1,'Slide record keeps the Forwarder / Booking No. / round it slid from');
  ok(w.needRebook(p)===true,'after Slide: Forwarder must be booked again');
  ok(/ต้อง Booking Forwarder ใหม่/.test(w.delivInfo(p).label)&&/ต้อง Booking Forwarder ใหม่/.test(w.boardStatus(p).sub),'Slide chip + Delivery Board status say "book the Forwarder again"');
  w.openBooking('F1');
  ok(/ต้อง Booking Forwarder ใหม่/.test($('bkFwdState').textContent)&&$('bkFwdHead').textContent==='Forwarder Booking · รอบที่ 2','dialog: round 2 is waiting for a new booking');
  ok($('bk_fwdBookingNo').value===''&&$('bk_fwdConfDate').value===''&&$('bk_fwdName').value==='Yusen'&&$('bk_fwdCarrier').value==='ONE','round 2 form: Booking No. / Confirm empty, Forwarder + Carrier carried over');
  fillFwd({Name:'KWE',BookingNo:'KWE-1',ConfDate:w.shiftDay(day,2),ConfTime:'09:00'});await w.saveFwd();
  ok(saved.fwd.length===2&&saved.fwd[1].round===2&&saved.fwd[1].forwarder==='KWE'&&saved.fwd[0].bookingNo==='YSN-777','new round appended; round 1 untouched (Forwarder may change)');
  ok(!w.needRebook(p)&&/Forwarder Confirm แล้ว/.test($('bkFwdState').textContent),'round 2 saved: no re-booking needed any more');
  ok(/รอบที่ 1: <b>Yusen<\/b>/.test($('bkFwdHist').innerHTML)&&/รอบที่ 2: <b>KWE<\/b>/.test($('bkFwdHist').innerHTML),'history lists both rounds');

  // ---- 4. Cancel: the process ends, the Forwarder stays on the record ----
  await w.cancelBooking();   // uses bk_slideReason of the open dialog
  ok(saved.cancel&&saved.cancel.fwd&&saved.cancel.fwd.forwarder==='KWE'&&saved.cancel.fwd.bookingNo==='KWE-1','Cancel record keeps Forwarder / Booking No. (performance record)');
  w.openBooking('F1');alerts.length=0;await w.saveFwd();
  ok(alerts.some(a=>/Cancel แล้ว/.test(a))&&!w.needRebook(p),'after Cancel no new Forwarder booking round (process ended; Re-open first)');
  ok(/Forwarder KWE/.test($('bkState').textContent),'booking dialog shows the Forwarder on the Cancel line');

  // ---- 5. legacy plans (no Forwarder data) behave exactly as before ----
  const old=P('OLD',{slides:[{fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',at:'2026-01-01T00:00:00.000Z'}]});
  ok(!w.needRebook(old)&&!/Forwarder/.test(w.delivInfo(old).label)&&!/Forwarder/.test(w.boardStatus(old).sub),'plan without Forwarder data: no re-booking prompt, Slide label unchanged');

  // ---- 6. Management: performance by Forwarder + Slide / Cancel log ----
  const at=n=>'2026-0'+(1+n)+'-10T03:00:00.000Z';
  const r=(n,f,b,x)=>Object.assign({round:n,forwarder:f,carrier:'',bookingNo:b,refNo:'',reqDate:day,confDate:day,confTime:'09:00',remark:'',at:'2026-01-01T00:00:00.000Z'},x||{});
  w.plans=[
    P('M1',{fwd:[r(1,'Yusen','Y1')],booking:full(day,'00:10')}),                                                    // Yusen, delivered on time
    P('M2',{fwd:[r(1,'Yusen','Y2'),r(2,'KWE','K2',{at:'2026-02-01T00:00:00.000Z'})],slides:[{fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',reason:'เรือเต็ม',at:'2026-01-20T00:00:00.000Z',fwd:{round:1,forwarder:'Yusen',bookingNo:'Y2'}}],booking:full(w.shiftDay(day,1),'09:00')}), // slid from Yusen, KWE delivered late
    P('M3',{fwd:[r(1,'Yusen','Y3')],cancel:{reason:'ลูกค้ายกเลิก',at:'2026-03-05T05:00:00.000Z',fwd:{round:1,forwarder:'Yusen',bookingNo:'Y3'}}}),   // cancelled
    P('M4',{slides:[{fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',reason:'รถไม่มา',at:'2026-01-05T00:00:00.000Z'}]})   // legacy, no Forwarder
  ];
  w.renderMgmtPerf();
  const tb=[...d.querySelectorAll('#mgmtFwd table')],rows=[...tb[0].querySelectorAll('tbody tr')].map(tr=>[...tr.children].map(c=>c.textContent));
  const row=n=>rows.find(x=>x[0]===n)||[];
  // columns: Forwarder, Trips, Delivered, On time, Delay, Slide, Re-booking, Cancel, Outstanding, On plan %
  ok(JSON.stringify(row('Yusen').slice(1))===JSON.stringify(['2','1','1','0','1','0','1','0','50%']),'Yusen: 2 trips, 1 on time, 1 Slide (it slid M2), 1 Cancel, 50% on plan  -> '+row('Yusen').join(','));
  ok(JSON.stringify(row('KWE').slice(1))===JSON.stringify(['1','1','0','1','0','1','0','0','0%']),'KWE: took over M2 in round 2 (re-booking 1), delivered late -> '+row('KWE').join(','));
  ok(row('(ไม่ระบุ Forwarder)')[1]==='1'&&row('(ไม่ระบุ Forwarder)')[5]==='1'&&row('(ไม่ระบุ Forwarder)')[8]==='1','plans without a Forwarder: own row, their Slide still counted -> '+row('(ไม่ระบุ Forwarder)').join(','));
  const log=[...tb[1].querySelectorAll('tbody tr')].map(tr=>[...tr.children].map(c=>c.textContent));
  ok(log.length===3&&log[0][1]==='M3'&&log[0][4]==='Cancel'&&log[0][2]==='Yusen'&&log[0][3]==='Y3','Slide / Cancel log: newest first, Cancel row keeps Forwarder + Booking No. -> '+JSON.stringify(log[0]));
  ok(log.some(x=>x[1]==='M2'&&x[4]==='Slide'&&x[2]==='Yusen'&&x[3]==='Y2'&&/เรือเต็ม/.test(x[6])),'log: M2 Slide is attributed to the Forwarder it slid from (Yusen / Y2) with the reason');
  w.plans=[];w.renderMgmtPerf();ok(/ยังไม่มีข้อมูล Forwarder/.test($('mgmtFwd').textContent),'no data: friendly empty message');

  // ---- 7. access: view-only users cannot touch the Forwarder block ----
  w.plans=[P('F9')];w.clcCan=k=>false;w.openBooking('F9');
  ok($('bk_fwdBookingNo').disabled&&$('bk_dim').disabled&&d.querySelector('#bookModal button[onclick^="saveFwd"]').disabled,'without plans.slide: Forwarder fields, dimension select and Save are disabled');
  delete w.clcCan;

  // ---- 8. languages ----
  w.plans=[P('L1',{fwd:[r(1,'Yusen','Y1',{confDate:''})],slides:[{fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',reason:'x',at:'2026-06-01T00:00:00.000Z',fwd:{round:1,forwarder:'Yusen',bookingNo:'Y1'}}],dimApproval:{result:'ng',at:'2026-01-01T00:00:00.000Z'}}),P('L2',{cancel:{reason:'x',at:'2026-06-02T00:00:00.000Z'}})];
  for(const L of ['en','ja']){
    w.clcSetLang(L);await sleep(30);w.openBooking('L1');w.renderMgmtPerf();await sleep(80);
    const txt=['bkFwdHead','bkFwdState','bkFwdHist','bkDimMsg','mgmtFwd'].map(i=>$(i).textContent).join(' | ');
    ok(!TH.test(txt),L+': Forwarder block, dimension message and Forwarder Performance have no Thai left'+(TH.test(txt)?' — '+txt.match(/[^|]*[฀-๿][^|]*/)[0].slice(0,80):''));
    const stat=[...d.querySelectorAll('#bookModal option')].map(o=>o.textContent).join(' ');
    ok(!TH.test($('bookModal').querySelector('#bkFwdHead').textContent+stat.replace(/[฀-๿]+/g,m=>w.clcTr(m,L))),L+': dimension select options translated');
  }
  w.clcSetLang('th');await sleep(30);

  // ---- 9. plans.slide users (Logistics): fwd / dimApproval go through plan_delivery_update, and only when the plan has them ----
  async function scen(){
    const dm=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const x=dm.window,rpcs=[],al=[];x.alert=m=>al.push(m);x.confirm=()=>true;
    const q=()=>{const o={select(){return o},order(){return o},range(){return Promise.resolve({data:[],error:null})},eq(){return o},like(){return Promise.resolve({data:[],error:null})},maybeSingle(){return Promise.resolve({data:{role:'logistics',perms:['plans.view','plans.create','plans.slide']},error:null})},insert(){return Promise.resolve({error:null})},upsert(){return Promise.resolve({error:null})},delete(){return o},then(f){return Promise.resolve({data:[],error:null}).then(f)}};return o};
    x.supabase={createClient:()=>({from:q,rpc(n,a){rpcs.push({n,a});return Promise.resolve({data:null,error:x.__rpcErr?{message:x.__rpcErr}:null})},auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),onAuthStateChange(){},signOut:async()=>{}},channel(){const c={on(){return c},subscribe(){return c}};return c},removeChannel(){}})};
    x.eval(sbjs);await sleep(120);return {x,rpcs,al};
  }
  let S=await scen();const mk=o=>Object.assign({planId:'PTM-X',requestDate:day,deliveryTime:'09:00',destination:'D',port:'P',shipBy:'Sea',createdBy:'someone',models:[],allocations:[]},o||{});
  S.x.CLC_STATE.plans=[mk()];let pp=S.x.CLC_STATE.plans[0];pp.prep='ready';await S.x.savePlanRecord(pp);
  ok(!('fwd' in S.rpcs[0].a.p_patch)&&!('dimApproval' in S.rpcs[0].a.p_patch)&&Object.keys(S.rpcs[0].a.p_patch).length===5,'Slide / Cancel / prep of a plan WITHOUT Forwarder data: patch unchanged (works before the migration too)');
  pp.fwd=[{round:1,forwarder:'Yusen'}];pp.dimApproval={result:'ok'};await S.x.savePlanRecord(pp);
  ok(S.rpcs[1].a.p_patch.fwd[0].forwarder==='Yusen'&&S.rpcs[1].a.p_patch.dimApproval.result==='ok','plan WITH Forwarder data: fwd + dimApproval sent to plan_delivery_update');
  S.x.__rpcErr='field fwd can not be changed with plans.slide';
  ok((await S.x.savePlanRecord(pp))===false&&S.al.some(a=>/20261201_forwarder_booking\.sql/.test(a)),'migration not run yet: clear message names 20261201_forwarder_booking.sql');

  // ---- migration file ----
  const mig=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20261201_forwarder_booking.sql'),'utf8'),rb=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','20261201_forwarder_booking_rollback.sql'),'utf8');
  ok(/array\['booking','slides','cancel','prep','photoReq','fwd','dimApproval'\]/.test(mig)&&/array\['booking','slides','cancel','prep','photoReq'\];/.test(rb)&&!/dimApproval/.test(rb.replace(/^--.*$/mg,'')),'migration allows fwd + dimApproval, rollback restores the original list');
  ok(/security definer/.test(mig)&&/set search_path = ''/.test(mig)&&/revoke all on function public\.plan_delivery_update/.test(mig)&&/grant execute on function public\.plan_delivery_update\(text, jsonb\) to authenticated/.test(mig),'migration keeps security definer + empty search_path + grants');
  ok(errs.length===0,'no script errors'+(errs.length?': '+errs[0]:''));
  console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
})();
