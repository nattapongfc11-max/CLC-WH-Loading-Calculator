// v3.8: Forwarder booking (generic Forwarder, no company default) · WH FG dimension approval · Slide = Forwarder Booking Request again ·
// Cancel = process ends + Forwarder Performance record.  The Forwarder is an external company that only e-mails Logistics.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sbjs=fs.readFileSync(path.join(root,'supabase.js'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),TH=/[฀-๿]/;
const full=(date,time)=>({containerNo:'ABCD1234567',sealNo:'S1',loadingBy:'A',loadDate:date,loadTime:time,invoiceNo:'I1',driver:'D',subTruck:'T'});

(async()=>{
  // ---- 0. no company-specific assumptions anywhere in the application sources ----
  const srcs=['index.html','supabase.js','README.md','README.txt',...fs.readdirSync(path.join(root,'supabase','migrations')).map(f=>'supabase/migrations/'+f),...fs.readdirSync(path.join(root,'supabase','functions'),{recursive:true}).filter(f=>/\.(ts|js)$/.test(f)).map(f=>'supabase/functions/'+f)].filter(f=>fs.existsSync(path.join(root,f)));
  const hits=srcs.filter(f=>/yusen|FWD_DEFAULT/i.test(fs.readFileSync(path.join(root,f),'utf8')));
  ok(hits.length===0,'no hardcoded Forwarder company name / FWD_DEFAULT in '+srcs.length+' source files'+(hits.length?' — found in '+hits.join(', '):''));

  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
  const alerts=[];w.alert=m=>alerts.push(m);w.confirm=()=>true;
  let saved=null,saveOk=true;w.savePlanRecord=async p=>{if(!saveOk)return false;saved=JSON.parse(JSON.stringify(p));return true};
  await sleep(150);
  const day=w.localDay(),$=id=>d.getElementById(id),set=(k,v)=>{$('bk_'+k).value=v};
  const P=(id,extra)=>Object.assign({planId:id,requestDate:day,etd:day,deliveryTime:'23:59',destination:'X',port:'Y',shipBy:'Sea',summary:{pallets:2,gross:500,cbm:3}},extra||{});
  const fillFwd=o=>{Object.keys(o).forEach(k=>set('fwd'+k,o[k]))};

  // ---- 1. the form: generic terms, the eight Logistics Confirm Schedule fields, nothing prefilled ----
  w.plans=[P('F1')];const p=w.plans[0];const etd0=p.etd,time0=p.deliveryTime;w.openBooking('F1');
  const labels=[...d.querySelectorAll('#bookModal label')].map(l=>l.textContent.trim());
  ok(['ETD PTM Date','ETD PTM Time','Carrier Name','Booking No.','Invoice No.','Ref No.','Booking Request','Remark'].every(x=>labels.includes(x)),'Logistics Confirm Schedule fields present: ETD PTM Date / Time, Carrier Name, Booking No., Invoice No., Ref No., Booking Request, Remark');
  const heads=[...d.querySelectorAll('#bookModal .section')].map(x=>x.textContent.trim()).join(' | ');
  ok(/Forwarder Booking Request/.test(heads)&&/Logistics Confirm Schedule/.test(heads),'section headings: "Forwarder Booking Request" and "Logistics Confirm Schedule"');
  ok($('bk_fwdName').value===''&&$('dl_fwdName').children.length===0&&!/[A-Za-z]{4,} ?(Line|Logistics|Lines)/i.test($('bk_fwdName').placeholder)&&/optional/i.test($('bk_fwdName').placeholder),'Forwarder Name is NOT prefilled, no suggestions without history, placeholder says "optional"');
  ok(/optional/i.test(labels.find(x=>/Forwarder Name/.test(x))||''),'Forwarder Name label says optional');
  ok(/ยังไม่มี Forwarder Booking Request/.test($('bkFwdState').textContent)&&$('bkFwdHead').textContent==='Forwarder Booking Request','state before the first round');
  ok($('bk_fwdReqDate').value===day,'Booking Request date defaults to today (not a company default)');
  ok(/อีเมลเท่านั้น \(ไม่มี Login \/ ไม่เชื่อม API\)/.test($('bookModal').textContent),'dialog says: Forwarder replies by e-mail only, no login, no API');

  // ---- 2. saving: Forwarder name optional, nothing else required ----
  fillFwd({Name:'',Carrier:'',BookingNo:'',ConfTime:'10:30',ConfDate:''});await w.saveFwd();
  ok(alerts.some(a=>/ETD PTM Date/.test(a))&&saved===null,'ETD PTM Time without ETD PTM Date is refused');
  fillFwd({ConfTime:'',Name:''});await w.saveFwd();
  ok(saved&&saved.fwd.length===1&&saved.fwd[0].forwarder===''&&!alerts.some(a=>/ชื่อ Forwarder/.test(a)),'a round can be saved WITHOUT any Forwarder name');
  fillFwd({Name:' Forwarder A ',Carrier:'Carrier X',BookingNo:' bk 12345 ',InvoiceNo:'INV-9',RefNo:'R-1',ReqDate:day,ConfDate:day,ConfTime:'10:30',Remark:'40HC'});await w.saveFwd();
  const r1=saved.fwd[0];
  ok(saved.fwd.length===1&&r1.round===1&&r1.forwarder==='Forwarder A'&&r1.carrier==='Carrier X'&&r1.bookingNo==='BK12345'&&r1.invoiceNo==='INV-9'&&r1.refNo==='R-1'&&r1.reqDate===day&&r1.confDate===day&&r1.confTime==='10:30'&&r1.remark==='40HC','round saved with all fields (free-text name, Booking No. upper-cased without spaces, Invoice No.)');
  ok(saved.etd===etd0&&saved.deliveryTime===time0&&saved.requestDate===day,'ETD PTM Date/Time of the Logistics Confirm Schedule does NOT overwrite the plan ETD / delivery time (original date stays the KPI baseline)');
  ok(/Logistics Confirm Schedule แล้ว/.test($('bkFwdState').textContent)&&/ETD PTM/.test($('bkFwdState').textContent)&&!w.needRebook(p),'state: Logistics Confirm Schedule recorded');
  ok($('bkFwdHead').textContent==='Forwarder Booking Request · รอบที่ 1'&&/Forwarder Booking History/.test($('bkFwdHist').textContent),'header shows the round; "Forwarder Booking History" lists it');
  ok($('bk_invoiceNo').value==='INV-9','Invoice No. from the Logistics Confirm Schedule is offered in the delivery section while that one is empty');
  set('invoiceNo','MANUAL-1');w.bkFwdRender(p);ok($('bk_invoiceNo').value==='MANUAL-1','…but never overwrites an Invoice No. already typed there');
  set('fwdBookingNo','BK-777');await w.saveFwd();
  ok(saved.fwd.length===1&&saved.fwd[0].bookingNo==='BK-777'&&saved.fwd[0].updAt,'saving again edits the SAME round (no new round without a Slide)');

  // ---- 3. WH FG dimension: OK, or NG = re-calculate then approve, never a loop ----
  await w.saveDim('ng');
  ok(saved.dimApproval&&saved.dimApproval.result==='ng'&&/ไม่ตรวจซ้ำ/.test($('bkDimMsg').textContent),'WH FG NG recorded: "Re-calculate → Approve, no second check"');
  await w.saveDim('ok');ok(saved.dimApproval.result==='ok'&&$('bkDimMsg').textContent==='OK · Approve','WH FG OK recorded');
  await w.saveDim('');ok(saved.dimApproval===null&&$('bk_dim').value==='','cleared -> null (removes the key through plan_delivery_update)');
  saveOk=false;const before=JSON.stringify(p.fwd);fillFwd({BookingNo:'LOST'});await w.saveFwd();
  ok(JSON.stringify(p.fwd)===before,'save failure: the plan in memory is restored');
  saveOk=true;

  // ---- 4. Slide -> a NEW Forwarder Booking Request round ----
  await sleep(8);
  w.openBooking('F1');set('slideDate',w.shiftDay(day,2));set('slideTime','09:00');set('slideReason','schedule changed by the Forwarder');await w.slideBooking();
  const sl=saved.slides[0];
  ok(sl.fwd&&sl.fwd.forwarder==='Forwarder A'&&sl.fwd.bookingNo==='BK-777'&&sl.fwd.round===1,'Slide record keeps the Forwarder / Booking No. / round it slid from');
  ok(w.needRebook(p)===true&&/ต้องส่ง Forwarder Booking Request ใหม่/.test(w.delivInfo(p).label)&&/ต้องส่ง Forwarder Booking Request ใหม่/.test(w.boardStatus(p).sub),'after Slide: Booking list chip + Delivery Board ask for a new Forwarder Booking Request');
  w.openBooking('F1');
  ok(/ต้องส่ง Forwarder Booking Request ใหม่/.test($('bkFwdState').textContent)&&$('bkFwdHead').textContent==='Forwarder Booking Request · รอบที่ 2','dialog: round 2 waits for a new request');
  ok(['Name','Carrier','BookingNo','InvoiceNo','RefNo','ConfDate','ConfTime','Remark'].every(k=>$('bk_fwd'+k).value===''),'round 2 form is blank: nothing is carried over or assumed (round 1 stays visible in the history)');
  ok($('dl_fwdName').innerHTML.includes('Forwarder A'),'earlier names are offered as suggestions only');
  fillFwd({Name:'Forwarder B',BookingNo:'BK-2',ConfDate:w.shiftDay(day,2),ConfTime:'09:00'});await w.saveFwd();
  ok(saved.fwd.length===2&&saved.fwd[1].round===2&&saved.fwd[1].forwarder==='Forwarder B'&&saved.fwd[0].bookingNo==='BK-777'&&saved.fwd[0].forwarder==='Forwarder A','new round appended; round 1 untouched (the Forwarder may change)');
  ok(!w.needRebook(p)&&/รอบที่ 1: <b>Forwarder A<\/b>/.test($('bkFwdHist').innerHTML)&&/รอบที่ 2: <b>Forwarder B<\/b>/.test($('bkFwdHist').innerHTML),'history lists both rounds');

  // ---- 5. Cancel: the process ends, the Forwarder stays on the record ----
  await w.cancelBooking();
  ok(saved.cancel&&saved.cancel.fwd&&saved.cancel.fwd.forwarder==='Forwarder B'&&saved.cancel.fwd.bookingNo==='BK-2','Cancel record keeps Forwarder / Booking No. (Forwarder Performance)');
  w.openBooking('F1');alerts.length=0;await w.saveFwd();
  ok(alerts.some(a=>/Cancel แล้ว/.test(a)&&/Forwarder Booking Request/.test(a)),'after Cancel no new round (process ended; Re-open first)');
  ok(/Forwarder Forwarder B/.test($('bkState').textContent),'booking dialog shows the Forwarder on the Cancel line');

  // ---- 6. historical Forwarder records are preserved exactly as stored ----
  const legacy=P('LEG',{fwd:[{round:1,forwarder:'Yusen',carrier:'ONE',bookingNo:'Y-OLD',refNo:'R',reqDate:day,confDate:day,confTime:'08:00',remark:'old',at:'2026-01-01T00:00:00.000Z'}]});
  const legJson=JSON.stringify(legacy);w.plans=[legacy,P('F2',{fwd:[{round:1,forwarder:'Forwarder A'}]}),P('F3',{fwd:[{round:1,forwarder:'forwarder a'}]}),P('F4',{fwd:[{round:1,forwarder:'Forwarder B'}]})];
  w.openBooking('LEG');
  ok(JSON.stringify(legacy)===legJson,'opening / rendering a historical record does not change it');
  ok(/<b>Yusen<\/b>/.test($('bkFwdHist').innerHTML)&&/Booking No\. Y-OLD/.test($('bkFwdHist').innerHTML)&&$('bk_fwdName').value==='Yusen'&&$('bk_fwdBookingNo').value==='Y-OLD','historical name / Booking No. still shown and editable as stored (old rounds without Invoice No. are fine)');
  ok([...$('dl_fwdName').children].map(o=>o.value).join(',')==='Forwarder A,Forwarder B,Yusen','suggestions = names already in the data, most used first (historical names included, none hardcoded): '+[...$('dl_fwdName').children].map(o=>o.value).join(','));
  w.renderMgmtPerf();
  ok(JSON.stringify(legacy)===legJson&&/Yusen/.test($('mgmtFwd').textContent),'Forwarder Performance keeps the historical name as stored');

  // ---- 7. legacy plans without Forwarder data behave exactly as before ----
  const old=P('OLD',{slides:[{fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',at:'2026-01-01T00:00:00.000Z'}]});
  ok(!w.needRebook(old)&&!/Forwarder/.test(w.delivInfo(old).label)&&!/Forwarder/.test(w.boardStatus(old).sub),'plan without Forwarder data: no prompt, Slide label unchanged');

  // ---- 8. Management: Forwarder Performance + Slide / Cancel log ----
  const r=(n,f,b,x)=>Object.assign({round:n,forwarder:f,carrier:'',bookingNo:b,refNo:'',reqDate:day,confDate:day,confTime:'09:00',remark:'',at:'2026-01-01T00:00:00.000Z'},x||{});
  const slide=(f,b,at,why)=>({fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',reason:why||'x',at,fwd:{round:1,forwarder:f,bookingNo:b}});
  w.plans=[
    P('M1',{fwd:[r(1,'Forwarder A','A1')],booking:full(day,'00:10')}),                                                              // delivered on time
    P('M2',{fwd:[r(1,'Forwarder A','A2'),r(2,'Forwarder B','B2',{at:'2026-02-01T00:00:00.000Z'})],slides:[slide('Forwarder A','A2','2026-01-20T00:00:00.000Z','vessel full')],booking:full(w.shiftDay(day,1),'09:00')}),  // slid from A, B delivered late
    P('M3',{fwd:[r(1,'forwarder a','A3')],cancel:{reason:'customer cancelled',at:'2026-03-05T05:00:00.000Z',fwd:{round:1,forwarder:'forwarder a',bookingNo:'A3'}}}),   // cancelled, name typed in lower case
    P('M4',{slides:[{fromDate:day,fromTime:'23:59',toDate:w.shiftDay(day,1),toTime:'08:00',reason:'no truck',at:'2026-01-05T00:00:00.000Z'}]}),   // legacy, no Forwarder
    P('M5',{fwd:[r(1,'',''),r(2,'Forwarder B','B5')],slides:[slide('','','2026-01-25T00:00:00.000Z','no name given')]})                // round 1 had no name: that Slide is "no name", not Forwarder B
  ];
  w.renderMgmtPerf();
  const tb=[...d.querySelectorAll('#mgmtFwd table')],rows=[...tb[0].querySelectorAll('tbody tr')].map(tr=>[...tr.children].map(c=>c.textContent));
  const row=n=>rows.find(x=>x[0]===n)||[],NONE='(ไม่ระบุชื่อ Forwarder)';
  // columns: Forwarder, Trips, Delivered, On time, Delay, Slide, Re-booking, Cancel, Outstanding, On plan %
  ok(JSON.stringify(row('Forwarder A').slice(1))===JSON.stringify(['2','1','1','0','1','0','1','0','50%']),'Forwarder A (M1 + M3 typed as "forwarder a" -> ONE row, case-insensitive): 2 trips, 1 on time, 1 Slide, 1 Cancel -> '+row('Forwarder A').join(','));
  ok(JSON.stringify(row('Forwarder B').slice(1))===JSON.stringify(['2','1','0','2','0','2','0','1','0%']),'Forwarder B: took over M2 and M5 in a later round (re-booking 2); M2 delivered late, M5 slid and still open -> '+row('Forwarder B').join(','));
  ok(row(NONE)[1]==='1'&&row(NONE)[5]==='2'&&rows.filter(x=>x[0]!=='Total').length===3,'plans / Slides without a Forwarder name: own row "(no Forwarder name)" — M4 (1 trip) and the 2 Slides that carry no name (M4, M5 round 1) -> '+row(NONE).join(','));
  const log=[...tb[1].querySelectorAll('tbody tr')].map(tr=>[...tr.children].map(c=>c.textContent));
  ok(log.length===4&&log[0][1]==='M3'&&log[0][4]==='Cancel'&&log[0][2]==='forwarder a'&&log[0][3]==='A3','Slide / Cancel log: newest first, the Cancel row keeps Forwarder + Booking No. as typed -> '+JSON.stringify(log[0]));
  ok(log.some(x=>x[1]==='M2'&&x[4]==='Slide'&&x[2]==='Forwarder A'&&x[3]==='A2'&&/vessel full/.test(x[6]))&&log.some(x=>x[1]==='M5'&&x[2]===NONE),'log: each Slide is attributed to the Forwarder booked in the round that slid (or "no name")');
  w.plans=[];w.renderMgmtPerf();ok(/ยังไม่มีข้อมูล Forwarder/.test($('mgmtFwd').textContent),'no data: friendly empty message');

  // ---- 9. the Forwarder is NOT a CLC user: no Forwarder role / login / API ----
  ok([...d.querySelectorAll('select option')].every(o=>!/forwarder/i.test(o.value))&&!/role\s*=\s*any[^;]*forwarder/i.test(fs.readdirSync(path.join(root,'supabase','migrations')).map(f=>fs.readFileSync(path.join(root,'supabase','migrations',f),'utf8')).join('\n')),'no "forwarder" role in the Users page or in the database role list');
  ok(!/forwarder[a-z]*\s*(api|login|webhook)/i.test(sbjs.replace(/\/\/.*$/mg,''))&&!/fetch\([^)]*forwarder/i.test(html),'no Forwarder API / login code');

  // ---- 10. access: view-only users cannot touch the Forwarder block ----
  w.plans=[P('F9')];w.clcCan=k=>false;w.openBooking('F9');
  ok($('bk_fwdBookingNo').disabled&&$('bk_fwdInvoiceNo').disabled&&$('bk_dim').disabled&&d.querySelector('#bookModal button[onclick^="saveFwd"]').disabled,'without plans.slide: Forwarder fields, dimension select and Save are disabled');
  delete w.clcCan;

  // ---- 11. languages ----
  w.plans=[P('L1',{fwd:[r(1,'Forwarder A','A1',{confDate:''})],slides:[slide('Forwarder A','A1','2026-06-01T00:00:00.000Z')],dimApproval:{result:'ng',at:'2026-01-01T00:00:00.000Z'}}),P('L2',{cancel:{reason:'x',at:'2026-06-02T00:00:00.000Z'}})];
  for(const L of ['en','ja']){
    w.clcSetLang(L);await sleep(30);w.openBooking('L1');w.renderMgmtPerf();await sleep(80);
    const txt=['bkFwdHead','bkFwdState','bkFwdHist','bkDimMsg','mgmtFwd'].map(i=>$(i).textContent).join(' | ');
    ok(!TH.test(txt),L+': Forwarder block, history, dimension message and Forwarder Performance have no Thai left'+(TH.test(txt)?' — '+txt.match(/[^|]*[฀-๿][^|]*/)[0].slice(0,80):''));
    const modalTxt=[...$('bookModal').querySelectorAll('.section,.sub,label')].map(e=>e.textContent).join(' ');
    ok(!/อีเมลเท่านั้น/.test(modalTxt),L+': "e-mail only, no login / API" hint translated');
  }
  w.clcSetLang('th');await sleep(30);

  // ---- 12. plans.slide users (Logistics): fwd / dimApproval go through plan_delivery_update, only when the plan has them ----
  async function scen(){
    const dm=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const x=dm.window,rpcs=[],al=[];x.alert=m=>al.push(m);x.confirm=()=>true;
    const q=()=>{const o={select(){return o},order(){return o},range(){return Promise.resolve({data:[],error:null})},eq(){return o},like(){return Promise.resolve({data:[],error:null})},maybeSingle(){return Promise.resolve({data:{role:'logistics',perms:['plans.view','plans.create','plans.slide']},error:null})},insert(){return Promise.resolve({error:null})},upsert(){return Promise.resolve({error:null})},delete(){return o},then(f){return Promise.resolve({data:[],error:null}).then(f)}};return o};
    x.supabase={createClient:()=>({from:q,rpc(n,a){rpcs.push({n,a});return Promise.resolve({data:null,error:x.__rpcErr?{message:x.__rpcErr}:null})},auth:{getSession:async()=>({data:{session:{user:{id:'u1'}}}}),onAuthStateChange(){},signOut:async()=>{}},channel(){const c={on(){return c},subscribe(){return c}};return c},removeChannel(){}})};
    x.eval(sbjs);await sleep(120);return {x,rpcs,al};
  }
  let S=await scen();const mk=o=>Object.assign({planId:'PTM-X',requestDate:day,deliveryTime:'09:00',destination:'D',port:'P',shipBy:'Sea',createdBy:'someone',models:[],allocations:[]},o||{});
  S.x.CLC_STATE.plans=[mk()];let pp=S.x.CLC_STATE.plans[0];pp.prep='ready';await S.x.savePlanRecord(pp);
  ok(!('fwd' in S.rpcs[0].a.p_patch)&&!('dimApproval' in S.rpcs[0].a.p_patch)&&Object.keys(S.rpcs[0].a.p_patch).length===5,'Slide / Cancel / prep of a plan WITHOUT Forwarder data: patch unchanged (works before the migration too)');
  pp.fwd=[{round:1,forwarder:'Forwarder A'}];pp.dimApproval={result:'ok'};await S.x.savePlanRecord(pp);
  ok(S.rpcs[1].a.p_patch.fwd[0].forwarder==='Forwarder A'&&S.rpcs[1].a.p_patch.dimApproval.result==='ok','plan WITH Forwarder data: fwd + dimApproval sent to plan_delivery_update');
  S.x.__rpcErr='field fwd can not be changed with plans.slide';
  ok((await S.x.savePlanRecord(pp))===false&&S.al.some(a=>/20261201_forwarder_booking\.sql/.test(a)),'migration not run yet: clear message names 20261201_forwarder_booking.sql');

  // ---- migration file ----
  const mig=fs.readFileSync(path.join(root,'supabase','migrations','20261201_forwarder_booking.sql'),'utf8'),rb=fs.readFileSync(path.join(root,'supabase','migrations','20261201_forwarder_booking_rollback.sql'),'utf8');
  ok(/array\['booking','slides','cancel','prep','photoReq','fwd','dimApproval'\]/.test(mig)&&/array\['booking','slides','cancel','prep','photoReq'\];/.test(rb)&&!/dimApproval/.test(rb.replace(/^--.*$/mg,'')),'migration allows fwd + dimApproval, rollback restores the original list');
  ok(/security definer/.test(mig)&&/set search_path = ''/.test(mig)&&/revoke all on function public\.plan_delivery_update/.test(mig)&&/grant execute on function public\.plan_delivery_update\(text, jsonb\) to authenticated/.test(mig),'migration keeps security definer + empty search_path + grants');
  ok(errs.length===0,'no script errors'+(errs.length?': '+errs[0]:''));
  console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
})();
