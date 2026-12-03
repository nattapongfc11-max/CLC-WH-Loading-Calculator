(function(){
'use strict';
if(!window.supabase){const e=document.getElementById('authError');if(e)e.textContent='Cloud library did not load. Please refresh the page or check your network.';const s=document.getElementById('connectionStatus');if(s)s.textContent='Cloud library unavailable';return;}
const CLC_URL='https://takwoycaniiaesepbmss.supabase.co';
// Self sign-up ("Create account"): set window.CLC_SIGNUP_ENABLED=false before this script (and switch off "Allow new users to sign up" in Supabase → Authentication) once every user has been created by the admin.
const CLC_SIGNUP_ENABLED=window.CLC_SIGNUP_ENABLED!==false;
// v3.29 · the page the confirmation e-mail comes back to = the page this app is running on (folder of the current address), so the site can move to another address
// (e.g. GitHub Organization ptm-warehouse) without a code change. It must still be listed in Supabase → Authentication → URL Configuration → Redirect URLs; otherwise Supabase uses the Site URL.
function clcSiteUrl(){return location.protocol==='https:'?location.origin+location.pathname.replace(/[^/]*$/,''):undefined}
const CLC_KEY='sb_publishable_NFheSmababFHy_YPlFhNnQ_EIEog0y5';
// Link coming back from the e-mail ("confirm your sign-up"). Read BEFORE createClient: supabase-js clears the URL hash while it signs the user in.
const CLC_RETURN=(function(){const z={error:false,code:'',desc:'',type:'',signedIn:false};try{const h=new URLSearchParams(String(location.hash||'').replace(/^#/,'')),q=new URLSearchParams(String(location.search||'')),g=k=>h.get(k)||q.get(k)||'';return{error:!!(g('error')||g('error_code')||g('error_description')),code:g('error_code'),desc:g('error_description'),type:g('type'),signedIn:!!h.get('access_token')};}catch(e){return z;}})();
const cloud=window.supabase.createClient(CLC_URL,CLC_KEY);
const state=window.CLC_STATE||{
 get parts(){return window.parts||[]},set parts(v){window.parts=v},
 get options(){return window.options||[]},set options(v){window.options=v},
 get destinations(){return window.destinations||[]},set destinations(v){window.destinations=v},
 get plans(){return window.plans||[]},set plans(v){window.plans=v},
 get models(){return window.models||[]},set models(v){window.models=v},
 get allocations(){return window.allocations||[]},set allocations(v){window.allocations=v}
};
window.CLC_STATE=state;
if(!Array.isArray(state.parts)||!Array.isArray(state.options)||!Array.isArray(state.destinations)){const e=document.getElementById('authError');if(e)e.textContent='CLC data arrays are not ready. Refresh the page.';return;}
let signedUser=null,cloudChannel=null,userRole=null,userPerms=new Set();
// Who may change what (the database enforces the same rules with RLS – see supabase/migrations/20261125_rbac_rls.sql)
// Per-user permissions live in user_roles.perms (edited on the admin "Users" page); admin always has everything.
// Role templates (window.CLC_ROLE_PERMS, index.html) are only the fallback while the permissions migration is not applied yet.
const NEED={plans:'plans.edit',parts:'parts.edit',masters:'masters.edit'};
const can=p=>userRole==='admin'||userPerms.has(p);
window.clcCan=can;
const canDeletePlan=id=>{if(can('plans.delete'))return true;const p=state.plans.find(x=>x.planId===id);return !!(p&&signedUser&&can('plans.delete_own')&&p.createdBy===signedUser.id);};
window.clcCanDeletePlan=canDeletePlan;
function denyDelete(){alert('สิทธิ์ของคุณ ('+(userRole||'none')+') ไม่สามารถลบข้อมูลส่วนนี้ได้\nYour role cannot delete this data.');return false;}
function statusText(){return 'Connected · Supabase Cloud'+(userRole?' · '+userRole:'');}
function need(kind){if(can(NEED[kind]))return true;alert('สิทธิ์ของคุณ ('+(userRole||'none')+') ไม่สามารถแก้ไขข้อมูลส่วนนี้ได้\nYour role cannot change this data.');return false;}
const $=id=>document.getElementById(id);
const num=v=>Number(v)||0;
window.addEventListener('error',function(e){const box=document.getElementById('authError');if(box)box.textContent='Application error: '+(e.message||'Unknown error');});
function showPending(err){$('authScreen').classList.remove('auth-hidden');document.querySelector('.layout').style.display='none';$('clcLogout').style.display='none';const b=$('authLogout');if(b)b.style.display='block';const e=$('authError');e.style.color='#b45309';e.textContent=err?('ตรวจสอบสิทธิ์ไม่สำเร็จ: '+err.message):'บัญชีของคุณรอผู้ดูแลระบบอนุมัติสิทธิ์ (Account pending approval) กรุณาแจ้งผู้ดูแลระบบ';$('connectionStatus').textContent='Pending approval';}
window.clcSignOut=async function(){try{await cloud.auth.signOut();}finally{userRole=null;userPerms=new Set();showAuth(true);}};
// ---------- Two-factor authentication (TOTP) — Supabase Auth MFA. A user who has a verified authenticator must pass it (aal2) before ANY data is loaded.
// Server side: supabase/migrations/20261128_mfa_enforce_aal2.sql makes clc_role()/clc_can() refuse an aal1 session of such a user, so the API cannot be used to skip this screen.
function mfaUi(on){const lb=$('authLoginBox'),mf=$('authMfa'),a=$('authActions'),ma=$('authMfaActions'),nt=$('authNote'),su=$('authSignUpBtn');if(lb)lb.style.display=on?'none':'';if(mf)mf.style.display=on?'block':'none';if(a)a.style.display=on?'none':'';if(ma)ma.style.display=on?'flex':'none';if(su&&!CLC_SIGNUP_ENABLED)su.style.display='none';if(nt)nt.style.display=(on||!CLC_SIGNUP_ENABLED)?'none':'';}
function showMfaChallenge(){showAuth(true);mfaUi(true);const lb=$('authLogout');if(lb)lb.style.display='block';const bx=$('authError');bx.style.color='#334155';bx.textContent='';const c=$('authMfaCode');if(c){c.value='';try{c.focus()}catch(e){}}$('connectionStatus').textContent='Two-factor authentication required';}
window.clcMfaVerify=async function(){const bx=$('authError'),code=String($('authMfaCode').value||'').replace(/\s/g,'');bx.style.color='#b91c1c';if(!/^\d{6}$/.test(code)){bx.textContent='Enter the 6-digit code from your authenticator app';return;}bx.style.color='#334155';bx.textContent='Verifying...';try{const m=cloud.auth.mfa,{data:f,error:fe}=await m.listFactors();if(fe)throw fe;const fac=((f&&f.totp)||[]).find(x=>x.status==='verified');if(!fac)throw new Error('No authenticator is set up for this account');const {error}=await m.challengeAndVerify({factorId:fac.id,code});if(error)throw error;$('authMfaCode').value='';bx.textContent='';const {data:{session}}=await cloud.auth.getSession();await applySession(session);}catch(e){bx.style.color='#b91c1c';bx.textContent=(e&&e.message)||String(e);}};
const MFA={factorId:null};
async function mfaRender(){const m=cloud.auth.mfa,st=$('mfaState'),msg=$('mfaMsg');msg.textContent='';['mfaSetup','mfaOffBtn','mfaOnBtn','mfaConfirmBtn'].forEach(id=>$(id).style.display='none');$('mfaQr').style.display='none';
  try{const {data:f,error}=await m.listFactors();if(error)throw error;const on=((f&&f.totp)||[]).find(x=>x.status==='verified');MFA.on=on||null;
    if(on){st.textContent='2FA is ON. Sign-in needs your password and a code from your authenticator app.';$('mfaOffBtn').style.display='';}
    else{st.textContent='2FA is OFF. Turn it on to protect this account even if the password leaks (strongly recommended for administrators).';$('mfaOnBtn').style.display='';}
  }catch(e){st.textContent='';msg.textContent=(e&&e.message)||String(e);}}
window.clcMfaOpen=async function(){if(!cloud.auth.mfa)return;$('mfaModal').classList.add('open');await mfaRender();};
window.clcMfaStart=async function(){const m=cloud.auth.mfa,msg=$('mfaMsg');msg.style.color='#b91c1c';msg.textContent='';try{const {data:f}=await m.listFactors();for(const x of ((f&&f.all)||[]))if(x.status==='unverified'&&x.factor_type==='totp')await m.unenroll({factorId:x.id});
    const {data,error}=await m.enroll({factorType:'totp',friendlyName:'CLC '+new Date().toISOString().slice(0,10)});if(error)throw error;MFA.factorId=data.id;
    const qr=String((data.totp&&data.totp.qr_code)||''),img=$('mfaQr');if(/^data:image\/svg\+xml/.test(qr)){img.src=qr;img.style.display='';}else img.style.display='none';
    $('mfaSecret').textContent=(data.totp&&data.totp.secret)||'';$('mfaCode').value='';$('mfaSetup').style.display='';$('mfaOnBtn').style.display='none';$('mfaConfirmBtn').style.display='';try{$('mfaCode').focus()}catch(e){}
  }catch(e){msg.textContent=(e&&e.message)||String(e);}};
window.clcMfaConfirm=async function(){const m=cloud.auth.mfa,msg=$('mfaMsg'),code=String($('mfaCode').value||'').replace(/\s/g,'');msg.style.color='#b91c1c';if(!MFA.factorId)return;if(!/^\d{6}$/.test(code)){msg.textContent='Enter the 6-digit code from your authenticator app';return;}
  try{const {error}=await m.challengeAndVerify({factorId:MFA.factorId,code});if(error)throw error;MFA.factorId=null;$('mfaSecret').textContent='';$('mfaQr').removeAttribute('src');await mfaRender();msg.style.color='#15803d';msg.textContent='2FA is now ON. Keep the authenticator app safe — you need it every time you sign in.';}catch(e){msg.textContent=(e&&e.message)||String(e);}};
window.clcMfaOff=async function(){const m=cloud.auth.mfa,msg=$('mfaMsg');msg.style.color='#b91c1c';if(!MFA.on)return;if(!confirm('Turn 2FA off for this account?'))return;try{const {error}=await m.unenroll({factorId:MFA.on.id});if(error)throw error;await mfaRender();msg.style.color='#15803d';msg.textContent='2FA is now OFF.';}catch(e){msg.textContent=(e&&e.message)||String(e);}};
async function applySession(session){signedUser=session?.user||null;userRole=null;userPerms=new Set();if(!signedUser){if(window.clcNotifyStop)window.clcNotifyStop();showAuth(true);return;}if(cloud.auth.mfa){let aal;try{const r=await cloud.auth.mfa.getAuthenticatorAssuranceLevel();if(r.error)throw r.error;aal=r.data}catch(e){showAuth(true);const bx=$('authError');bx.style.color='#b91c1c';bx.textContent='Could not check the two-factor status: '+(e?.message||String(e));return}if(aal&&aal.nextLevel==='aal2'&&aal.currentLevel!=='aal2'){showMfaChallenge();return}}const {data,error}=await cloud.from('user_roles').select('role,perms').eq('user_id',signedUser.id).maybeSingle();userRole=error?null:(data?.role||null);if(!userRole){if(window.clcNotifyStop)window.clcNotifyStop();showPending(error);return;}userPerms=new Set(Array.isArray(data.perms)?data.perms:((window.CLC_ROLE_PERMS||{})[userRole]||[]));document.body.dataset.role=userRole;if(window.clcApplyAccess)window.clcApplyAccess();showAuth(false);if(window.clcNotifyStart)window.clcNotifyStart(signedUser.id,userRole);await window.refreshData();}
function showAuth(loginRequired){const lb=$('authLogout');if(lb)lb.style.display='none';mfaUi(false);const mb=$('clcMfaBtn');if(mb)mb.style.display=(!loginRequired&&cloud.auth.mfa)?'inline-flex':'none';$('authScreen').classList.toggle('auth-hidden',!loginRequired);document.querySelector('.layout').style.display=loginRequired?'none':'grid';$('clcLogout').style.display=loginRequired?'none':'inline-flex';$('connectionStatus').textContent=loginRequired?'Login required':statusText();}
// Sign-up / confirm-mail messages (Thai Standard text; English + 日本語 rows live in I18N_TH in index.html)
const CLC_TXT={
created:'สร้างบัญชีแล้ว · ระบบส่งอีเมลยืนยันไปให้แล้ว กรุณากดลิงก์ในอีเมล (ดูในกล่อง Junk/Spam ด้วย) แล้วกลับมา Login · หลังยืนยันอีเมล ผู้ดูแลระบบต้องอนุมัติสิทธิ์ให้ก่อนจึงจะใช้งานข้อมูลได้',
exists:'อีเมลนี้มีบัญชีอยู่แล้ว จึงไม่มีการส่งอีเมลยืนยันใหม่ · กรุณากด Login ด้วยรหัสผ่านเดิม (ถ้าลืมรหัสผ่าน แจ้งผู้ดูแลระบบ)',
invalid:'ระบบไม่ยอมรับอีเมลนี้ (พิมพ์ผิด หรือโดเมนอีเมลไม่มีระบบรับเมลที่ตรวจสอบได้) · ตรวจตัวสะกด ใช้อีเมลอื่น หรือให้ผู้ดูแลระบบสร้างบัญชีให้',
rate:'ส่งอีเมลถี่เกินไป กรุณารอสักครู่ (ประมาณ 1 นาที) แล้วลองใหม่',
notAuth:'ระบบส่งอีเมลยังส่งไปยังอีเมลนี้ไม่ได้ · กรุณาแจ้งผู้ดูแลระบบให้สร้างบัญชีให้',
weak:'รหัสผ่านไม่ผ่านเกณฑ์ความปลอดภัย กรุณาตั้งรหัสผ่านใหม่ให้คาดเดายากขึ้น',
closed:'ปิดรับสมัครเองแล้ว กรุณาให้ผู้ดูแลระบบสร้างบัญชีให้',
expired:'ลิงก์ยืนยันอีเมลหมดอายุหรือถูกใช้ไปแล้ว · ถ้าเคยกดยืนยันแล้ว ให้ Login ได้เลย · ถ้ายังยืนยันไม่สำเร็จ ให้กด Create account อีกครั้งด้วยอีเมลเดิมเพื่อขอลิงก์ใหม่',
badLink:'ลิงก์จากอีเมลใช้งานไม่ได้ กรุณา Login หรือกด Create account อีกครั้งเพื่อขอลิงก์ใหม่',
confirmed:'ยืนยันอีเมลสำเร็จแล้ว ✓'};
function clcAuthMsg(e){const c=String((e&&(e.code||e.error_code))||''),m=String((e&&e.message)||e||''),s=Number(e&&e.status)||0;
if(c==='email_address_invalid'||/email address .* is invalid/i.test(m))return CLC_TXT.invalid;
if(c==='over_email_send_rate_limit'||c==='over_request_rate_limit'||s===429||/rate limit|only request this after/i.test(m))return CLC_TXT.rate;
if(c==='email_address_not_authorized')return CLC_TXT.notAuth;
if(c==='user_already_exists'||c==='email_exists'||/already (been )?registered/i.test(m))return CLC_TXT.exists;
if(c==='weak_password')return CLC_TXT.weak;
if(c==='signup_disabled')return CLC_TXT.closed;
return m||'Sign-up error';}
// After the e-mail link: tell the user what happened (expired / already used / confirmed) and drop the error from the URL.
function clcShowReturn(){const r=CLC_RETURN;if(r.error){try{console.warn('Auth link error:',r.code,r.desc);history.replaceState(null,'',location.pathname);}catch(e){}if(!signedUser){const bx=$('authError');if(bx){bx.style.color='#b45309';bx.textContent=(r.code==='otp_expired'||/expired|invalid/i.test(r.desc))?CLC_TXT.expired:CLC_TXT.badLink;}}}else if(r.type==='signup'&&r.signedIn&&signedUser){const nt=$('authNote');if(nt)nt.textContent=CLC_TXT.confirmed;}}
window.clcSignIn=async function(){const email=$('authEmail').value.trim(),password=$('authPassword').value,box=$('authError');box.style.color='#b91c1c';if(!email||!password){box.textContent='Please enter email and password';return;}box.textContent='Signing in...';try{const {error}=await cloud.auth.signInWithPassword({email,password});box.textContent=error?error.message:'Login successful';}catch(e){box.textContent='Login error: '+(e?.message||String(e));}};
window.clcSignUp=async function(){const email=$('authEmail').value.trim(),password=$('authPassword').value,box=$('authError');box.style.color='#b91c1c';if(!CLC_SIGNUP_ENABLED){box.textContent='Self sign-up is closed. Please ask the administrator to create your account.';return;}if(!email){box.textContent='Please enter your email address';$('authEmail').focus();return;}if(password.length<8){box.textContent='Password must be at least 8 characters';$('authPassword').focus();return;}box.style.color='#334155';box.textContent='Creating account...';const buttons=document.querySelectorAll('.auth-actions button');buttons.forEach(b=>b.disabled=true);try{const {data,error}=await cloud.auth.signUp({email,password,options:{emailRedirectTo:clcSiteUrl()}});if(error){box.style.color='#b91c1c';box.textContent=clcAuthMsg(error);}else if(data.session){box.style.color='#15803d';box.textContent='Account created and signed in.';}else if(data.user&&Array.isArray(data.user.identities)&&data.user.identities.length===0){box.style.color='#b45309';box.textContent=CLC_TXT.exists;}else{box.style.color='#15803d';box.textContent=CLC_TXT.created;}}catch(e){box.style.color='#b91c1c';box.textContent='Sign-up error: '+(e?.message||String(e));}finally{buttons.forEach(b=>b.disabled=false);}};
function toPart(p){return {model:p.model,description:p.description||'',oem:p.oem||'',rev:p.rev||'',qty_carton:num(p.qtyCarton),carton_w:num(p.cartonW),carton_h:num(p.cartonH),carton_d:num(p.cartonD),carton_cbm:num(p.cartonCBM),gross_carton:num(p.grossCarton),qty_pallet:num(p.qtyPallet),pallet_w:num(p.palletW),pallet_h:num(p.palletH),pallet_d:num(p.palletD),pallet_cbm:num(p.palletCBM),gross_pallet:num(p.grossPallet),net_pc:num(p.netPC),net_pallet:num(p.netPallet)};}
function fromPart(p){return {model:p.model,description:p.description,oem:p.oem,rev:p.rev,qtyCarton:p.qty_carton,cartonW:p.carton_w,cartonH:p.carton_h,cartonD:p.carton_d,cartonCBM:p.carton_cbm,grossCarton:p.gross_carton,qtyPallet:p.qty_pallet,palletW:p.pallet_w,palletH:p.pallet_h,palletD:p.pallet_d,palletCBM:p.pallet_cbm,grossPallet:p.gross_pallet,netPC:p.net_pc,netPallet:p.net_pallet};}
function toPlan(p){return {plan_id:p.planId,request_date:p.requestDate||null,etd:p.etd||null,delivery_time:p.deliveryTime||null,order_type:p.orderType||null,ship_by:p.shipBy||null,shipment_type:p.shipmentType||null,destination:p.destination||null,port:p.port||null,remark:p.remark||null,models:p.models||[],allocations:p.allocations||[],mix_pallet_calculation:p.mixPalletCalculation||null,summary:p.summary||{},payload:p,created_by:p.createdBy||signedUser.id,updated_by:signedUser.id,updated_at:new Date().toISOString()};}
function fromPlan(p){return Object.assign({},p.payload||{},{planId:p.plan_id,requestDate:p.request_date,etd:p.etd,deliveryTime:p.delivery_time,orderType:p.order_type,shipBy:p.ship_by,shipmentType:p.shipment_type,destination:p.destination,port:p.port,remark:p.remark,models:p.models||[],allocations:p.allocations||[],mixPalletCalculation:p.mix_pallet_calculation,summary:p.summary||{},createdAt:p.created_at,updatedAt:p.updated_at,createdBy:p.created_by,updatedBy:p.updated_by});}
async function fetchAllRows(table,orderBy,ascending=true){const all=[],pageSize=1000;for(let from=0;;from+=pageSize){const {data,error}=await cloud.from(table).select('*').order(orderBy,{ascending}).range(from,from+pageSize-1);if(error)throw error;const rows=data||[];all.push(...rows);if(rows.length<pageSize)return all;}}
function modelListHtml(){return state.parts.map(p=>'<option value="'+String(p.model).replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'">'+String(p.description||'').replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</option>').join('');}
const TABLE_SYNC={
 part_master:{order:['model',true],apply:rows=>{state.parts=rows.map(fromPart);$('modelList').innerHTML=modelListHtml();}},
 shipment_options:{order:['category',true],apply:rows=>{state.options=rows.map(x=>({category:x.category,value:x.value}));fillSelects();}},
 destination_ports:{order:['destination',true],apply:rows=>{state.destinations=rows.map(x=>({destination:x.destination,port:x.port}));fillSelects();}},
 shipment_plans:{order:['created_at',false],apply:rows=>{const prev=state.plans;state.plans=rows.map(fromPlan);if(window.clcNotifyDiff)window.clcNotifyDiff(prev,state.plans);}}
};
const syncTimers={};
// Realtime events refresh ONLY the table that changed (previously every event reloaded all four tables, including 4,485 parts).
function scheduleTableRefresh(table){if(!signedUser)return;clearTimeout(syncTimers[table]);syncTimers[table]=setTimeout(async()=>{try{const t=TABLE_SYNC[table];t.apply(await fetchAllRows(table,t.order[0],t.order[1]));renderAll();}catch(e){console.error('Realtime refresh failed for '+table,e);}},400);}
window.refreshData=async function(){if(!signedUser)return;try{
const prevPlans=state.plans;
const results=await Promise.all([fetchAllRows('part_master','model'),fetchAllRows('shipment_options','category'),fetchAllRows('destination_ports','destination'),fetchAllRows('shipment_plans','created_at',false)]);
state.parts=results[0].map(fromPart);state.options=results[1].map(x=>({category:x.category,value:x.value}));state.destinations=results[2].map(x=>({destination:x.destination,port:x.port}));state.plans=results[3].map(fromPlan);

if(!results[3].length&&Array.isArray(window.clcLegacyPlans)&&window.clcLegacyPlans.length){for(const p of window.clcLegacyPlans){const {error}=await cloud.from('shipment_plans').upsert(toPlan(p));if(error)throw error;}window.clcLegacyPlans=[];localStorage.removeItem('clcPlansV2');const again=await cloud.from('shipment_plans').select('*').order('created_at',{ascending:false});if(again.error)throw again.error;state.plans=again.data.map(fromPlan);}
if(window.clcNotifyDiff)window.clcNotifyDiff(prevPlans,state.plans);
fillSelects();$('modelList').innerHTML=modelListHtml();renderAll();$('connectionStatus').textContent=statusText();
}catch(e){console.error(e);alert('Cloud data load failed: '+(e.stack||e.message));}};
// Slide / Cancel / Booking / preparation status. plans.edit = save the whole plan (as before); plans.slide only = the database function plan_delivery_update,
// which accepts nothing but booking / slides / cancel / prep / photoReq (everything else of the plan stays untouched).
const DELIVERY_KEYS=['booking','slides','cancel','prep','photoReq'];
// Forwarder booking rounds + WH FG dimension approval (migration 20261201_forwarder_booking.sql): sent only when the plan has them, so Slide / Cancel / Booking never depend on the migration.
const DELIVERY_KEYS_OPT=['fwd','dimApproval'];
async function saveDeliveryFields(p){
  const patch={};DELIVERY_KEYS.forEach(k=>{patch[k]=p[k]===undefined?null:p[k]});DELIVERY_KEYS_OPT.forEach(k=>{if(p[k]!==undefined)patch[k]=p[k]});
  const {error}=await cloud.rpc('plan_delivery_update',{p_plan_id:p.planId,p_patch:patch});
  if(error){alert('Cloud save failed: '+error.message+(/can not be changed with plans\.slide/i.test(error.message)&&/fwd|dimApproval/.test(error.message)?'\nยังไม่ได้รัน migration 20261201_forwarder_booking.sql ?':/plan_delivery_update|function/i.test(error.message)?'\nยังไม่ได้รัน migration 20261127_plans_slide_permission.sql ?':''));return false}
  const i=state.plans.findIndex(x=>x.planId===p.planId);if(i>=0)state.plans[i]=p;return true;
}
window.savePlanRecord=async function(p){if(!can('plans.edit')&&can('plans.slide')&&state.plans.some(x=>x.planId===p.planId))return await saveDeliveryFields(p);if(!need('plans'))return false;const prev=state.plans.find(x=>x.planId===p.planId);p.createdBy=prev?.createdBy||p.createdBy||signedUser.id;const {error}=await cloud.from('shipment_plans').upsert(toPlan(p));if(error){alert('Cloud save failed: '+error.message);return false}const i=state.plans.findIndex(x=>x.planId===p.planId);if(i>=0)state.plans[i]=p;else state.plans.unshift(p);return true;};
window.savePlan=async function(){if(!signedUser)return alert('Please login');if(!state.models.length)return alert('Please add Shipment Model');{const fo=floorOver();if(fo.over)return alert(fo.msg)}const p=makePlan();const isNew=!p.planId;if(isNew?!(can('plans.create')||can('plans.edit')):!can('plans.edit'))return alert('สิทธิ์ของคุณ ('+(userRole||'none')+') '+(isNew?'สร้างแผนใหม่ไม่ได้':'แก้ไขแผนที่บันทึกแล้วไม่ได้ (Slide / Cancel ได้ที่ Delivery Board)')+'\nYour role cannot '+(isNew?'create plans.':'change a saved plan (Slide / Cancel only).'));
  if(isNew){
    // new plan: Plan ID = company-YYMMDD-mode-running no. The running no. is read from the database right before saving; a duplicate (two people saving at once) retries with the next number
    let ids=state.plans.map(x=>x.planId);const base=planIdBase(p);
    try{const r=await cloud.from('shipment_plans').select('plan_id').like('plan_id',base+'%');if(r&&r.data)ids=ids.concat(r.data.map(x=>x.plan_id))}catch(e){}
    p.createdBy=signedUser.id;let last=0,error=null;
    for(let t=0;t<10;t++){p.planId=nextPlanId(p,ids,last);({error}=await cloud.from('shipment_plans').insert(toPlan(p)));if(!error)break;if(error.code!=='23505')break;last=Number(p.planId.slice(-3))}
    if(error)return alert('Cloud save failed: '+error.message);
    $('planId').value=p.planId;
  }else{
    const prev=state.plans.find(x=>x.planId===p.planId);p.createdBy=prev?.createdBy||signedUser.id;
    const {error}=await cloud.from('shipment_plans').upsert(toPlan(p));if(error)return alert('Cloud save failed: '+error.message);
  }
  p.updatedAt=new Date().toISOString();const i=state.plans.findIndex(x=>x.planId===p.planId);if(i>=0)state.plans[i]=p;else state.plans.unshift(p);renderAll();if(window.clcAfterPlanSaved)window.clcAfterPlanSaved(p);alert('Saved to Supabase Cloud · Plan ID '+p.planId+(planDay(p)?'\nแผนส่งแสดงใน Delivery Board วันที่ '+planDay(p)+(planDayIsEtd(p)?' (ETD PTM)':' ตาม Log Request Container Date · ยังไม่มี Logistics Confirm Schedule'):'\nไม่มี Log Request Container Date จึงยังไม่แสดงใน Delivery Board')+'\nฟอร์มถูกเคลียร์เป็น New — เปิดแผนเดิมได้จาก Loading History');newPlan();};
window.deletePlan=async function(id){if(!canDeletePlan(id))return denyDelete();if(!confirm('Delete loading plan '+id+'?'))return;if(window.phCount&&window.phCount(id)>0){try{await window.clcPhotos.call('purge',{planId:id});}catch(e){if(!confirm('ลบรูปของแผนนี้ใน R2 ไม่สำเร็จ ('+e.message+')\nลบแผนต่อไปไหม? (ไฟล์รูปอาจค้างใน R2)'))return;}}const {error}=await cloud.from('shipment_plans').delete().eq('plan_id',id);if(error)return alert(error.message);state.plans=state.plans.filter(p=>p.planId!==id);renderAll();};
window.savePart=async function(){if(!need('parts'))return;const p={};partFields.forEach(([k])=>p[k]=['qtyCarton','cartonW','cartonH','cartonD','cartonCBM','grossCarton','qtyPallet','palletW','palletH','palletD','palletCBM','grossPallet','netPC','netPallet'].includes(k)?num($('pf_'+k).value):$('pf_'+k).value);if(!p.model.trim())return alert('Model Code required');const {error}=await cloud.from('part_master').upsert(toPart(p));if(error)return alert(error.message);const i=state.parts.findIndex(x=>x.model===p.model);if(i>=0)state.parts[i]=p;else state.parts.push(p);closeModal('partModal');renderAll();};
window.deletePart=async function(m){if(!can('parts.delete'))return denyDelete();if(!confirm('Delete '+m+'?'))return;const {error}=await cloud.from('part_master').delete().eq('model',m);if(error)return alert(error.message);state.parts=state.parts.filter(p=>p.model!==m);renderAll();};
window.saveDest=async function(){if(!need('masters'))return;const d={destination:$('destCode').value.trim(),port:$('destPort').value.trim()};if(!d.destination||!d.port)return alert('Destination-Port required');const old=$('destOld').value;const {error}=await cloud.from('destination_ports').upsert(d,{onConflict:'destination,port'});if(error)return alert(error.message);if(old){const a=old.split('||');if(a[0]!==d.destination||a[1]!==d.port){const {error:delError}=await cloud.from('destination_ports').delete().eq('destination',a[0]).eq('port',a[1]);if(delError)return alert(delError.message);}}state.destinations=state.destinations.filter(x=>!(x.destination===old.split('||')[0]&&x.port===old.split('||')[1]));state.destinations.push(d);closeModal('destModal');fillSelects();renderAll();};
window.deleteDest=async function(i){if(!can('masters.delete'))return denyDelete();const d=state.destinations[i];if(!confirm('Delete '+d.destination+' / '+d.port+'?'))return;const {error}=await cloud.from('destination_ports').delete().eq('destination',d.destination).eq('port',d.port);if(error)return alert(error.message);state.destinations.splice(i,1);fillSelects();renderAll();};
window.addOption=async function(){if(!need('masters'))return;const cat=$('optionCategory').value,v=$('optionValue').value.trim();if(!v)return;const {error}=await cloud.from('shipment_options').upsert({category:cat,value:v},{onConflict:'category,value'});if(error)return alert(error.message);if(!state.options.some(o=>o.category===cat&&o.value===v))state.options.push({category:cat,value:v});$('optionValue').value='';fillSelects();renderDest();};
window.deleteOption=async function(i){if(!can('masters.delete'))return denyDelete();const o=state.options[i];if(!confirm('Delete option '+o.value+'?'))return;const {error}=await cloud.from('shipment_options').delete().eq('category',o.category).eq('value',o.value);if(error)return alert(error.message);state.options.splice(i,1);fillSelects();renderDest();};
// Container photos: files live in Cloudflare R2; this talks to the Supabase Edge Function "photos" with the signed-in user's token
window.clcPhotos={
 async call(action,body){const {data:{session}}=await cloud.auth.getSession();if(!session)throw new Error('Please sign in');const r=await fetch(CLC_URL+'/functions/v1/photos',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:CLC_KEY},body:JSON.stringify(Object.assign({action},body||{}))});let j={};try{j=await r.json();}catch(e){}if(!r.ok){const er=new Error(j.message||j.error||('HTTP '+r.status));er.status=r.status;er.code=j.error;throw er;}return j;},
 async index(){const out=[];for(let from=0;;from+=1000){const {data,error}=await cloud.from('delivery_photos').select('plan_id,slot').order('plan_id').range(from,from+999);if(error)throw error;out.push(...(data||[]));if((data||[]).length<1000)return out;}}
};
// Admin "Users" page: list accounts (also those waiting for approval), set role + permissions, remove access. RLS + a database guard
// enforce that only admins can do this and that the last admin can never be removed.
window.clcAdmin={
 me(){return signedUser?signedUser.id:null},
 async listUsers(){const {data,error}=await cloud.rpc('admin_list_users');if(error)throw error;return data||[];},
 async saveUser(u){const {error}=await cloud.from('user_roles').upsert({user_id:u.user_id,email:u.email,role:u.role,perms:u.perms},{onConflict:'user_id'});if(error)throw error;},
 async removeUser(id){const {error}=await cloud.from('user_roles').delete().eq('user_id',id);if(error)throw error;},
 // "Create ID": the Edge Function "users" creates the (already confirmed) auth account and its role; only an admin session is accepted there.
 async createUser(u){
  const {data:{session}}=await cloud.auth.getSession();if(!session)throw new Error('Please sign in');
  let r;try{r=await fetch(CLC_URL+'/functions/v1/users',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:CLC_KEY},body:JSON.stringify({action:'create',email:u.email,password:u.password,role:u.role,perms:u.perms})});}
  catch(e){const er=new Error('ติดต่อฟังก์ชัน users ไม่ได้ — ยังไม่ได้ deploy Edge Function "users" ? (ดู README หัวข้อ Admin สร้าง ID)');er.code='unreachable';throw er;}
  let j={};try{j=await r.json();}catch(e){}
  if(r.status===404&&!j.error){const er=new Error('ยังไม่ได้ deploy Edge Function "users" (ดู README หัวข้อ Admin สร้าง ID)');er.code='not_deployed';throw er;}
  if(!r.ok){const er=new Error(j.message||j.error||('HTTP '+r.status));er.status=r.status;er.code=j.error;throw er;}
  return j;
 }
};
window.init=async function(){document.querySelectorAll('.navbtn').forEach(b=>b.onclick=()=>showPage(b.dataset.page));let hiddenAt=0;document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else if(hiddenAt&&Date.now()-hiddenAt>30000){hiddenAt=0;scheduleTableRefresh('shipment_plans');}});window.addEventListener('online',()=>scheduleTableRefresh('shipment_plans'));try{window.clcLegacyPlans=JSON.parse(localStorage.getItem('clcPlansV2')||'[]');}catch(e){window.clcLegacyPlans=[];}const {data:{session}}=await cloud.auth.getSession();await applySession(session);clcShowReturn();cloudChannel=cloud.channel('clc-live-sync').on('postgres_changes',{event:'*',schema:'public',table:'part_master'},()=>scheduleTableRefresh('part_master')).on('postgres_changes',{event:'*',schema:'public',table:'shipment_options'},()=>scheduleTableRefresh('shipment_options')).on('postgres_changes',{event:'*',schema:'public',table:'destination_ports'},()=>scheduleTableRefresh('destination_ports')).on('postgres_changes',{event:'*',schema:'public',table:'shipment_plans'},()=>scheduleTableRefresh('shipment_plans')).subscribe();cloud.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&session?.user?.id!==signedUser?.id))applySession(session);});};
window.init();
})();