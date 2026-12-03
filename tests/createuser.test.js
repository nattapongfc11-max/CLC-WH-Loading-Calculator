// v3.10 item 5: admin "สร้าง ID" (create user accounts). Edge Function "users" (pure handler with fakes) + Users page UI + clcAdmin.createUser in supabase.js.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),sbjs=fs.readFileSync(path.join(root,'supabase.js'),'utf8');
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

(async()=>{
  const H=await import(path.join(root,'supabase','functions','users','handler.mjs'));
  const {createHandler,passwordProblem,validEmail,ROLES,ALL_PERMS}=H;
  const PW='Temp-Pass-2026',MSGS=[];

  // ---------------------------------------------------------------- Edge Function handler (in-memory fakes)
  const mk=(role,o={})=>{
    const log=[],users=o.users||new Map(),roles=[];let nextId=1;
    const admin=o.noAdmin?null:{
      createUser:async({email,password})=>{log.push('create '+email);if(o.createThrows)throw new Error('network');if(o.createError)return {error:o.createError};if(users.has(email))return {error:'exists'};const id='uid-'+(nextId++);users.set(email,{id,password});return {id}},
      deleteUser:async id=>{log.push('delete '+id);if(o.deleteThrows)throw new Error('x');for(const [e,u] of users)if(u.id===id)users.delete(e)}
    };
    const db={setRole:async r=>{log.push('role '+r.role);if(o.roleThrows)throw new Error('db');if(o.roleError)return {error:o.roleError};roles.push(r);return {ok:true}}};
    const handler=createHandler(async()=>({env:o.env||{},auth:role===null?null:{role:role==='none'?null:role,userId:'caller',admin,db}}));
    const call=async(body,method='POST',hdr={})=>{
      const res=await handler(new Request('https://fn.test/users',{method,headers:{origin:'https://nattapongfc11-max.github.io',...hdr},body:method==='POST'?(typeof body==='string'?body:JSON.stringify(body)):undefined}));
      let j=null;try{j=await res.json()}catch{}if(j&&j.message)MSGS.push(j.message);return {status:res.status,j,res,text:JSON.stringify(j)};
    };
    return {call,log,users,roles};
  };
  const good={action:'create',email:' New.User@Company.COM ',password:PW,role:'warehouse'};

  let t=mk('admin');let r=await t.call(good);
  ok(r.status===200&&r.j.ok&&r.j.email==='new.user@company.com'&&r.j.role==='warehouse'&&r.j.user_id==='uid-1','admin creates an ID: e-mail trimmed + lower-cased, role stored');
  ok(t.users.get('new.user@company.com').password===PW&&t.roles.length===1&&t.roles[0].user_id==='uid-1'&&t.roles[0].role==='warehouse','the auth user gets the password; user_roles gets the new user id + role');
  ok(!r.text.includes(PW)&&!JSON.stringify(t.roles).includes(PW)&&!t.log.join().includes(PW),'the password is never echoed back, stored in user_roles or logged');
  ok(r.res.headers.get('cache-control')==='no-store','answer is not cacheable');
  ok(JSON.stringify(t.roles[0].perms)==='[]','no perms sent -> empty list: the database guard fills the role template');
  t=mk('admin');r=await t.call({...good,perms:['plans.view','parts.view','plans.view']});
  ok(JSON.stringify(t.roles[0].perms)===JSON.stringify(['plans.view','parts.view']),'perms sent by the page are accepted when they are known keys (duplicates dropped)');
  t=mk('admin');r=await t.call({...good,role:'admin',perms:['plans.view']});
  ok(r.status===200&&JSON.stringify(t.roles[0].perms)===JSON.stringify(ALL_PERMS),'admin role always gets every permission');
  ok(ALL_PERMS.length===15&&JSON.stringify(ROLES)===JSON.stringify(['admin','logistics','warehouse','viewer']),'15 permission keys and 4 roles (same as the SQL)');

  for(const who of ['logistics','warehouse','viewer','none']){t=mk(who);r=await t.call(good);ok(r.status===403&&t.log.length===0,who+': 403, nothing created');}
  t=mk(null);r=await t.call(good);ok(r.status===401&&t.log.length===0,'not signed in: 401, nothing created');
  t=mk('admin');r=await t.call(good,'GET');ok(r.status===405,'GET -> 405');
  r=await t.call('{not json');ok(r.status===400&&r.j.error==='bad_json','bad JSON -> 400');
  r=await t.call({...good,action:'delete'});ok(r.status===400&&t.log.length===0,'unknown action -> 400');
  r=await t.call(good,'OPTIONS');ok(r.status===204&&r.res.headers.get('access-control-allow-origin')==='https://nattapongfc11-max.github.io','CORS preflight allows the site origin');
  r=await t.call(good,'OPTIONS',{origin:'https://ptm-warehouse.github.io'});ok(r.status===204&&r.res.headers.get('access-control-allow-origin')==='https://ptm-warehouse.github.io','v3.29: the new GitHub Organization address (ptm-warehouse.github.io) is allowed too');
  r=await t.call({...good},'POST',{origin:'https://evil.test'});ok(r.res.headers.get('access-control-allow-origin')==='https://nattapongfc11-max.github.io','a foreign origin is never echoed back');

  // validation: nothing is created for invalid input
  const invalid=[['no e-mail',{email:''}],['e-mail without @',{email:'abc.company.com'}],['e-mail with space',{email:'a b@c.com'}],['e-mail too long',{email:'a'.repeat(250)+'@c.com'}],['password too short',{password:'Ab1'}],['password only letters',{password:'abcdefghij'}],['password only digits',{password:'123456789'}],['password with space',{password:'abc 12345678'}],['password too long',{password:'a1'.repeat(40)}],['no password',{password:undefined}],['password not a string',{password:12345678}],['unknown role',{role:'superuser'}],['no role',{role:undefined}],['unknown permission',{perms:['plans.view','db.drop']}],['perms not a list',{perms:'plans.view'}]];
  for(const [name,over] of invalid){t=mk('admin');r=await t.call({...good,...over});ok(r.status===400&&t.log.length===0&&r.j.message,'invalid input ('+name+') -> 400, nothing created');}
  ok(validEmail('a@b.co')&&!validEmail('a@b')&&!validEmail('@b.co')&&!validEmail('a@@b.co'),'validEmail');
  ok(passwordProblem('Abcdef12')===''&&passwordProblem('Abc12')!==''&&passwordProblem('')!=='','passwordProblem');

  // failures
  t=mk('admin',{users:new Map([['new.user@company.com',{id:'x'}]])});r=await t.call(good);
  ok(r.status===409&&r.j.error==='exists'&&!t.log.some(x=>x.startsWith('role')),'e-mail already has an account -> 409, no role written');
  t=mk('admin',{createError:'weak_password'});r=await t.call(good);ok(r.status===400&&/รหัสผ่าน/.test(r.j.message),'Supabase rejects the password -> 400 with a clear message');
  t=mk('admin',{createError:'other'});r=await t.call(good);ok(r.status===502&&!r.text.includes(PW),'other Auth error -> 502 (no details leaked)');
  t=mk('admin',{createThrows:true});r=await t.call(good);ok(r.status===502&&t.roles.length===0,'Auth unreachable -> 502');
  t=mk('admin',{roleError:'rls'});r=await t.call(good);
  ok(r.status===500&&r.j.error==='role_not_saved'&&t.log.includes('delete uid-1')&&t.users.size===0&&/ลองใหม่/.test(r.j.message),'role could not be saved -> the new account is removed again (nothing half-created) and the admin may retry');
  t=mk('admin',{roleThrows:true,deleteThrows:true});r=await t.call(good);ok(r.status===500&&/รออนุมัติ/.test(r.j.message),'role AND undo failed -> message tells the admin the account waits in "รออนุมัติ"');
  t=mk('admin',{noAdmin:true});r=await t.call(good);ok(r.status===503&&r.j.error==='not_configured'&&t.log.length===0,'no service-role key inside the function -> 503 with a hint, nothing created');
  t=mk('admin');r=await t.call({action:'status'});ok(r.status===200&&r.j.configured===true,'status: configured');
  t=mk('viewer');r=await t.call({action:'status'});ok(r.status===403,'status: admin only');

  // source checks: the service-role key stays inside the function
  const idx=fs.readFileSync(path.join(root,'supabase','functions','users','index.ts'),'utf8');
  ok(/SUPABASE_SERVICE_ROLE_KEY/.test(idx)&&!/service_role|SERVICE_ROLE/i.test(html)&&!/service_role|SERVICE_ROLE/i.test(sbjs),'service-role key is read only inside the Edge Function, never in the page / supabase.js');
  ok(/email_confirm: true/.test(idx)&&/from\('user_roles'\)\.upsert/.test(idx)&&/Authorization: authz/.test(idx),'account is created confirmed; the role is written AS THE CALLER (database guards stay in force)');
  ok(!/console\.(log|error|warn)/.test(idx+fs.readFileSync(path.join(root,'supabase','functions','users','handler.mjs'),'utf8')),'no console logging in the function (passwords can never reach the logs)');

  // ---------------------------------------------------------------- supabase.js: clcAdmin.createUser
  async function scen(fetchImpl){
    const dm=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const x=dm.window,calls=[];x.alert=()=>{};x.confirm=()=>true;
    const q=()=>{const o={select(){return o},order(){return o},range(){return Promise.resolve({data:[],error:null})},eq(){return o},maybeSingle(){return Promise.resolve({data:{role:'admin',perms:ALL_PERMS},error:null})},insert(){return Promise.resolve({error:null})},upsert(){return Promise.resolve({error:null})},delete(){return o},then(f){return Promise.resolve({data:[],error:null}).then(f)}};return o};
    x.supabase={createClient:()=>({from:q,rpc(){return Promise.resolve({data:[],error:null})},auth:{getSession:async()=>({data:{session:{user:{id:'u1'},access_token:'TOK'}}}),onAuthStateChange(){},signOut:async()=>{}},channel(){const c={on(){return c},subscribe(){return c}};return c},removeChannel(){}})};
    x.fetch=async(u,o)=>{calls.push({u,o});return fetchImpl(u,o)};
    x.eval(sbjs);await sleep(120);return {x,calls};
  }
  const resp=(status,j)=>({ok:status>=200&&status<300,status,json:async()=>j});
  let S=await scen(()=>resp(200,{ok:true,user_id:'u9',email:'a@b.co',role:'viewer'}));
  let out=await S.x.clcAdmin.createUser({email:'a@b.co',password:PW,role:'viewer',perms:['plans.view']});
  const c0=S.calls[0],b0=JSON.parse(c0.o.body);
  ok(out.ok&&/\/functions\/v1\/users$/.test(c0.u)&&c0.o.method==='POST'&&c0.o.headers.Authorization==='Bearer TOK'&&b0.action==='create'&&b0.email==='a@b.co'&&b0.password===PW&&b0.role==='viewer'&&JSON.stringify(b0.perms)==='["plans.view"]','clcAdmin.createUser posts to the "users" function with the admin\'s own token');
  S=await scen(()=>resp(404,{code:'NOT_FOUND',message:'Requested function was not found'}));
  let err=await S.x.clcAdmin.createUser({email:'a@b.co',password:PW,role:'viewer'}).catch(e=>e);
  ok(err&&err.message&&err.code==='not_deployed'&&/ยังไม่ได้ deploy/.test(err.message),'function not deployed (404) -> clear message');
  S=await scen(()=>{throw new TypeError('Failed to fetch')});
  err=await S.x.clcAdmin.createUser({email:'a@b.co',password:PW,role:'viewer'}).catch(e=>e);
  ok(err.code==='unreachable'&&/deploy/.test(err.message),'network / CORS failure (typical when the function is missing) -> clear message');
  S=await scen(()=>resp(409,{error:'exists',message:'อีเมลนี้มีบัญชีอยู่แล้ว'}));
  err=await S.x.clcAdmin.createUser({email:'a@b.co',password:PW,role:'viewer'}).catch(e=>e);
  ok(err.status===409&&err.code==='exists'&&/มีบัญชีอยู่แล้ว/.test(err.message),'server message is passed through (409 exists)');
  ok(!JSON.stringify(err).includes(PW)&&!String(err.message).includes(PW),'errors never contain the password');

  // ---------------------------------------------------------------- Users page UI
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
  let confirms=[],confirmAns=true;w.alert=()=>{};w.confirm=m=>{confirms.push(m);return confirmAns};
  await sleep(150);const $=id=>d.getElementById(id),UA=w.eval('UA');
  const T=w.CLC_ROLE_PERMS;
  const created=[];let users=[{user_id:'me',email:'boss@co.test',role:'admin',perms:ALL_PERMS,created_at:'2026-11-01T00:00:00Z',confirmed:true}];let createErr=null;
  w.clcAdmin={me:()=>'me',async listUsers(){return users.map(x=>({...x}))},async saveUser(){},async removeUser(){},async createUser(u){created.push(u);if(createErr)throw new Error(createErr);users.push({user_id:'n'+created.length,email:u.email,role:u.role,perms:u.perms,created_at:'2026-12-01T00:00:00Z',confirmed:true})}};
  d.body.dataset.role='viewer';w.nuOpen();ok(!$('newUserModal').classList.contains('open'),'a non-admin cannot open the dialog');
  d.body.dataset.role='admin';UA.loaded=false;w.showPage('users');await sleep(30);
  ok(!!$('uaNew')&&/สร้าง ID/.test($('uaNew').textContent),'Users page has the "＋ สร้าง ID" button');
  $('uaNew').click();
  ok($('newUserModal').classList.contains('open')&&$('nu_email').value===''&&$('nu_pass').value===''&&$('nu_pass').type==='password'&&$('nu_role').value==='viewer','dialog opens empty; the password box is masked; default role viewer');
  ok(/ค่ามาตรฐานของ role viewer/.test($('nuRoleNote').textContent),'role note names the template');
  $('nu_role').value='admin';w.nuRoleNote();ok(/admin มีสิทธิ์ทั้งหมด/.test($('nuRoleNote').textContent),'role note for admin');$('nu_role').value='viewer';w.nuRoleNote();
  // validation (client side, same rules as the function)
  const save=async(email,pw,role)=>{$('nu_email').value=email;$('nu_pass').value=pw;$('nu_role').value=role||'viewer';created.length=0;await w.nuSave();return $('nuErr').textContent};
  ok(/อีเมลไม่ถูกต้อง/.test(await save('abc','')),'bad e-mail refused');ok(/ระบุรหัสผ่านชั่วคราว/.test(await save('a@b.co','')),'empty password refused');
  ok(/อย่างน้อย 8/.test(await save('a@b.co','Ab1')),'short password refused');ok(/ตัวอักษรและตัวเลข/.test(await save('a@b.co','abcdefghij')),'password needs letters + digits');
  ok(/ช่องว่าง/.test(await save('a@b.co','abc 1234567')),'password with a space refused');ok(created.length===0,'nothing is sent while the form is invalid');
  ok(/มีบัญชีอยู่แล้ว/.test(await save('BOSS@co.test',PW))&&created.length===0,'an e-mail already in the user list is refused before calling the server (case-insensitive)');
  // generate / show / copy
  w.nuGen();const g1=$('nu_pass').value;ok(g1.length===12&&/[A-Za-z]/.test(g1)&&/\d/.test(g1)&&!/[0OIl1]/.test(g1.replace(/1/g,'')) && $('nu_pass').type==='text','"สุ่ม": 12 characters with letters + digits, no look-alikes (0 O I l), shown so the admin can pass it on');
  w.nuGen();ok($('nu_pass').value!==g1&&passwordProblem($('nu_pass').value)==='','each generated password is different and passes the rules');
  let clip='';Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async s=>{clip=s}},configurable:true});await w.nuCopy();ok(clip===$('nu_pass').value,'"คัดลอก" copies the password');
  w.nuToggle();ok($('nu_pass').type==='password'&&$('nuShow').textContent==='Show','show / hide toggle');w.nuToggle();w.nuToggle();
  // success
  $('nu_email').value=' Somchai@Co.test ';$('nu_pass').value=PW;$('nu_role').value='logistics';created.length=0;await w.nuSave();await sleep(30);
  ok(created.length===1&&created[0].email==='somchai@co.test'&&created[0].password===PW&&created[0].role==='logistics'&&JSON.stringify(created[0].perms)===JSON.stringify(T.logistics),'creates the ID with the role\'s default permissions');
  ok(!$('newUserModal').classList.contains('open')&&$('nu_pass').value==='','dialog closes and the password is wiped from the page');
  ok(/สร้าง ID ของ somchai@co\.test เป็น logistics แล้ว/.test($('uaMsg').textContent)&&!$('uaMsg').textContent.includes(PW)&&/somchai@co\.test/.test($('uaTable').textContent),'user list reloads and shows the new user; the message never contains the password');
  ok(!d.body.innerHTML.includes(PW)||[...d.querySelectorAll('input')].every(i=>i.value!==PW),'the password is not left in any field');
  // admin role asks for confirmation
  confirms=[];confirmAns=false;$('nu_email').value='x@co.test';$('nu_pass').value=PW;$('nu_role').value='admin';created.length=0;w.nuOpen();$('nu_email').value='x@co.test';$('nu_pass').value=PW;$('nu_role').value='admin';await w.nuSave();
  ok(confirms.length===1&&/admin/.test(confirms[0])&&created.length===0,'creating an admin asks for confirmation first (cancel = nothing created)');
  confirmAns=true;await w.nuSave();await sleep(30);ok(created.length===1&&created[0].role==='admin'&&created[0].perms.length===15,'confirmed admin: created with all 15 permissions');
  // server error stays in the dialog
  createErr='อีเมลนี้มีบัญชีอยู่แล้ว (server)';w.nuOpen();$('nu_email').value='dup@co.test';$('nu_pass').value=PW;await w.nuSave();
  ok($('newUserModal').classList.contains('open')&&/สร้าง ID ไม่สำเร็จ: อีเมลนี้มีบัญชีอยู่แล้ว \(server\)/.test($('nuErr').textContent)&&!$('nuSave').disabled&&$('nu_pass').value===PW,'server error: shown in the dialog, button usable again, typed values kept for a retry');
  w.nuClose();ok($('nu_pass').value==='','Cancel / ✕ wipes the password');createErr=null;
  w.clcAdmin=undefined;w.nuOpen();$('nu_email').value='q@co.test';$('nu_pass').value=PW;await w.nuSave();ok(/ต้องล็อกอิน/.test($('nuErr').textContent),'without a cloud session: clear message');w.nuClose();

  // ---------------------------------------------------------------- languages
  for(const L of ['en','ja']){
    w.clcSetLang(L);await sleep(40);w.nuOpen();$('nuErr').textContent='อีเมลนี้มีบัญชีอยู่แล้ว — กำหนดสิทธิ์ในตารางผู้ใช้ (หรืออนุมัติในรายการ “รออนุมัติ”)';await sleep(60);
    const txt=[$('newUserModal').textContent,$('uaNew').textContent].join(' | ');
    ok(!/[฀-๿]/.test(txt),L+': Create ID dialog + button have no Thai left'+(/[฀-๿]/.test(txt)?' — '+(txt.match(/[^|]{0,30}[฀-๿][^|]{0,30}/)||[''])[0]:''));
    w.nuClose();
  }
  w.clcSetLang('th');await sleep(30);
  const CL=[S&&0,'ติดต่อฟังก์ชัน users ไม่ได้ — ยังไม่ได้ deploy Edge Function "users" ? (ดู README หัวข้อ Admin สร้าง ID)','ยังไม่ได้ deploy Edge Function "users" (ดู README หัวข้อ Admin สร้าง ID)'].filter(Boolean);
  const allMsgs=[...new Set(MSGS.concat(CL))].filter(m=>/[฀-๿]/.test(m));
  for(const L of ['en','ja']){const left=allMsgs.filter(m=>/[฀-๿]/.test(w.clcTr(m,L)));ok(left.length===0,L+': all '+allMsgs.length+' messages of the function / client have no Thai left'+(left.length?' — '+left[0]:''))}

  // ---------------------------------------------------------------- docs + no production change
  const rd=fs.readFileSync(path.join(root,'README.md'),'utf8');
  ok(/Admin สร้าง ID|Create ID/.test(rd)&&/functions deploy users|deploy.*users/i.test(rd),'README explains the Create ID function and how to deploy it');
  ok(errs.length===0,'no script errors'+(errs.length?': '+errs[0]:''));
  console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
})();
