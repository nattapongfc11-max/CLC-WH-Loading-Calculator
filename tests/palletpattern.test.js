// v3.15: pallet layers are built from STANDARD patterns (Column / Split / Pinwheel / Zones), every row straight, layers interlocked (turned / mirrored)
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://clc.test/'});
const w=dom.window,d=w.document,errs=[];w.addEventListener('error',e=>errs.push(e.message));
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
w.alert=()=>{};w.confirm=()=>true;
const T=(key,model,wd,dd,h,count)=>({key,model,w:wd,d:dd,h,count});
const near=(a,b)=>Math.abs(a-b)<0.02;
const noOverlap=pl=>{for(let i=0;i<pl.length;i++)for(let j=i+1;j<pl.length;j++){const a=pl[i],b=pl[j];if(!(a.x+a.w<=b.x+1e-6||b.x+b.w<=a.x+1e-6||a.y+a.d<=b.y+1e-6||b.y+b.d<=a.y+1e-6))return false}return true};
const inside=pl=>pl.every(p=>p.x>=-3-1e-6&&p.y>=-3-1e-6&&p.x+p.w<=113+1e-6&&p.y+p.d<=113+1e-6);
// every carton starts at the edge of the layer or where another carton ends (no staggered, free-form placing)
const aligned=pl=>{const x0=Math.min(...pl.map(p=>p.x)),y0=Math.min(...pl.map(p=>p.y));return pl.every(p=>(near(p.x,x0)||pl.some(q=>q!==p&&near(q.x+q.w,p.x)))&&(near(p.y,y0)||pl.some(q=>q!==p&&near(q.y+q.d,p.y))))};
const mixGroup=rows=>{w.allocations=rows.map(([m,dd,wd,h,n])=>({shipmentModel:m,packingModel:m,mixGroup:'Mix Pallet 1',skidNo:'Mix Pallet 1',cartonD:dd,cartonW:wd,cartonH:h,ctnNo:n,qtyPallet:n*10}));return w.calculateMixPalletLayouts()[0]};

setTimeout(()=>{
  // ================= 1. the case from the screen: 46.4 x 28.2 cartons, 8 per layer =================
  {const g=mixGroup([['S5250',28.2,46.4,17.3,17]]);
   ok(g.valid&&g.layers===3&&g.stack.map(x=>x.layer.cartons).join()==='8,8,1','46.4 x 28.2 x 17 cartons: layers of 8 + 8 + 1 (the top layer is the incomplete one)');
   const L1=g.stack[0].layer,L2=g.stack[1].layer,L3=g.stack[2].layer;
   ok(L1.pattern==='pinwheel'&&L1.blocks===4&&L1.sym&&L1.overhang<1e-9,'layer 1 is a Pinwheel of 4 blocks of 2 cartons, symmetric, nothing hangs over the pallet ('+L1.spanX.toFixed(1)+' x '+L1.spanY.toFixed(1)+' cm)');
   ok(aligned(L1.placements)&&noOverlap(L1.placements)&&aligned(L2.placements)&&noOverlap(L2.placements),'every row and column is straight (no staggered carton), no overlap');
   ok(L2.turned==='mirror'&&L1.turned===undefined&&JSON.stringify(L1.placements.map(p=>[p.x,p.y,p.w,p.d]))!==JSON.stringify(L2.placements.map(p=>[p.x,p.y,p.w,p.d])),'layer 2 is the mirror image of layer 1 (interlock: the cartons cross the joints of the layer below)');
   ok(L3.cartons===1&&near(L3.placements[0].x+L3.placements[0].w/2,55)&&near(L3.placements[0].y+L3.placements[0].d/2,55),'the single carton of the top layer sits in the middle of the pallet');
  }

  // ================= 2. any size: straight blocks, symmetric, at most 6 blocks, never fewer than before =================
  {let seed=777;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;let tot=0,al=0,sy=0,bl=0,ov=0,out=0;
   for(let k=0;k<200;k++){
     const a=22+Math.floor(rnd()*60),b=15+Math.floor(rnd()*50),r=w.mixPackOneLayer([T('k','K',a,b,20,40)],{k:40}),pl=r.placements;if(!pl.length)continue;tot++;
     if(aligned(pl))al++;if(r.sym)sy++;if(r.blocks<=6)bl++;if(noOverlap(pl))ov++;if(inside(pl))out++;
   }
   ok(al===tot&&ov===tot&&out===tot&&bl===tot,tot+' random carton sizes: every layer straight ('+al+'), no overlap ('+ov+'), inside the 116 x 116 envelope ('+out+'), at most 6 blocks ('+bl+')');
   ok(sy/tot>=.9,Math.round(sy/tot*100)+'% of the layers are symmetric (turned 180° or mirrored they map onto themselves)');
   const cap=[[46.4,28.2,8],[29.6,50.5,8],[60.5,48,4],[61.9,42.8,4],[57,37,6],[40,30,8],[58,58,4],[29,29,16]];
   ok(cap.every(([a,b,n])=>{const r=w.mixPackOneLayer([T('c','C',a,b,25,99)],{c:99});return r.placed===n}),'full layers keep the carton count of the warehouse (8 / 8 / 4 / 4 / 6 / 8 / 4 / 16 for 8 real sizes)');
  }

  // ================= 3. patterns by size =================
  {const L=(a,b,n)=>w.mixPackOneLayer([T('q','Q',a,b,25,n)],{q:n});
   const col=L(37,57,60),pin=L(50.5,29.6,60),sq=L(58,58,60);
   ok(col.pattern==='column'&&col.placed===6&&col.blocks===1,'57 x 37: a plain Column of 6 (2 x 3 grid)');
   ok(pin.pattern==='pinwheel'&&pin.placed===8,'50.5 x 29.6: a Pinwheel of 8 (a straight grid holds only 6)');
   ok(sq.pattern==='column'&&sq.placed===4,'58 x 58: Column 2 x 2');
   const part=L(57,37,3);
   ok(part.placed===3&&part.spanArea<=114*57+1&&part.cogOff<10,'a partial layer (3 of 6) is one compact block in the middle, not spread to the corners');
  }

  // ================= 4. interlock through the whole pallet (3D boxes) =================
  {const g=mixGroup([['A',37,57,25,18]]);   // 3 layers of 6 (Column)
   ok(g.layers===3&&g.stack[0].layer.turned===undefined&&g.stack[1].layer.turned==='turn'&&g.stack[2].layer.turned===undefined,'Column pallet of 3 layers: layer 2 is turned 90°, layer 3 is back to the first direction');
   const a=g.stack[0].layer.placements[0],b=g.stack[1].layer.placements[0];
   ok(near(a.w,b.d)&&near(a.d,b.w),'the turned layer swaps the width and the depth of the cartons');
   const boxes=[];w.s3addPallet((bx,c,m)=>boxes.push({b:bx,m}),{h:g.totalHeight,units:null},g,0,0,0,{sw:.1,swv:.1,pid:1,cargoColor:()=>'#999',maxCartons:90});
   const ct=boxes.filter(x=>x.m&&x.m.k==='carton').map(x=>x.b);
   let overlap3=0;for(let i=0;i<ct.length;i++)for(let j=i+1;j<ct.length;j++){const p=ct[i],q=ct[j];if(p[0]<q[3]-1e-6&&q[0]<p[3]-1e-6&&p[1]<q[4]-1e-6&&q[1]<p[4]-1e-6&&p[2]<q[5]-1e-6&&q[2]<p[5]-1e-6)overlap3++}
   ok(ct.length===18&&overlap3===0,'3D: 18 cartons drawn, no two boxes overlap');
   ok(ct.every(b=>b[0]>=-3-1e-6&&b[1]>=-3-1e-6&&b[3]<=113+1e-6&&b[4]<=113+1e-6),'3D: every carton stays within 3 cm of the 110 x 110 pallet');
   const g2=mixGroup([['A',37,57,25,18]]);
   ok(g2.stack.map(x=>x.layer.cartons).join()==='6,6,6'&&g2.cartons===18,'all 18 cartons placed once');
  }

  // ================= 5. Models in one layer: one straight zone each =================
  {const g=mixGroup([['A',28.2,46.4,17.3,12],['B',37,57,17.3,6]]);
   const placed=g.stack.reduce((s,x)=>s+x.layer.cartons,0),byM={};g.stack.forEach(x=>x.layer.placements.forEach(p=>{byM[p.model]=(byM[p.model]||0)+1}));
   ok(g.valid&&placed===18&&byM.A===12&&byM.B===6,'12 + 6 cartons of two Models: every carton placed exactly once ('+JSON.stringify(byM)+')');
   ok(g.stack.every(x=>noOverlap(x.layer.placements)&&inside(x.layer.placements)&&aligned(x.layer.placements)),'every layer: no overlap, inside the envelope, straight rows');
   const zl=g.stack.find(x=>x.layer.byModel.length>1);
   ok(!zl||zl.layer.pattern==='zones','a layer that holds two Models is made of zones (one straight block per Model)');
  }

  // ================= 6. the screen: pattern chips and the interlock chip =================
  {w.parts=[{model:'S5250',description:'S5250',qtyCarton:10,cartonD:28.2,cartonW:46.4,cartonH:17.3,qtyPallet:240,palletD:110,palletW:110,palletH:99.6,netPC:1,grossCarton:12,grossPallet:900}];
   w.models=[{model:'S5250',planQty:170,actualQty:null,packingModel:'S5250'}];w.generateAllocations();w.allocations.forEach(a=>{a.mixGroup='Mix Pallet 1';a.skidNo='Mix Pallet 1'});w.recalcDerived();w.renderCalc();
   const txt=d.getElementById('mixCalcPanel').innerHTML;
   ok(/>Pinwheel</.test(txt)&&/Mirrored · interlock/.test(txt),'the Mix Pallet card shows the pattern name (Pinwheel) and the interlock chip');
   ok(/Column \/ Split \/ Pinwheel/.test(txt),'the card explains the standard patterns');
  }

  // ================= 7. speed =================
  {const t0=Date.now();let seed=5;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
   const sizes=[[29.6,50.5],[60.5,48],[46.3,28.1],[55,49],[35.8,52],[57,37],[45.2,56.7],[40,30]];
   for(let it=0;it<30;it++){const rows=[];const nt=1+Math.floor(rnd()*3);for(let i=0;i<nt;i++){const s=sizes[Math.floor(rnd()*sizes.length)];rows.push(['M'+i+'_'+it,s[0],s[1],25,5+Math.floor(rnd()*40)])}mixGroup(rows)}
   const ms=Date.now()-t0;ok(ms<6000,'30 random Mix groups packed in '+ms+' ms');
  }

  ok(errs.length===0,'no script errors ('+errs.join('|')+')');
  console.log(fail?fail+' FAILED':'ALL PASSED');process.exit(fail?1:0);
},900);
