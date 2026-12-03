// v3.6.1: Create account / e-mail confirmation messages (supabase.js) with a stubbed Supabase client.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sbjs=fs.readFileSync(path.join(__dirname,'..','supabase.js'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const TH=/[฀-๿]/;const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function scenario(o){
  o=o||{};
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:(o.url||'https://clc.test/')+(o.hash||'')});const w=dom.window;
  w.alert=()=>{};w.confirm=()=>true;const calls={signUps:0};
  const q=()=>{const x={select(){return x},order(){return x},range(){return Promise.resolve({data:[],error:null})},eq(){return x},maybeSingle(){return Promise.resolve({data:o.role?{role:o.role,perms:null}:null,error:null})},then(f){return Promise.resolve({data:[],error:null}).then(f)}};return x};
  w.supabase={createClient:()=>({from:q,rpc(){return Promise.resolve({data:[],error:null})},
    auth:{getSession:async()=>({data:{session:o.session?{user:{id:'u1'}}:null}}),onAuthStateChange(){},signOut:async()=>{},
      signUp:async(a)=>{calls.signUps++;calls.args=a;if(o.throws)throw new Error('network down');return o.signUp||{data:{user:{identities:[{}]},session:null},error:null}},
      signInWithPassword:async()=>({error:null})},
    channel(){const c={on(){return c},subscribe(){return c}};return c}})};
  w.eval(sbjs);await wait(60);return {w,d:w.document,calls};
}
async function signUp(S,email){S.d.getElementById('authEmail').value=email||'a@b.co';S.d.getElementById('authPassword').value='longenough1';await S.w.clcSignUp();await wait(30);return S.d.getElementById('authError');}
const amber=el=>/180,\s*83,\s*9|#b45309/i.test(el.style.color),green=el=>/21,\s*128,\s*61|#15803d/i.test(el.style.color),red=el=>/185,\s*28,\s*28|#b91c1c/i.test(el.style.color);
(async()=>{
  // ---- 1. normal new account: e-mail was sent, approval is still needed afterwards
  let S=await scenario({signUp:{data:{user:{identities:[{provider:'email'}]},session:null},error:null}});let b=await signUp(S);
  ok(S.calls.signUps===1,'new account: signUp called once');
  // v3.29: the confirmation e-mail returns to the page the app runs on (not a fixed address): the old address, the new Organization address, a sub-page address
  ok(S.calls.args.options.emailRedirectTo==='https://clc.test/','e-mail link returns to the current site folder ('+S.calls.args.options.emailRedirectTo+')');
  for(const u of ['https://nattapongfc11-max.github.io/CLC-WH-Loading-Calculator/','https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/index.html','https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/?x=1']){
    const T=await scenario({url:u});await signUp(T);const r=T.calls.args.options.emailRedirectTo;
    ok(r===u.split('?')[0].replace(/[^/]*$/,''),'sign-up from '+u+' → returns to '+r)}
  ok(green(b)&&/ส่งอีเมลยืนยัน/.test(b.textContent)&&/Junk\/Spam/.test(b.textContent),'new account: says the confirmation e-mail was sent (check Junk/Spam)');
  ok(/ผู้ดูแลระบบต้องอนุมัติสิทธิ์/.test(b.textContent),'new account: tells the user an administrator must approve permissions after confirming');
  // ---- 2. e-mail already registered & confirmed (obfuscated user, identities = []) -> NO "check your e-mail"
  S=await scenario({signUp:{data:{user:{id:'x',identities:[]},session:null},error:null}});b=await signUp(S);
  ok(amber(b)&&/มีบัญชีอยู่แล้ว/.test(b.textContent)&&/Login/.test(b.textContent),'already registered: says the account exists and to Login');
  ok(!/ส่งอีเมลยืนยันไปให้แล้ว|Junk\/Spam/.test(b.textContent),'already registered: does NOT claim a confirmation e-mail was sent');
  // ---- 3. auto-confirm on: session returned
  S=await scenario({signUp:{data:{user:{identities:[{}]},session:{access_token:'t'}},error:null}});b=await signUp(S);
  ok(green(b)&&/Account created and signed in/.test(b.textContent),'auto-confirmed project: signed-in message kept');
  // ---- 4. errors from Supabase Auth -> clear Thai text
  const err=(code,message,status)=>({data:{user:null,session:null},error:{code,message,status,name:'AuthApiError'}});
  S=await scenario({signUp:err('email_address_invalid','Email address "chaowalit@pioneer-global.com" is invalid',400)});b=await signUp(S,'chaowalit@pioneer-global.com');
  ok(red(b)&&/ระบบไม่ยอมรับอีเมลนี้/.test(b.textContent)&&/ผู้ดูแลระบบสร้างบัญชีให้/.test(b.textContent)&&!/"/.test(b.textContent),'invalid e-mail (400 email_address_invalid): clear message + ask admin to create the account');
  S=await scenario({signUp:err(undefined,'Email address "x@y.zz" is invalid',400)});b=await signUp(S);
  ok(/ระบบไม่ยอมรับอีเมลนี้/.test(b.textContent),'invalid e-mail recognised from the message text too (older supabase-js without .code)');
  S=await scenario({signUp:err('over_email_send_rate_limit','email rate limit exceeded',429)});b=await signUp(S);
  ok(/ส่งอีเมลถี่เกินไป/.test(b.textContent),'429 rate limit: asks to wait ~1 minute');
  S=await scenario({signUp:err(undefined,'For security purposes, you can only request this after 27 seconds.',429)});b=await signUp(S);
  ok(/ส่งอีเมลถี่เกินไป/.test(b.textContent),'60-second re-send throttle: same wait message');
  S=await scenario({signUp:err('email_address_not_authorized','Email address not authorized',400)});b=await signUp(S);
  ok(/ส่งไปยังอีเมลนี้ไม่ได้/.test(b.textContent),'default SMTP "not authorized": asks admin to create the account');
  S=await scenario({signUp:err('weak_password','Password should be at least 8 characters.',422)});b=await signUp(S);
  ok(/ไม่ผ่านเกณฑ์ความปลอดภัย/.test(b.textContent),'weak password: clear message');
  S=await scenario({signUp:err('some_new_code','Something unexpected happened',500)});b=await signUp(S);
  ok(b.textContent==='Something unexpected happened','unknown error: server message is shown unchanged (nothing swallowed)');
  S=await scenario({throws:true});b=await signUp(S);
  ok(red(b)&&/Sign-up error: network down/.test(b.textContent),'network failure: still reported');
  // ---- 5. coming back from the e-mail link
  S=await scenario({hash:'#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'});b=S.d.getElementById('authError');
  ok(!S.d.getElementById('authScreen').classList.contains('auth-hidden'),'expired link: login screen is shown');
  ok(amber(b)&&/ลิงก์ยืนยันอีเมลหมดอายุหรือถูกใช้ไปแล้ว/.test(b.textContent)&&/Create account/.test(b.textContent),'expired / already-used link: explains, says Login if already confirmed, else Create account again');
  ok(S.w.location.hash==='','expired link: the error is removed from the address bar');
  S=await scenario({hash:'#error=server_error&error_code=unexpected_failure&error_description=boom'});b=S.d.getElementById('authError');
  ok(/ลิงก์จากอีเมลใช้งานไม่ได้/.test(b.textContent),'other link error: generic clear message');
  S=await scenario({hash:'#access_token=abc&refresh_token=r&type=signup',session:true,role:null});b=S.d.getElementById('authError');
  ok(/รอผู้ดูแลระบบอนุมัติสิทธิ์/.test(b.textContent),'confirmed but no role: pending-approval message');
  ok(/ยืนยันอีเมลสำเร็จแล้ว/.test(S.d.getElementById('authNote').textContent),'confirmed link: "E-mail confirmed" shown next to it');
  S=await scenario({hash:'#access_token=abc&refresh_token=r&type=signup',session:true,role:'viewer'});
  ok(S.d.getElementById('authScreen').classList.contains('auth-hidden'),'confirmed and already approved: the app opens');
  S=await scenario({session:false});b=S.d.getElementById('authError');
  ok(!/ลิงก์/.test(b.textContent)&&!/ยืนยันอีเมลสำเร็จ/.test(S.d.getElementById('authNote').textContent),'normal page load: no link message, note unchanged');
  // ---- 6. languages: every new message has English + 日本語
  for(const L of ['en','ja']){
    for(const sc of [{signUp:{data:{user:{identities:[]},session:null},error:null}},{signUp:{data:{user:{identities:[{}]},session:null},error:null}},{signUp:err('email_address_invalid','Email address "x" is invalid',400)},{signUp:err('over_email_send_rate_limit','x',429)},{signUp:err('email_address_not_authorized','x',400)},{signUp:err('weak_password','x',422)}]){
      S=await scenario(sc);S.w.clcSetLang(L);await wait(20);b=await signUp(S);await wait(30);
      ok(!TH.test(b.textContent)&&b.textContent.length>10,L+': sign-up message has no Thai left — '+b.textContent.slice(0,50));
    }
    S=await scenario({hash:'#error=access_denied&error_code=otp_expired&error_description=x'});S.w.clcSetLang(L);await wait(60);
    ok(!TH.test(S.d.getElementById('authError').textContent),L+': expired-link message has no Thai left');
    S=await scenario({hash:'#access_token=abc&type=signup',session:true,role:null});S.w.clcSetLang(L);await wait(60);
    ok(!TH.test(S.d.getElementById('authNote').textContent)&&S.d.getElementById('authNote').textContent.length>5,L+': "E-mail confirmed" note translated');
  }
  console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
})();
