// v3.11 · status notifications: event detection, role defaults, switches, clock events, flood control, system notifications, bell panel, languages,
// and the wiring in supabase.js (realtime refresh, own changes, sign-out).  Run: node tests/notify.test.js
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),sbjs=fs.readFileSync(path.join(root,'supabase.js'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const tick=(ms=30)=>new Promise(r=>setTimeout(r,ms));
const TH=/[฀-๿]/;
const bkk=ms=>{const d=new Date(Date.now()+ms+7*3600e3);return {day:d.toISOString().slice(0,10),time:d.toISOString().slice(11,16)}}; // Bangkok date + time, ms from now
const FAR=bkk(30*864e5).day;
const mk=(id,x)=>Object.assign({planId:id,destination:'Hamburg',etd:FAR,deliveryTime:'10:00',requestDate:FAR,createdBy:'maker',updatedBy:'other',slides:[]},x||{});
const clone=o=>JSON.parse(JSON.stringify(o));
const BK={containerNo:'C1',sealNo:'S1',loadingBy:'WH',loadDate:bkk(0).day,loadTime:'08:00',invoiceNo:'I1',driver:'D',subTruck:'T'};

function open(o={}){
  const log={os:[],ask:0,badge:[]};
  const reg={showNotification(t,opt){log.os.push({t,opt});return Promise.resolve()},scope:'https://clc.test/',addEventListener(){},update(){return Promise.resolve()}};
  const sw={controller:{},addEventListener(){},register(){return Promise.resolve(reg)},getRegistration(){return Promise.resolve(reg)}};
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/',beforeParse(win){
    win.alert=()=>{};win.scrollTo=()=>{};
    Object.defineProperty(win.navigator,'serviceWorker',{value:sw,configurable:true});
    if(o.perm){const N=function(t,opt){log.os.push({t,opt,ctor:true})};N.permission=o.perm;N.requestPermission=async()=>{log.ask++;N.permission=o.grant||'granted';return N.permission};win.Notification=N}
    win.navigator.setAppBadge=n=>{log.badge.push(n);return Promise.resolve()};win.navigator.clearAppBadge=()=>{log.badge.push(0);return Promise.resolve()};
  }});
  const w=dom.window,d=w.document;let hidden=false,focus=true;
  Object.defineProperty(d,'hidden',{get:()=>hidden,configurable:true});d.hasFocus=()=>focus;
  return {w,d,log,NS:()=>w.eval('NS'),away(v){hidden=v;focus=!v},toast:()=>{const t=d.getElementById('clcToast');return t&&t.classList.contains('show')?t.textContent:''},
    start(uid,role){w.clcNotifyStart(uid||'me',role===undefined?'admin':role)},
    diff(a,b){w.CLC_STATE.plans=b;w.clcNotifyDiff(a,b)},
    kinds(){return this.NS().feed.map(f=>f.k)},clearToast(){const t=d.getElementById('clcToast');if(t)t.classList.remove('show')}};
}
function thaiLeft(root_){const out=[];const wk=root_.ownerDocument.createTreeWalker(root_,4);let n;while((n=wk.nextNode())){if(TH.test(n.data))out.push(n.data.trim().slice(0,60))}return out}
const $=(S,id)=>S.d.getElementById(id);

(async()=>{
  // ------------------------------------------------------------------ 1. baseline, then one event per kind (admin = every switch on)
  let S=open();const bell=()=>$(S,'bellBtn').style.display!=='none';
  ok(!bell(),'before sign-in the bell is hidden');
  S.start('me','admin');ok(bell(),'after sign-in the bell is shown');
  const base=[mk('P1'),mk('P2'),mk('P3')];
  S.diff([],base);
  ok(S.NS().feed.length===0&&S.toast()==='','first load = baseline: nothing is announced and nothing is listed');
  const one=(mut,pid='P1')=>{const nx=clone(base);const p=nx.find(x=>x.planId===pid);mut(p);return nx};
  const check=(name,mut,kinds,re)=>{S.NS().feed.length=0;S.clearToast();S.diff(base,one(mut));const k=S.kinds();ok(JSON.stringify(k.slice().sort())===JSON.stringify(kinds.slice().sort())&&(!re||re.test(S.NS().feed.map(f=>f.title+' '+f.body).join(' | '))),name+' → '+kinds.join('+')+(re?'':''))};
  check('another user cancels a plan',p=>{p.cancel={reason:'customer request'}},['cancel'],/ยกเลิกแผนจัดส่ง.*P1 · customer request/);
  check('another user slides a plan',p=>{p.slides=[{fromDate:FAR,fromTime:'10:00',toDate:'2099-01-05',toTime:'09:00',reason:'rain',at:'2026-12-01T01:00:00Z'}]},['slide'],/เลื่อนวันส่ง.*P1 · 05\/01\/2099 09:00 · rain/);
  check('a Slide that waits for the Forwarder',p=>{p.slides=[{fromDate:FAR,fromTime:'10:00',reason:'x',at:'2026-12-01T01:00:00Z'}]},['slide'],/รอวันใหม่จาก Forwarder/);
  { // pending slide gets its date later: same count, new date
    const pend=one(p=>{p.slides=[{fromDate:FAR,fromTime:'10:00',reason:'x',at:'2026-12-01T01:00:00Z'}]});const done=clone(pend);done[0].slides[0].toDate='2099-02-02';done[0].slides[0].toTime='11:00';
    S.NS().feed.length=0;S.diff(pend,done);ok(S.kinds().join()==='slide'&&/02\/02\/2099 11:00/.test(S.NS().feed[0].body),'a Slide that gets its new date later → slide (with the date)');
    S.NS().feed.length=0;S.diff(pend,clone(pend));ok(S.kinds().length===0,'the same data again → nothing')}
  check('booking completed (Delivered Complete)',p=>{p.booking=BK},['delivered'],/ส่งสำเร็จ/);
  check('booking completed late',p=>{p.etd=bkk(-3*864e5).day;p.booking=BK},['delivered'],/ส่งสำเร็จ · ส่งช้า.*Delay/);
  check('WH marks the goods ready',p=>{p.prep='ready'},['prep'],/จัดเตรียมชิ้นงานแล้ว/);
  check('WH marks the goods short',p=>{p.prep='short'},['prep'],/ชิ้นงานไม่พอ/);
  check('WH FG confirms Dimension OK',p=>{p.dimApproval={result:'ok',at:'x'}},['dim'],/ยืนยัน Dimension แล้ว.*Dimension OK/);
  check('WH FG: NG → Approved',p=>{p.dimApproval={result:'ng'}},['dim'],/Dimension NG/);
  check('Logistics confirms a Schedule round',p=>{p.fwd=[{at:'2026-12-01T00:00:00Z',carrier:'DHL',confDate:'2099-03-03',confTime:'10:30',bookingNo:'B1'}]},['fwd'],/Forwarder ยืนยัน Schedule.*ETD PTM 03\/03\/2099 10:30/);
  { const withFwd=clone(base);withFwd[0].fwd=[{at:'2026-11-30T00:00:00Z',carrier:'DHL',confDate:'2099-03-03',confTime:'10:30'}];
    const nx=clone(withFwd);nx[0].slides=[{fromDate:'2099-03-03',fromTime:'10:30',reason:'x',at:'2026-12-01T00:00:00Z'}];
    S.NS().feed.length=0;S.diff(withFwd,nx);ok(S.kinds().sort().join()==='rebook,slide','a Slide after the Schedule was confirmed → slide + "ต้องยืนยัน Schedule ใหม่"')}
  S.NS().feed.length=0;S.diff(base,[...base,mk('P9',{destination:'Osaka'})]);ok(S.kinds().join()==='new'&&/P9 · Osaka/.test(S.NS().feed[0].body),'a plan that did not exist before → new');
  S.NS().feed.length=0;S.diff(base,base.slice(1));ok(S.kinds().length===0,'a plan that disappeared (deleted) → no notification');
  S.NS().feed.length=0;S.diff(base,one(p=>{p.remark='typo fixed';p.destination='Kobe'}));ok(S.kinds().length===0,'a change that is not a status (destination / remark) → nothing');
  S.NS().feed.length=0;S.diff(base,one(p=>{p.cancel={reason:'mine'};p.updatedBy='me'}));ok(S.kinds().length===0,'my own change (updatedBy = me), also when it comes back through realtime → nothing');
  S.NS().feed.length=0;S.diff(base,one(p=>{p.cancel={reason:'x'}},'P2').map(p=>p.planId==='P1'?Object.assign(p,{updatedBy:'me',prep:'ready'}):p));ok(S.kinds().join()==='cancel','my change on one plan does not hide another user\'s change on a different plan');
  S.NS().feed.length=0;S.diff(base,one(p=>{p.prep='ready';p.dimApproval={result:'ok'};p.booking=BK}));ok(S.kinds().sort().join()==='delivered,dim,prep','several things changed on one plan → one item for each');

  // ------------------------------------------------------------------ 2. toast vs. system notification, flood control
  S=open({perm:'granted'});S.start('me','admin');S.NS().prefs.os=true;
  S.diff([],base);S.clearToast();S.diff(base,one(p=>{p.cancel={reason:'r'}}));
  ok(/ยกเลิกแผนจัดส่ง/.test(S.toast())&&S.log.os.length===0,'app in front: a toast, no system notification (no duplicates)');
  S.clearToast();S.away(true);S.diff(base,one(p=>{p.cancel={reason:'r'}},'P2'));await tick();
  ok(S.toast()===''&&S.log.os.length===1&&/ยกเลิกแผนจัดส่ง/.test(S.log.os[0].t)&&S.log.os[0].opt.data.page==='booking'&&/icon-192/.test(S.log.os[0].opt.icon),'app in the background + switch on: ONE system notification through the service worker, it carries the page to open');
  S.NS().prefs.os=false;S.log.os.length=0;S.diff(base,one(p=>{p.cancel={reason:'r'}},'P3'));await tick();ok(S.log.os.length===0,'system notifications switched off → none');
  S=open({perm:'denied'});S.start('me','admin');S.NS().prefs.os=true;S.away(true);S.diff([],base);S.diff(base,one(p=>{p.cancel={reason:'r'}}));await tick();ok(S.log.os.length===0&&S.kinds().length===1,'permission denied in the browser → no system notification, the list still fills');
  S=open({perm:'granted'});S.start('me','admin');S.NS().prefs.os=true;S.away(true);
  const six=Array.from({length:6},(_,i)=>mk('F'+i));S.diff([],six);S.diff(six,six.map(p=>Object.assign(clone(p),{cancel:{reason:'r'}})));await tick();
  ok(S.NS().feed.length===6&&S.log.os.length===1&&/มีอัปเดตสถานะใหม่/.test(S.log.os[0].t)&&/6 รายการ/.test(S.log.os[0].opt.body),'6 changes at once: all are listed, but only ONE summary notification is raised');
  S=open();S.start('me','admin');S.diff([],six);S.diff(six,six.map(p=>Object.assign(clone(p),{prep:'ready'})));ok(/มีอัปเดตสถานะใหม่/.test(S.toast())&&S.NS().feed.length===6,'6 changes at once in front: one summary toast');
  S=open();S.start('me','admin');S.diff([],six);S.diff(six,six.slice(0,3).map(p=>Object.assign(clone(p),{prep:'ready'})).concat(six.slice(3)));ok(/\(\+2\)/.test(S.toast()),'3 changes: the toast shows the first and "(+2)"');
  // without Notification support at all (iOS Safari tab, old browsers) nothing breaks
  S=open();S.start('me','admin');S.NS().prefs.os=true;S.away(true);S.diff([],base);S.diff(base,one(p=>{p.cancel={reason:'r'}}));ok(S.NS().feed.length===1&&S.log.os.length===0,'browser without the Notification API: no error, the list still fills');

  // ------------------------------------------------------------------ 3. role defaults, switches, persistence, reset, per-user isolation
  const DEF={admin:'new slide cancel delivered prep dim fwd rebook soon delay',logistics:'slide cancel delivered prep dim rebook soon delay',warehouse:'new slide cancel fwd soon delay',viewer:'slide cancel delivered delay'};
  for(const r of Object.keys(DEF)){const T=open();T.start('me',r);ok(T.w.eval('NOTIFY_EVENTS.filter(e=>nsOn(e.k)).map(e=>e.k).join(" ")')===DEF[r],'default switches for '+r+': '+DEF[r])}
  { const T=open();T.start('me','');ok(T.w.eval('NOTIFY_EVENTS.every(e=>nsOn(e.k))'),'no role known → every switch on')}
  S=open();S.start('me','warehouse');S.diff([],base);
  S.diff(base,one(p=>{p.dimApproval={result:'ok'}}));ok(S.kinds().length===0,'warehouse: "Dimension" is off by default → no item');
  S.NS().feed.length=0;S.diff(base,one(p=>{p.cancel={reason:'r'}}));ok(S.kinds().join()==='cancel','warehouse: "cancel" is on by default');
  // switches in the panel
  $(S,'bellBtn').click();$(S,'npSet').click();
  const cb=k=>S.d.querySelector('#npBody input[data-ev="'+k+'"]');
  ok(S.d.querySelectorAll('#npBody input[data-ev]').length===10&&cb('cancel').checked&&!cb('dim').checked,'settings view: one switch per event kind, showing the role defaults');
  cb('dim').checked=true;cb('dim').dispatchEvent(new S.w.Event('change',{bubbles:true}));cb('cancel').checked=false;cb('cancel').dispatchEvent(new S.w.Event('change',{bubbles:true}));
  S.NS().feed.length=0;S.diff(base,one(p=>{p.dimApproval={result:'ok'};p.cancel={reason:'r'}}));ok(S.kinds().join()==='dim','after switching "dim" on and "cancel" off only dim is raised');
  S.w.clcNotifyStop();S.start('me','warehouse');ok(S.NS().prefs.on.dim===true&&S.NS().prefs.on.cancel===false&&S.NS().feed.length===1,'switches and the list survive sign-out / reload (kept per user on this device)');
  S.start('someone-else','warehouse');ok(S.NS().feed.length===0&&S.NS().prefs.on.dim===undefined,'another user on the same device starts with an empty list and role defaults');
  S.start('me','logistics');ok(S.NS().feed.length===1&&S.NS().prefs.on.dim===true,'...and the first user gets their own list and switches back');
  $(S,'bellBtn').click();$(S,'npSet').click();S.d.querySelector('[data-np="reset"]').click();ok(Object.keys(S.NS().prefs.on).length===0&&S.w.eval('nsOn("cancel")')===true&&S.w.eval('nsOn("new")')===false,'"คืนค่าเริ่มต้นตามบทบาท" removes every override (logistics defaults apply)');
  ok(JSON.parse(S.w.localStorage.getItem('clc.notify.v1.me')).prefs.on.cancel===undefined,'...and the reset is saved');
  // soon-minutes select
  $(S,'bellBtn').click();$(S,'npSet').click();const sel=$(S,'npSoon');ok([...sel.options].map(o=>o.value).join()==='30,60,120,240'&&sel.value==='120','"remind before delivery": 30 / 60 / 120 / 240 minutes, default 120');
  sel.value='30';sel.dispatchEvent(new S.w.Event('change',{bubbles:true}));ok(S.NS().prefs.soon===30,'...the choice is stored');

  // ------------------------------------------------------------------ 4. clock events: soon / delay
  S=open();S.start('me','admin');
  const t1=bkk(60*60000),tPast=bkk(-30*60000),tOld=bkk(-3*864e5);
  const clock=[mk('SOON',{etd:t1.day,deliveryTime:t1.time}),mk('LATE',{etd:tPast.day,deliveryTime:tPast.time}),mk('OLD',{etd:tOld.day,deliveryTime:'10:00'}),mk('DONE',{etd:tPast.day,deliveryTime:tPast.time,booking:BK}),mk('CANC',{etd:tPast.day,deliveryTime:tPast.time,cancel:{reason:'x'}}),
    mk('PEND',{etd:tPast.day,deliveryTime:tPast.time,slides:[{fromDate:tPast.day,fromTime:tPast.time,reason:'x',at:'2026-12-01T00:00:00Z'}]}),mk('NOTIME',{etd:t1.day,deliveryTime:''}),mk('FAR')];
  S.diff([],clock);
  const byPlan=()=>S.NS().feed.map(f=>f.plan+':'+f.k).sort().join();
  ok(byPlan()==='LATE:delay,SOON:soon','first load: only what is due NOW is listed — soon (within 2 h) and delay (≤ 24 h late); old, delivered, cancelled, waiting-for-date, date-only and far plans are not');
  ok(S.toast()===''&&S.log.os.length===0,'first load lists them silently (no pop-up)');
  ok(/เหลืออีก 5\dm|เหลืออีก 1h 0m/.test(S.NS().feed.find(f=>f.k==='soon').body)&&/ค้างส่ง 3\dm/.test(S.NS().feed.find(f=>f.k==='delay').body),'texts say how long is left / overdue');
  S.w.eval('nsTick')();ok(S.NS().feed.length===2,'the same plan + schedule is announced once, not every minute');
  const later=new S.w.Date(Date.now()+2*3600e3);const lateItems=S.w.eval('nsCollectTime')(later);ok(lateItems.length>=1&&lateItems.some(i=>i.plan==='SOON'&&i.k==='delay'),'one hour after the schedule SOON becomes a "delay" (its own alert)');
  S.diff(clock,clock.concat([mk('LATE2',{etd:tPast.day,deliveryTime:tPast.time})]));ok(S.NS().feed.some(f=>f.plan==='LATE2'&&f.k==='delay')&&S.NS().feed.some(f=>f.plan==='LATE2'&&f.k==='new')&&S.toast()!=='','live: a new plan that is already late → new + delay, with a toast');
  { // a Slide gives a new schedule -> a new alert
    const nx=clone(clock);nx[0].slides=[{fromDate:t1.day,fromTime:t1.time,toDate:tPast.day,toTime:tPast.time,reason:'x',at:'2026-12-01T00:00:00Z'}];nx[0].updatedBy='me';
    const n0=S.NS().feed.length;S.diff(clock,nx);ok(S.NS().feed.length===n0+1&&S.NS().feed[0].plan==='SOON'&&S.NS().feed[0].k==='delay','after a Slide to a time in the past the new schedule is alerted as delay')}
  { // a plan with a date but no time counts as 23:59: it must not raise "soon" (nobody knows the real time) — checked at 23:00 on its day
    const T=open();T.start('me','admin');T.diff([],[mk('NT',{etd:FAR,deliveryTime:''}),mk('WT',{etd:FAR,deliveryTime:'23:59'})]);
    const items=T.w.eval('nsCollectTime')(new T.w.Date(FAR+'T23:00:00+07:00'));
    ok(items.map(i=>i.plan+':'+i.k).join()==='WT:soon','date-only plan: no "soon"; the same plan with an explicit 23:59 does raise it')}
  S=open();S.start('me','admin');S.NS().prefs.soon=30;S.diff([],[mk('S60',{etd:t1.day,deliveryTime:t1.time})]);ok(S.NS().feed.length===0,'"remind 30 minutes before": a trip 60 minutes away is not alerted yet');
  S.NS().prefs.soon=240;S.w.eval('nsTick')();ok(S.NS().feed.length===1&&S.NS().feed[0].k==='soon','...with 240 minutes it is');
  S=open();S.start('me','admin');S.NS().prefs.on.delay=false;S.diff([],[mk('L',{etd:tPast.day,deliveryTime:tPast.time})]);const seenKeys=Object.keys(S.NS().seen).length;
  ok(S.NS().feed.length===0&&seenKeys===1,'a switched-off clock event is not shown but is remembered as seen');
  S.NS().prefs.on.delay=true;S.w.eval('nsTick')();ok(S.NS().feed.length===0,'...so switching it on later does not flood the list with old alerts');
  S.NS().seen['x|P|old']=Date.now()-20*864e5;S.w.eval('nsCollectTime')(new S.w.Date());ok(!('x|P|old' in S.NS().seen),'"seen" markers older than 14 days are removed');

  // ------------------------------------------------------------------ 5. bell + panel
  S=open();S.start('me','admin');S.diff([],base);
  S.diff(base,one(p=>{p.cancel={reason:'a'}},'P1'));S.diff(one(p=>{p.cancel={reason:'a'}},'P1'),one(p=>{p.cancel={reason:'a'}},'P1').map(p=>p.planId==='P2'?Object.assign(p,{prep:'ready'}):p));
  ok($(S,'bellCount').textContent==='2'&&$(S,'bellCount').style.display!=='none'&&/^\(2\) CLC/.test(S.d.title)&&S.log.badge[S.log.badge.length-1]===2,'badge: 2 unread on the bell, in the tab title "(2) CLC…" and on the app icon (setAppBadge)');
  ok($(S,'notifyPanel').hidden,'panel closed by default');$(S,'bellBtn').click();
  ok(!$(S,'notifyPanel').hidden&&$(S,'bellBtn').getAttribute('aria-expanded')==='true'&&S.d.querySelectorAll('.npitem').length===2&&S.d.querySelectorAll('.npitem.unread').length===2,'bell opens the panel with the 2 items (newest first), unread highlighted');
  ok(/สถานะจัดเตรียมชิ้นงาน/.test(S.d.querySelector('.npitem').textContent)&&/\d\d\/\d\d\/\d{4} \d\d:\d\d/.test(S.d.querySelector('.npitem small').textContent),'newest first, with date and time');
  S.d.querySelectorAll('.npitem')[1].click();
  ok($(S,'notifyPanel').hidden&&$(S,'bellCount').textContent==='1'&&$(S,'booking').classList.contains('active'),'clicking an item marks it read, closes the panel and opens the related page (Booking)');
  $(S,'bellBtn').click();S.d.dispatchEvent(new S.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));ok($(S,'notifyPanel').hidden,'Escape closes the panel');
  $(S,'bellBtn').click();S.d.body.click();ok($(S,'notifyPanel').hidden,'a click outside closes the panel');
  $(S,'bellBtn').click();S.d.querySelector('[data-np="readall"]').click();ok($(S,'bellCount').style.display==='none'&&!/^\(/.test(S.d.title)&&S.d.querySelectorAll('.npitem.unread').length===0,'"อ่านทั้งหมด": badge and title prefix disappear');
  S.d.querySelector('[data-np="clear"]').click();ok(S.d.querySelectorAll('.npitem').length===0&&/ยังไม่มีการแจ้งเตือน/.test($(S,'npBody').textContent)&&S.NS().feed.length===0,'"ล้างรายการ" empties the list and shows the empty message');
  ok(JSON.parse(S.w.localStorage.getItem('clc.notify.v1.me')).feed.length===0,'...and that is saved');
  $(S,'npSet').click();ok(/ตั้งค่าการแจ้งเตือน/.test($(S,'npTitle').textContent)&&$(S,'npSet').textContent==='←','⚙ opens the settings, then becomes a back arrow');$(S,'npSet').click();ok(/การแจ้งเตือน/.test($(S,'npTitle').textContent)&&$(S,'npSet').textContent==='⚙','back arrow returns to the list');
  S.w.clcNotifyStop();ok(!bell()&&$(S,'notifyPanel').hidden&&$(S,'bellCount').style.display==='none','sign-out: bell, panel and badge are gone');
  // feed capped
  S=open();S.start('me','admin');S.diff([],[mk('Z')]);for(let i=0;i<70;i++){const a=[mk('Z',{prep:i%2?'ready':'short'})],b=[mk('Z',{prep:i%2?'short':'ready'})];S.diff(a,b)}ok(S.NS().feed.length===60,'the list keeps the latest 60 items');
  // hostile data
  S=open();S.start('me','admin');const EVIL='P1"><img src=x onerror="window.__x=1"><b data-xss>';
  S.diff([],[mk('Q')]);S.diff([mk('Q')],[mk('Q',{cancel:{reason:EVIL}}),mk(EVIL,{destination:EVIL})]);$(S,'bellBtn').click();
  ok(S.d.querySelectorAll('#npBody img,#npBody [data-xss]').length===0&&!S.w.__x&&/onerror/.test($(S,'npBody').textContent),'plan id / destination / reason are shown as text — no element can be injected through the list');
  S.NS().feed.push({id:'a"><img data-xss>',k:'<b>',t:1,title:'<img data-xss>',body:'<script>window.__x=2</script>',page:'javascript:window.__x=3',read:false});S.w.eval('nsRender')();
  S.d.querySelector('.npitem:last-child').click();ok(!S.w.__x&&S.d.querySelectorAll('[data-xss]').length===0,'a tampered localStorage item is rendered inert and its page value is rejected');
  S.w.localStorage.setItem('clc.notify.v1.zed','{"feed":"nope","prefs":{"on":{"cancel":"yes","slide":false},"soon":99,"os":"1"},"seen":[1]}');S.w.clcNotifyStop();S.start('zed','admin');
  ok(S.NS().feed.length===0&&S.NS().prefs.soon===120&&S.NS().prefs.os===false&&S.NS().prefs.on.slide===false&&!('cancel' in S.NS().prefs.on)&&!Array.isArray(S.NS().seen),'corrupt saved settings fall back to safe values');

  // ------------------------------------------------------------------ 6. system-notification switch
  S=open({perm:'default',grant:'granted'});S.start('me','admin');$(S,'bellBtn').click();$(S,'npSet').click();
  ok(/ยังไม่เปิดใช้งาน/.test($(S,'npOsState').textContent),'settings: "not turned on" until the user asks');
  $(S,'npOs').checked=true;$(S,'npOs').dispatchEvent(new S.w.Event('change',{bubbles:true}));await tick();
  ok(S.log.ask===1&&S.NS().prefs.os===true&&$(S,'npOs').checked&&/เปิดใช้งานอยู่/.test($(S,'npOsState').textContent),'switching on asks the browser for permission (once, from the click) and turns on when granted');
  S.d.querySelector('[data-np="test"]').click();await tick();ok(/ทดสอบการแจ้งเตือน/.test(S.toast())&&S.log.os.length===1&&/ทดสอบการแจ้งเตือน/.test(S.log.os[0].t),'"ส่งการแจ้งเตือนทดสอบ": toast + a real system notification');
  $(S,'npOs').checked=false;$(S,'npOs').dispatchEvent(new S.w.Event('change',{bubbles:true}));ok(S.NS().prefs.os===false,'switching off');
  S=open({perm:'default',grant:'denied'});S.start('me','admin');$(S,'bellBtn').click();$(S,'npSet').click();$(S,'npOs').checked=true;$(S,'npOs').dispatchEvent(new S.w.Event('change',{bubbles:true}));await tick();
  ok(S.NS().prefs.os===false&&!$(S,'npOs').checked&&/บล็อก/.test($(S,'npOsState').textContent),'permission refused: stays off and explains how to allow it');
  S=open({perm:'denied'});S.start('me','admin');$(S,'bellBtn').click();$(S,'npSet').click();ok(/บล็อก/.test($(S,'npOsState').textContent),'permission already blocked: explained');
  S=open();S.start('me','admin');$(S,'bellBtn').click();$(S,'npSet').click();$(S,'npOs').checked=true;$(S,'npOs').dispatchEvent(new S.w.Event('change',{bubbles:true}));await tick();ok(S.NS().prefs.os===false&&/ไม่รองรับ/.test($(S,'npOsState').textContent),'no Notification API: cannot be switched on, says so');

  // ------------------------------------------------------------------ 7. languages
  S=open({perm:'granted'});S.start('me','admin');S.NS().prefs.os=true;S.diff([],base);
  for(const [lg,rx] of [['en',/Delivery plan cancelled/],['ja',/配送計画キャンセル/]]){
    S.w.clcSetLang(lg);await tick(30);S.NS().feed.length=0;S.away(false);S.diff(base,one(p=>{p.cancel={reason:'rain'}}));await tick(30);
    $(S,'notifyPanel').hidden||$(S,'bellBtn').click();if($(S,'notifyPanel').hidden)$(S,'bellBtn').click();await tick(30);
    ok(rx.test($(S,'npBody').textContent)&&!thaiLeft($(S,'notifyPanel')).length,lg+': the list is translated'+(thaiLeft($(S,'notifyPanel')).length?' — Thai left: '+thaiLeft($(S,'notifyPanel')).join(' | '):''));
    S.d.querySelector('#npSet').click();await tick(30);ok(!thaiLeft($(S,'notifyPanel')).length,lg+': the settings view is translated'+(thaiLeft($(S,'notifyPanel')).length?' — Thai left: '+thaiLeft($(S,'notifyPanel')).join(' | '):''));S.d.querySelector('#npSet').click();
    S.away(true);S.log.os.length=0;S.diff(base,one(p=>{p.cancel={reason:'rain'}},'P2'));await tick();ok(S.log.os.length===1&&rx.test(S.log.os[0].t)&&!TH.test(S.log.os[0].t+S.log.os[0].opt.body),lg+': the system notification text is translated too ('+S.log.os[0].t+' / '+S.log.os[0].opt.body+')');S.away(false);
    S.away(true);S.log.os.length=0;S.diff(base,one(p=>{p.prep='ready'},'P3'));await tick();ok(S.log.os.length===1&&(lg==='en'?/Goods prepared/:/準備完了/).test(S.log.os[0].opt.body)&&!TH.test(S.log.os[0].opt.body),lg+': the BODY of the system notification is translated too ('+S.log.os[0].opt.body+')');S.away(false);
    $(S,'notifyPanel').hidden=true;S.NS().open=false}
  const tl=[];S.w.clcSetLang('th');

  // ------------------------------------------------------------------ 8. supabase.js wiring (fake cloud): baseline, realtime change by someone else, own change, catch-up, sign-out
  async function cloud(role){
    const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/',beforeParse(win){win.alert=()=>{};win.confirm=()=>true;win.scrollTo=()=>{}}});const w=dom.window;
    const day=FAR;const row=(id,x,upd)=>({plan_id:id,request_date:day,etd:day,delivery_time:'10:00',destination:'Hamburg',models:[],allocations:[],summary:{},payload:Object.assign({planId:id,slides:[]},x||{}),created_by:'maker',updated_by:upd||'other',created_at:'2026-11-0'+(id==='P1'?2:1)+'T00:00:00Z'});
    const box={rows:[row('P1'),row('P2')],cbs:{},authCb:null,fetches:0};
    const q=t=>{const o={select(){return o},order(){return o},range(){if(t==='shipment_plans')box.fetches++;return Promise.resolve({data:t==='shipment_plans'?box.rows:[],error:null})},eq(){return o},maybeSingle(){return Promise.resolve({data:{role},error:null})},upsert(){return Promise.resolve({error:null})},delete(){return o},then(f){return Promise.resolve({data:[],error:null}).then(f)}};return o};
    w.supabase={createClient:()=>({from:q,rpc(){return Promise.resolve({data:[],error:null})},auth:{getSession:async()=>({data:{session:{user:{id:'me'}}}}),onAuthStateChange(cb){box.authCb=cb},signOut:async()=>{}},channel(){const c={on(a,f,cb){box.cbs[f.table]=cb;return c},subscribe(){return c}};return c},removeChannel(){}})};
    w.eval(sbjs);await tick(150);return {w,d:w.document,box,row,NS:()=>w.eval('NS')};
  }
  let C=await cloud('warehouse');
  ok(C.NS().uid==='me'&&C.NS().role==='warehouse'&&C.d.getElementById('bellBtn').style.display!=='none','supabase.js: signing in starts the notifications for that user and role');
  ok(C.NS().base===true&&C.NS().feed.length===0,'supabase.js: the first load is the baseline (nothing announced)');
  C.box.rows=[C.row('P1',{cancel:{reason:'by logistics'}}),C.row('P2')];C.box.cbs.shipment_plans();await tick(700);
  ok(C.NS().feed.length===1&&C.NS().feed[0].k==='cancel'&&C.NS().feed[0].plan==='P1','supabase.js: a realtime change made by ANOTHER user raises a notification (' +C.NS().feed.map(f=>f.k).join()+')');
  C.box.rows=[C.row('P1',{cancel:{reason:'by logistics'}}),C.row('P2',{prep:'ready'},'me')];C.box.cbs.shipment_plans();await tick(700);
  ok(C.NS().feed.length===1,'supabase.js: the echo of MY OWN change (updated_by = me) raises nothing');
  C.box.rows=[C.row('P1',{cancel:{reason:'by logistics'}}),C.row('P2',{prep:'ready',slides:[{fromDate:FAR,fromTime:'10:00',toDate:'2099-01-01',toTime:'10:00',reason:'r',at:'2026-12-01T00:00:00Z'}]},'other')];
  const f0=C.box.fetches;let realNow=C.w.Date.now;C.w.eval('1');
  const hidden=(v)=>{Object.defineProperty(C.d,'hidden',{get:()=>v,configurable:true});C.d.dispatchEvent(new C.w.Event('visibilitychange'))};
  hidden(true);const T0=Date.now();C.w.Date.now=()=>T0+120000;hidden(false);await tick(700);
  ok(C.box.fetches>f0&&C.NS().feed.some(f=>f.k==='slide'),'supabase.js: coming back to the app after >30 s reloads the plans (a sleeping phone misses realtime) and announces what changed');
  C.w.Date.now=()=>T0+300000;const f1=C.box.fetches;hidden(true);C.w.Date.now=()=>T0+305000;hidden(false);await tick(600);ok(C.box.fetches===f1,'...but a quick switch away and back (<30 s) does not reload');
  C.w.Date.now=realNow;C.box.rows=[C.row('P1',{cancel:{reason:'by logistics'}}),C.row('P2',{prep:'ready',cancel:{reason:'late'},slides:C.box.rows[1].payload.slides})];C.w.dispatchEvent(new C.w.Event('online'));await tick(700);
  ok(C.NS().feed.some(f=>f.k==='cancel'&&f.plan==='P2'),'supabase.js: the browser coming back online reloads the plans');
  C.box.authCb('SIGNED_OUT',null);await tick(100);ok(C.NS().uid===''&&C.d.getElementById('bellBtn').style.display==='none','supabase.js: sign-out stops the notifications and hides the bell');
  C=await cloud('viewer');C.box.rows=[C.row('P1',{dimApproval:{result:'ok'}}),C.row('P2')];C.box.cbs.shipment_plans();await tick(700);ok(C.NS().feed.length===0,'supabase.js: a viewer does not get "Dimension" notifications (role default)');
  C.box.rows=[C.row('P1',{dimApproval:{result:'ok'},booking:BK}),C.row('P2')];C.box.cbs.shipment_plans();await tick(700);ok(C.NS().feed.map(f=>f.k).join()==='delivered','supabase.js: ...but does get "delivered"');
  ok(/updatedBy:p\.updated_by/.test(sbjs),'fromPlan keeps updated_by so own changes can be recognised');
  console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
