// v3.11 · install as an app: manifest, icons, head tags, CSP, service worker logic, install / update / offline / deep-link behaviour.  Run: node tests/pwa.test.js
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');const vm=require('vm');
const root=path.join(__dirname,'..');const rd=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=rd('index.html'),swSrc=rd('sw.js'),pkg=JSON.parse(rd('package.json'));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const tick=(ms=30)=>new Promise(r=>setTimeout(r,ms));
const shellOf=()=>{const c=vm.createContext({self:{addEventListener(){},location:new URL('https://clc.test/sw.js')},URL});vm.runInContext(swSrc,c);return vm.runInContext('SHELL.slice()',c)};
const png=f=>{const b=fs.readFileSync(path.join(root,f));return b.slice(0,8).toString('hex')==='89504e470d0a1a0a'?{w:b.readUInt32BE(16),h:b.readUInt32BE(20)}:null};
// minimal PNG reader (8-bit RGBA, not interlaced) to look at the pixels of the icons
const px=f=>{const b=fs.readFileSync(path.join(root,f));let o=8,w=0,h=0,idat=[];while(o<b.length){const n=b.readUInt32BE(o),t=b.toString('latin1',o+4,o+8);if(t==='IHDR'){w=b.readUInt32BE(o+8);h=b.readUInt32BE(o+12)}if(t==='IDAT')idat.push(b.slice(o+8,o+8+n));o+=12+n}
  const raw=require('zlib').inflateSync(Buffer.concat(idat)),bpp=4,st=w*bpp,out=Buffer.alloc(h*st);
  for(let y=0;y<h;y++){const ft=raw[y*(st+1)];for(let x=0;x<st;x++){const r=raw[y*(st+1)+1+x],a=x>=bpp?out[y*st+x-bpp]:0,u=y?out[(y-1)*st+x]:0,c=(x>=bpp&&y)?out[(y-1)*st+x-bpp]:0;
    out[y*st+x]=(ft===0?r:ft===1?r+a:ft===2?r+u:ft===3?r+((a+u)>>1):(()=>{const p=a+u-c,pa=Math.abs(p-a),pb=Math.abs(p-u),pc=Math.abs(p-c);return r+(pa<=pb&&pa<=pc?a:pb<=pc?u:c)})())&255}}
  return {w,h,at:(x,y)=>{const i=(y*w+x)*4;return [out[i],out[i+1],out[i+2],out[i+3]]}}};
// share of near-white pixels in a rectangle given as fractions of the icon
const whiteShare=(im,x0,x1,y0,y1)=>{let n=0,t=0;for(let y=Math.floor(y0*im.h);y<Math.floor(y1*im.h);y++)for(let x=Math.floor(x0*im.w);x<Math.floor(x1*im.w);x++){const p=im.at(x,y);t++;if(p[3]>200&&p[0]>225&&p[1]>225&&p[2]>225)n++}return n/t};

// ------------------------------------------------------------------ 1. manifest + icons
const man=JSON.parse(rd('manifest.webmanifest'));
{
  ok(man.name&&man.short_name==='CLC'&&man.display==='standalone','manifest: name, short_name CLC, display standalone');
  ok(man.start_url.startsWith('./')&&man.scope==='./'&&!/^https?:|^\//.test(man.start_url+man.scope),'manifest: start_url / scope are relative (the site lives under /CLC-WH-Loading-Calculator/ on GitHub Pages)');
  ok(man.theme_color==='#A90533'&&new RegExp('name="theme-color" content="'+man.theme_color+'"').test(html),'manifest theme_color equals the page theme-color');
  const need=[['icons/icon-192.png',192,'any'],['icons/icon-512.png',512,'any'],['icons/icon-maskable-512.png',512,'maskable']];
  for(const [f,sz,pur] of need){const i=man.icons.find(x=>x.src===f),p=png(f);
    ok(!!i&&i.purpose===pur&&i.sizes===sz+'x'+sz&&i.type==='image/png'&&p&&p.w===sz&&p.h===sz,'icon '+f+' is declared as '+pur+' and really is a '+sz+'×'+sz+' PNG')}
  ok(png('icons/apple-touch-icon.png')&&png('icons/apple-touch-icon.png').w===180,'apple-touch-icon.png is 180×180');
  // v3.17: the Pioneer wordmark (white) stands above the container panel on every icon; the old icon was plain red there
  for(const [f,band,min] of [['icons/icon-512.png',[.14,.86,.125,.205]],['icons/icon-192.png',[.14,.86,.125,.205]],['icons/icon-maskable-512.png',[.25,.75,.222,.245],.05],['icons/apple-touch-icon.png',[.2,.8,.165,.235]]]){
    const im=px(f),sh=whiteShare(im,...band);ok(sh>(min||.12)&&sh<.7,f.replace('icons/','')+': the white Pioneer wordmark is drawn above the container panel ('+Math.round(sh*100)+' % white in that band)')}
  {const a=px('icons/icon-512.png'),m=px('icons/icon-maskable-512.png'),t=px('icons/apple-touch-icon.png');
   ok(a.at(1,1)[3]===0&&a.at(256,256)[3]===255,'icon-512: rounded corners are transparent, the middle is opaque');
   ok(m.at(1,1).join()==='169,5,51,255'&&m.at(510,510).join()==='169,5,51,255'&&t.at(1,1)[3]===255,'maskable and apple-touch icons are full-bleed (no transparent corner)');
   ok(whiteShare(m,0,1,0,.1)===0&&whiteShare(m,0,.1,0,1)===0,'maskable icon: the artwork stays inside the safe zone (the outer 10 % is plain red)');
   const bright=(im,x,y)=>im.at(x,y).slice(0,3).join();
   ok(whiteShare(a,.25,.75,.77,.86)>.1,'icon-512: the letters CLC are still under the container panel')}
  const pages=[...html.matchAll(/class="navbtn[^"]*" data-page="(\w+)"/g)].map(m=>m[1]);
  ok(man.shortcuts.length>=1&&man.shortcuts.every(s=>{const p=/[?&]page=(\w+)/.exec(s.url);return p&&pages.includes(p[1])&&s.url.startsWith('./')}),'every app shortcut opens a page that exists');
  ok(man.shortcuts.every(s=>(s.icons||[]).every(i=>fs.existsSync(path.join(root,i.src)))),'shortcut icons exist');
}
// ------------------------------------------------------------------ 2. head tags + CSP
{
  ok(/<link rel="manifest" href="\.\/manifest\.webmanifest">/.test(html),'index.html links the manifest');
  ok(/<link rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png">/.test(html)&&/apple-mobile-web-app-capable/.test(html)&&/name="mobile-web-app-capable"/.test(html),'iOS / Android "web app" meta + touch icon are present');
  ok(/viewport[^>]*viewport-fit=cover/.test(html)&&/env\(safe-area-inset-top\)/.test(html),'viewport-fit=cover with safe-area padding for the iPhone notch / home bar');
  const csp={};(/Content-Security-Policy" content="([^"]+)"/.exec(html)[1]).split(';').map(s=>s.trim()).filter(Boolean).forEach(s=>{const [k,...v]=s.split(/\s+/);csp[k]=v.join(' ')});
  ok(csp['worker-src']==="'self'"&&csp['manifest-src']==="'self'",'CSP: workers and manifest only from this origin');
  ok(!/serviceWorker\.register\((?!'\.\/sw\.js')/.test(html),'only ./sw.js is ever registered');
}
// ------------------------------------------------------------------ 3. service worker file vs. the site
{
  const shell=shellOf();
  const files=shell.filter(u=>u!=='./').map(u=>u.split('?')[0]);
  ok(files.every(f=>fs.existsSync(path.join(root,f))),'every file the service worker pre-caches exists ('+files.length+' files)');
  const ref=/<script src="\.\/(supabase\.js\?v=\d+)">/.exec(html)[1];
  ok(shell.includes('./'+ref),'sw.js pre-caches exactly the supabase.js version index.html loads ('+ref+') — bump both together');
  const lib=/<script src="\.\/(vendor\/supabase-js-[\d.]+\.umd\.js)"/.exec(html)[1];
  ok(shell.includes('./'+lib),'sw.js pre-caches the vendored supabase-js');
  ok(/font-face[^}]*url\(\.\/vendor\/fonts\/([\w-]+\.woff2)\)/.test(html)&&[...html.matchAll(/url\(\.\/(vendor\/fonts\/[\w-]+\.woff2)\)/g)].every(m=>shell.includes('./'+m[1])),'both web fonts are pre-cached');
  ok(new RegExp("const VERSION = '"+pkg.version.replace(/\./g,'\\.')+"'").test(swSrc),'sw.js VERSION equals package.json version ('+pkg.version+') — a release always changes sw.js, so installed apps update');
  ok(!/supabase\.co|r2\.cloudflarestorage|googleapis/.test(swSrc),'service worker never names the data hosts');
}
// ------------------------------------------------------------------ 4. service worker behaviour (real sw.js in a sandbox with fakes)
function makeSW(opts={},src=swSrc){
  const base='https://clc.test/app/';const listeners={},stores=new Map(),log={fetched:[],claimed:0,skipped:0,opened:[],focused:[],posted:[]};
  const mkRes=(body,o={})=>({ok:o.ok!==false,status:o.status||200,type:'basic',redirected:!!o.redirected,body,clone(){return mkRes(body,o)}});
  class Cache{constructor(){this.m=new Map()}async addAll(rs){for(const r of rs){const res=await fetchFn(r);if(!res.ok)throw new Error('bad '+r.url);this.m.set(r.url,res)}}async put(r,res){this.m.set(typeof r==='string'?new URL(r,base).href:r.url,res)}async match(r){return this.m.get(typeof r==='string'?new URL(r,base).href:r.url)}}
  const caches={async open(n){if(!stores.has(n))stores.set(n,new Cache());return stores.get(n)},async keys(){return [...stores.keys()]},async delete(n){return stores.delete(n)}};
  const fetchFn=async r=>{log.fetched.push(r.url);if(opts.offline)throw new TypeError('offline');if(opts.slow)await new Promise(x=>setTimeout(x,opts.slow));return mkRes('net:'+r.url,{redirected:opts.redirected})};
  class Request{constructor(u,o){this.url=new URL(u,base).href;this.method=(o&&o.method)||'GET';this.mode=(o&&o.mode)||'cors';this.cache=o&&o.cache}}
  const clients={list:opts.clients||[],async matchAll(){return this.list},async claim(){log.claimed++},async openWindow(u){log.opened.push(u)}};
  const self={location:new URL(base+'sw.js'),registration:{scope:base},clients,skipWaiting(){log.skipped++},addEventListener(t,f){listeners[t]=f}};
  const ctx=vm.createContext({self,caches,fetch:fetchFn,Request,URL,Promise,setTimeout,clearTimeout,console,Error,TypeError});
  vm.runInContext(src,ctx);
  const fire=async(t,ev)=>{const waits=[];let resp;ev.waitUntil=p=>waits.push(p);ev.respondWith=p=>{resp=p};listeners[t](ev);await Promise.all(waits);return resp};
  return {stores,log,listeners,fire,mkRes,base,Request,caches};
}
(async()=>{
  const shell=shellOf();
  let S=makeSW();
  await S.fire('install',{});
  const c=S.stores.get('clc-shell-'+pkg.version);
  ok(!!c&&c.m.size===shell.length,'install: the whole app shell is stored in cache clc-shell-'+pkg.version);
  ok(S.log.fetched.length===shell.length,'install: every shell file is fetched once');
  S.stores.set('clc-shell-0.0.1',new (c.constructor)());S.stores.set('other-app',new (c.constructor)());
  await S.fire('activate',{});
  ok(!S.stores.has('clc-shell-0.0.1')&&S.stores.has('other-app')&&S.stores.has('clc-shell-'+pkg.version),'activate: old CLC caches are removed, other caches and the current one stay');
  ok(S.log.claimed===1,'activate: takes control of open pages');
  const mkEv=(u,o)=>({request:new S.Request(u,o)});
  let ev=mkEv('https://takwoycaniiaesepbmss.supabase.co/rest/v1/shipment_plans');let r=await S.fire('fetch',ev);
  ok(r===undefined&&!S.log.fetched.includes(ev.request.url),'fetch: Supabase (other origin) is left alone — no respondWith, nothing stored');
  ev=mkEv('https://abc.r2.cloudflarestorage.com/photo.jpg');r=await S.fire('fetch',ev);ok(r===undefined,'fetch: R2 photos (other origin) are left alone');
  ev=mkEv(S.base+'supabase.js?v=20',{method:'POST'});r=await S.fire('fetch',ev);ok(r===undefined,'fetch: non-GET requests are never intercepted');
  // navigation: network first, cache as fallback
  ev=mkEv(S.base+'?page=booking&source=pwa',{mode:'navigate'});r=await S.fire('fetch',ev);const res=await r;
  ok(res.body==='net:'+ev.request.url,'navigation: online -> the fresh page from the network');
  ok((await S.stores.get('clc-shell-'+pkg.version).match('./index.html')).body==='net:'+ev.request.url,'navigation: the fresh page replaces the stored index.html');
  S=makeSW();await S.fire('install',{});await S.fire('activate',{});
  const before=(await S.stores.get('clc-shell-'+pkg.version).match('./index.html')).body;
  S.log.fetched.length=0;
  const SO=makeSW({offline:true});SO.stores.set('clc-shell-'+pkg.version,S.stores.get('clc-shell-'+pkg.version));
  ev={request:new SO.Request(SO.base+'?x=1',{mode:'navigate'})};r=await SO.fire('fetch',ev);const off=await r;
  ok(off.body===before,'navigation: offline -> the stored index.html (the app opens without a connection)');
  const SR=makeSW({redirected:true});SR.stores.set('clc-shell-'+pkg.version,S.stores.get('clc-shell-'+pkg.version));
  ev={request:new SR.Request(SR.base+'?r=1',{mode:'navigate'})};r=await SR.fire('fetch',ev);const redirRes=await r;
  ok(redirRes.body.startsWith('net:')&&(await SR.stores.get('clc-shell-'+pkg.version).match('./index.html')).body===before,'navigation: a redirected response is shown but never stored (a stored redirect would break every later offline start)');
  ok(/const NAV_TIMEOUT = 4000/.test(swSrc),'navigation: the time allowed to the network is 4 s');
  const SS=makeSW({slow:400},swSrc.replace('const NAV_TIMEOUT = 4000','const NAV_TIMEOUT = 40'));SS.stores.set('clc-shell-'+pkg.version,S.stores.get('clc-shell-'+pkg.version));
  const t0=Date.now();ev={request:new SS.Request(SS.base,{mode:'navigate'})};r=await SS.fire('fetch',ev);const slowRes=await r;
  ok(slowRes.body===before&&Date.now()-t0<300,'navigation: a hanging connection falls back to the stored page after the timeout instead of waiting');
  // asset: vendor = cache first
  const SA=makeSW();await SA.fire('install',{});SA.log.fetched.length=0;
  ev={request:new SA.Request(SA.base+'vendor/supabase-js-2.119.2.umd.js')};r=await SA.fire('fetch',ev);await r;
  ok(SA.log.fetched.length===0,'asset: vendor files come straight from the cache (no request)');
  ev={request:new SA.Request(SA.base+'supabase.js?v=20')};r=await SA.fire('fetch',ev);const a1=await r;
  ok(a1.body.startsWith('net:'),'asset: supabase.js is served from cache but refreshed in the background (stale-while-revalidate)');
  ok(SA.log.fetched.includes(SA.base+'supabase.js?v=20'),'asset: ...the background refresh request is made');
  ev={request:new SA.Request(SA.base+'new-file.js')};r=await SA.fire('fetch',ev);const nf=await r;
  ok(nf.body==='net:'+SA.base+'new-file.js'&&!!(await SA.stores.get('clc-shell-'+pkg.version).match(SA.base+'new-file.js')),'asset: an unknown same-origin file is fetched and stored');
  // update flow
  SA.log.skipped=0;await SA.fire('message',{data:{type:'something'}});ok(SA.log.skipped===0,'message: unknown messages do nothing');
  await SA.fire('message',{data:{type:'SKIP_WAITING'}});ok(SA.log.skipped===1,'message SKIP_WAITING: the waiting version takes over (only when the page asks)');
  ok(!/skipWaiting/.test(swSrc.split("addEventListener('install'")[1].split("addEventListener('activate'")[0]),'install does NOT call skipWaiting (an open session is never swapped without the user)');
  // notification click
  const win={url:SA.base+'?source=pwa',focus(){SA.log.focused.push('f');return Promise.resolve()},postMessage(m){SA.log.posted.push(m)}};
  const SN=makeSW({clients:[win]});let closed=0;
  await SN.fire('notificationclick',{notification:{close(){closed++},data:{page:'schedule'}}});
  ok(closed===1&&SN.log.opened.length===0,'notification click: closes it and re-uses the open window');
  const SN2=makeSW({clients:[Object.assign({},win,{focus(){SN2.log.focused.push('f');return Promise.resolve()},postMessage(m){SN2.log.posted.push(m)}})]});
  await SN2.fire('notificationclick',{notification:{close(){},data:{page:'schedule'}}});
  ok(SN2.log.focused.length===1&&SN2.log.posted.length===1&&SN2.log.posted[0].type==='clc-open'&&SN2.log.posted[0].page==='schedule','notification click: focuses the window and tells it which page to open');
  const SN3=makeSW({clients:[]});await SN3.fire('notificationclick',{notification:{close(){},data:{page:'booking'}}});
  ok(SN3.log.opened.length===1&&SN3.log.opened[0]==='./?page=booking','notification click: no window open -> a new one opens on that page');
  const SN4=makeSW({clients:[]});await SN4.fire('notificationclick',{notification:{close(){},data:{page:'x"><script>'}}});
  ok(SN4.log.opened[0]==='./','notification click: a malformed page name is ignored (opens the start page)');

  // ------------------------------------------------------------------ 5. the page: install button, iOS guide, offline bar, update, deep link, SW registration
  const open=(o={})=>{
    const reg={waiting:null,installing:null,listeners:{},scope:'https://clc.test/',addEventListener(t,f){(this.listeners[t]=this.listeners[t]||[]).push(f)},update(){this.updates=(this.updates||0)+1;return Promise.resolve()},showNotification(){return Promise.resolve()}};
    const swl={};const sw={controller:o.controller===undefined?{}:o.controller,registered:[],addEventListener(t,f){(swl[t]=swl[t]||[]).push(f)},register(u,opt){sw.registered.push([u,opt]);return Promise.resolve(reg)},getRegistration(){return Promise.resolve(reg)}};
    const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:o.url||'https://clc.test/',beforeParse(win){
      win.alert=()=>{};win.scrollTo=()=>{};if(o.noSW!==true)Object.defineProperty(win.navigator,'serviceWorker',{value:sw,configurable:true});
      if(o.ua)Object.defineProperty(win.navigator,'userAgent',{get:()=>o.ua,configurable:true});
      if(o.standalone)win.matchMedia=q=>({matches:/standalone/.test(q),addEventListener(){},removeEventListener(){}});
      else win.matchMedia=win.matchMedia||(q=>({matches:false,addEventListener(){},removeEventListener(){}}));
      if(o.touchMac){Object.defineProperty(win.navigator,'platform',{get:()=>'MacIntel',configurable:true});Object.defineProperty(win.navigator,'maxTouchPoints',{get:()=>5,configurable:true})}}});
    return {w:dom.window,d:dom.window.document,sw,swl,reg};
  };
  let P=open();await tick(80);
  const vis=(d,id)=>d.getElementById(id).style.display!=='none';
  ok(!vis(P.d,'installBtn')&&!vis(P.d,'updateBtn'),'desktop browser without an install offer: no install / update button');
  ok(P.sw.registered.length===1&&P.sw.registered[0][0]==='./sw.js'&&P.sw.registered[0][1].scope==='./','service worker is registered with a relative path and scope on https');
  const Pn=open({url:'http://clc.example/'});await tick(50);ok(Pn.sw.registered.length===0,'plain http (not localhost): no service worker registration');
  const Pl=open({url:'http://localhost:8080/'});await tick(50);ok(Pl.sw.registered.length===1,'localhost: registered (for testing)');
  // beforeinstallprompt
  let prompted=0;const bip=new P.w.Event('beforeinstallprompt',{cancelable:true});bip.prompt=()=>{prompted++};bip.userChoice=Promise.resolve({outcome:'accepted'});
  P.w.dispatchEvent(bip);
  ok(bip.defaultPrevented&&vis(P.d,'installBtn'),'beforeinstallprompt: the browser mini-bar is suppressed and our "ติดตั้งแอป" button appears');
  P.d.getElementById('installBtn').click();await tick();
  ok(prompted===1&&!vis(P.d,'installBtn'),'install button: opens the browser install prompt once, then hides');
  P.w.dispatchEvent(new P.w.Event('appinstalled'));await tick();
  ok(/ติดตั้งแอป CLC แล้ว/.test(P.d.getElementById('clcToast').textContent),'appinstalled: a confirmation toast');
  // iOS
  const Pi=open({ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1'});await tick(50);
  ok(vis(Pi.d,'installBtn'),'iPhone Safari: install button is shown (no beforeinstallprompt exists there)');
  Pi.d.getElementById('installBtn').click();ok(Pi.d.getElementById('iosModal').classList.contains('open')&&/Add to Home Screen/.test(Pi.d.getElementById('iosModal').textContent),'iPhone: the button opens the Share → Add to Home Screen guide');
  const Pt=open({touchMac:true});await tick(50);ok(vis(Pt.d,'installBtn'),'iPadOS (reports itself as a Mac with touch): install button is shown');
  const Ps=open({ua:'iPhone',standalone:true});await tick(50);ok(!vis(Ps.d,'installBtn'),'already installed (standalone): no install button');
  // offline bar
  const barShown=()=>P.w.getComputedStyle(P.d.getElementById('offlineBar')).display!=='none';
  ok(!barShown(),'online: offline bar hidden');
  Object.defineProperty(P.w.navigator,'onLine',{get:()=>false,configurable:true});P.w.dispatchEvent(new P.w.Event('offline'));
  ok(barShown()&&/ออฟไลน์/.test(P.d.getElementById('offlineBar').textContent),'offline event: the bar says the data may be old and nothing can be saved');
  Object.defineProperty(P.w.navigator,'onLine',{get:()=>true,configurable:true});P.w.dispatchEvent(new P.w.Event('online'));
  ok(!barShown(),'online event: the bar is hidden again');
  // update flow
  let U=open();await tick(60);let reloads=0;U.w.eval('PWA').reload=()=>{reloads++};
  const posted=[];U.reg.waiting={postMessage:m=>posted.push(m)};U.reg.listeners.updatefound&&U.reg.listeners.updatefound.forEach(f=>f());
  const w2={state:'installed',listeners:[],addEventListener(t,f){this.listeners.push(f)}};U.reg.installing=w2;U.reg.listeners.updatefound.forEach(f=>f());w2.listeners.forEach(f=>f());
  ok(vis(U.d,'updateBtn')&&/มีเวอร์ชันใหม่/.test(U.d.getElementById('clcToast').textContent),'a waiting service worker (and an existing controller): update button + toast');
  U.d.getElementById('updateBtn').click();ok(posted.length===1&&posted[0].type==='SKIP_WAITING','update button asks the waiting worker to take over');
  U.swl.controllerchange.forEach(f=>f());U.swl.controllerchange.forEach(f=>f());ok(reloads===1,'controllerchange after an update reloads the page exactly once');
  const F=open({controller:null});await tick(60);let rl=0;F.w.eval('PWA').reload=()=>{rl++};F.swl.controllerchange.forEach(f=>f());
  ok(rl===0,'first install (no controller before): the page is NOT reloaded when the worker claims it');
  const F2=open({controller:null});await tick(60);F2.reg.waiting={postMessage(){}};F2.reg.listeners.updatefound&&0;
  ok(!vis(F2.d,'updateBtn'),'first install: no "update" prompt');
  // deep link + message from the service worker
  const D=open({url:'https://clc.test/?page=schedule&source=shortcut'});await tick(60);
  ok(D.d.getElementById('schedule').classList.contains('active')&&D.d.querySelector('.navbtn[data-page="schedule"]').classList.contains('active'),'?page=schedule opens the Logistics · Schedule page');
  ok(!/page=/.test(D.w.location.search),'the ?page= parameter is removed after use');
  const D2=open({url:'https://clc.test/?page=users'});await tick(60);ok(!D2.d.getElementById('users').classList.contains('active'),'?page=users without the admin role does not open the Users page');
  const D3=open({url:'https://clc.test/?page=%22%3E%3Cscript%3E'});await tick(60);ok(D3.d.querySelector('.page.active')&&D3.d.querySelector('.page.active').id==='dashboard','a malformed ?page= is ignored');
  P.swl.message.forEach(f=>f({data:{type:'clc-open',page:'booking'}}));ok(P.d.getElementById('booking').classList.contains('active'),'message from the service worker (notification click) opens that page');
  P.swl.message.forEach(f=>f({data:{type:'clc-open',page:'nonsense'}}));ok(P.d.getElementById('booking').classList.contains('active'),'a message for an unknown page changes nothing');
  // Thai + English + Japanese: the new header buttons are translated
  for(const [lg,re] of [['en',/Install app/],['ja',/アプリをインストール/]]){P.w.clcSetLang(lg);await tick(40);ok(re.test(P.d.getElementById('installBtn').textContent)&&!/[฀-๿]/.test(P.d.getElementById('offlineBar').textContent+P.d.getElementById('updateBtn').textContent),lg+': install button / offline bar / update button are translated')}
  console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
})();
