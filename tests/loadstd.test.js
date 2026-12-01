// v3.14 · Carton Container Loading Standard (rule set CLC-STD-1.0) · engine tests.
// The expected values are the ones printed in Section 14 of the standard (Examples A, B, C1–C3, D1) — hand-checked there, NOT taken from this code.
// Run: node tests/loadstd.test.js
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const a=html.indexOf('/*LOADSTD-BEGIN*/'),b=html.indexOf('/*LOADSTD-END*/');
if(a<0||b<0){console.log('FAIL engine markers not found in index.html');process.exit(1)}
const LS=new Function(html.slice(a,b)+';return LoadStd')();
let fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fail++};
const near=(x,y,t)=>Math.abs(x-y)<=(t===undefined?1e-6:t);
const res=(r,id)=>r.checks.find(c=>c.id===id);
const verdicts=r=>r.checks.map(c=>c.result).join(',');
const P='PASS',W='WARNING',F='FAIL';

// common assumptions of Section 14: unit-level container data, clearance 0 (entered), route/terminal/vessel limit = rating, loading by hand or conveyor, reserve 300 kg
const rules=(c,extra)=>Object.assign({clrL:0,clrW:0,clrH:0,clrDoor:0,reserve:300,dun:0,sec:0,equip:'manual',limRoad:c.rating,limTerm:c.rating,limVessel:c.rating,secStatus:'',secRef:'',doorProtected:false},extra||{});
const U=type=>LS.container(type,{confirmed:true});

console.log('--- Container master (Section 4)');
{const c20=U('20GP'),c40=U('40GP'),hc=U('40HC');
 ok(c20.payload===28180&&c40.payload===28750&&hc.payload===28600,'payload P = R − T: 28,180 · 28,750 · 28,600 kg');
 ok(near(c20.floor,13.88,.005)&&near(c40.floor,28.30,.005)&&near(hc.floor,28.28,.005),'floor area 13.88 · 28.30 · 28.28 m²');
 ok(Math.round(c20.qref)===2031&&Math.round(c40.qref)===1016&&Math.round(hc.qref)===1011,'q_ref = P ÷ floor area: 2,031 · 1,016 · 1,011 kg/m²');
 ok(near(c20.volume,33.21,.005)&&near(hc.volume,76.34,.005),'interior volume 33.21 m³ (20 GP) · 76.34 m³ (40 HC)');
 ok(LS.container('40HC',{}).source==='TYPE_DEFAULT'&&c20.source==='UNIT','without the unit\'s own record the source is TYPE_DEFAULT; confirmed unit data is UNIT');
 const ov=LS.container('40HC',{tare:3850,rating:30000,confirmed:true});ok(ov.tare===3850&&ov.payload===26150,'the unit\'s plate overrides the type default (tare 3,850 · R 30,000 → P 26,150)');
 const x45=LS.container('45HC',{L:13550,W:2350,H:2690});ok(x45.payload===null&&x45.qref===null&&x45.rating===null,'a type with no master data (45HC) has no payload until the unit\'s plate is entered — nothing is guessed');
}

console.log('--- Example A · 20 GP · strength-limited');
const cA=U('20GP'),A={id:'A',l:500,w:400,h:300,m:14.0,restr:'upright-turn',stackable:'yes',bct:2000,sf:4,status:'APPROVED'},rA=rules(cA,{dun:120});
const capA=LS.capacity(cA,rA,A);
ok(near(capA.cbm,0.06,1e-9)&&capA.theoretical===553,'F1 carton 0.06 m³ · theoretical 553 (report only)');
ok(capA.single.find(s=>s.id==='O1').n===55&&capA.single.find(s=>s.id==='O2').n===56,'one orientation: 500 along = 11 × 5 = 55 · 400 along = 14 × 4 = 56');
ok(capA.mixedLayer===64&&capA.best.kind==='P2'&&capA.nLayer===64,'column-mixed: 64 per layer (+14.3 % on 56)');
ok(capA.layersGeo===7&&capA.best.h*capA.layersGeo===2100,'height: 7 layers, 7 × 300 = 2,100 mm');
ok(capA.nGeo===448,'N_geo = 64 × 7 = 448');
ok(near(A.m*LS.G,137.3,.05)&&capA.nBCT===4,'m·g = 137.3 N, allowed 500 N → n_BCT = 4');
ok(capA.nStr===256&&capA.nWt===1982,'N_str = 64 × 4 = 256 · N_wt = floor((28,180 − 120 − 300) ÷ 14.0) = 1,982');
ok(capA.nFinal===256&&capA.limiting.join()==='strength','N_final = min(448, 1,982, 256) = 256, strength-limited');
{const L=LS.singleLayout(cA,rA,A,capA,capA.nFinal),r=LS.evaluate({container:cA,rules:rA,skus:{A},cartons:L}),m=r.metrics;
 ok(L.length===256&&near(m.cargo,3584)&&near(m.gross,6004),'F7 cargo 256 × 14.0 = 3,584 kg · G = 2,300 + 3,584 + 120 = 6,004 kg');
 ok(near(m.uw,13.1,.05)&&near(m.uv,46.3,.05),'F8 weight utilisation 13.1 % · F9 volume utilisation 46.3 %');
 ok(near(m.qmax,280,.5),'F10 floor load 4 × 14.0 ÷ (0.5 × 0.4) = 280 kg/m² against q_ref 2,031');
 ok(near(m.cg.x,2783,.5)&&near(m.ex,-2.8,.05)&&near(m.ey,0,.05)&&near(m.cgz,600,.5),'F11 CG_x 2,783 mm · e_x −2.8 % · e_y 0.0 % · CG_z 600 mm');
 ok(near(m.rvol,17.85,.005)&&near(m.rpay,24476,.5),'F12 R_vol 17.85 m³ · R_pay 24,476 kg');
 ok(near(m.sFront,51.6,.05),'front-half mass 51.6 %');
 ok(verdicts(r)===[P,P,P,P,P,P,P,P,W,P].join(),'validations V1..V10: all PASS except V9 WARNING (securing UNVERIFIED) — '+verdicts(r));
 ok(res(r,'V5').result===P&&near(m.maxCartonLoad,412,.5)&&near(m.maxCartonAllowed,500,1e-9),'V5 PASS: 412 N ≤ 500 N');
 ok(res(r,'V2').result===P&&m.doorFace===1200&&m.doorLimit===2292,'V2 PASS: the door-end face of the planned load is 1,200 mm (4 layers); the geometric 7 layers = 2,100 mm in the standard also clears 2,292 mm');
 ok(res(r,'V3').result===P&&near(m.payloadUsed,3704)&&res(r,'V4').result===P&&near(m.gross,6004),'V3 PASS (3,704 ≤ 27,880) · V4 PASS (6,004 ≤ 30,480)');
 ok(r.overall===W&&res(r,'V9').code==='V09-W-001','overall WARNING; the open item is V09-W-001');
 // securing closed (calculation recorded, door end protected) -> nothing left open -> PASS
 const r2=LS.evaluate({container:cA,rules:rules(cA,{dun:120,secStatus:'SECURED',secRef:'SEC-001',doorProtected:true}),skus:{A},cartons:L});
 ok(r2.overall===P&&verdicts(r2)===Array(10).fill(P).join(),'with V9 closed (SECURED, record SEC-001, door end protected) every check is PASS — a PASS exists once every critical input exists');
}
console.log('--- Example A · BCT sensitivity');
[[1500,3,3,192,'strength'],[2000,4,4,256,'strength'],[3000,6,6,384,'strength'],[4000,8,7,448,'geometry']].forEach(t=>{
  const c=LS.capacity(cA,rA,Object.assign({},A,{bct:t[0]}));
  ok(c.nBCT===t[1]&&Math.min(c.nBCT,c.layersGeo)===t[2]&&c.nFinal===t[3]&&c.limiting[0]===t[4],'BCT '+t[0]+' N → n_BCT '+t[1]+' · layers used '+t[2]+' · '+t[3]+' cartons · '+t[4]+'-limited')});
{const nb=Object.assign({},A,{bct:null}),c=LS.capacity(cA,rA,nb),L=LS.singleLayout(cA,rA,nb,c,c.nFinal),r=LS.evaluate({container:cA,rules:rA,skus:{A:nb},cartons:L});
 ok(c.nFinal===64&&c.topOnly&&c.nBCT===1,'BCT missing: 64 cartons, 1 layer, top of stack only');
 ok(res(r,'V5').result===W&&res(r,'V5').code==='V05-W-002'&&/BCT missing for A; limited to top of stack/.test(res(r,'V5').reasons[0].text),'V05-W-002 "BCT missing for A; limited to top of stack"');
 const two=LS.evaluate({container:cA,rules:rA,skus:{A:nb},cartons:LS.singleLayout(cA,rA,nb,{best:c.best},128)});
 ok(res(two,'V5').result===F&&res(two,'V5').code==='V05-F-002','a second layer on a carton without BCT is FAIL V05-F-002, not a guess');
 const nosf=LS.capacity(cA,rA,Object.assign({},A,{sf:null}));ok(nosf.nFinal===64&&nosf.topOnly,'a missing safety factor is treated the same way: no default SF');
 const no=LS.capacity(cA,rA,Object.assign({},A,{stackable:'no'}));ok(no.nFinal===64&&no.topOnly&&no.topWhy==='no-stack','stackable = no: top of stack only');
}
{const c7=LS.capacity(cA,rA,A),L=LS.singleLayout(cA,rA,A,{best:c7.best},448),r=LS.evaluate({container:cA,rules:rA,skus:{A},cartons:L});
 ok(res(r,'V5').result===F&&res(r,'V5').code==='V05-F-001'&&near(r.metrics.maxCartonLoad,6*137.3,1),'7 layers of 14 kg cartons on BCT 2,000 / SF 4: bottom load 824 N > 500 N → FAIL V05-F-001');
}

console.log('--- Example B · 40 HC · weight-limited');
const cB=U('40HC'),B={id:'B',l:400,w:300,h:250,m:22.0,restr:'upright-turn',stackable:'yes',bct:6000,sf:4,status:'APPROVED'},rB=rules(cB,{dun:150}),capB=LS.capacity(cB,rB,B);
ok(near(capB.cbm,0.03,1e-9)&&capB.theoretical===2544,'carton 0.03 m³ · theoretical 2,544');
ok(capB.single.find(s=>s.id==='O1').n===210&&capB.single.find(s=>s.id==='O2').n===200,'one orientation: 210 or 200 per layer');
ok(capB.mixedLayer===230&&capB.nLayer===230,'column-mixed: 230 per layer (+9.5 % on 210)');
ok(capB.layersGeo===10&&capB.nGeo===2300,'10 layers (10 × 250 = 2,500 ≤ door 2,597) · N_geo 2,300');
ok(near(B.m*LS.G,215.7,.05)&&capB.nBCT===7&&capB.nStr===1610,'m·g = 215.7 N · n_BCT 7 · N_str 1,610');
ok(capB.nWt===1279&&capB.nFinal===1279&&capB.limiting.join()==='weight','N_wt = floor(1,279.5) = 1,279 · N_final 1,279, weight-limited');
ok(capB.fullLayers===5&&capB.partial===129,'1,279 = 5 × 230 + 129: 5 full layers, 129 on layer 6');
{const L=LS.singleLayout(cB,rB,B,capB,capB.nFinal),r=LS.evaluate({container:cB,rules:rB,skus:{B},cartons:L}),m=r.metrics;
 ok(near(m.cargo,28138)&&near(m.gross,32188)&&near(C(cB).rating-m.gross,312),'cargo 28,138 kg · G = 32,188 kg (312 kg under R)');
 ok(near(m.uw,98.9,.05)&&near(m.uv,50.3,.05),'U_w 98.9 % · U_v 50.3 %');
 ok(near(m.qmax,1100,.5)&&near(m.qref,1011,.5),'floor load: 1,100 kg/m² under layer 6 (5 layers give 917) against q_ref 1,011');
 ok(near(m.ex,-2.3,.06)&&near(m.ey,0,.05)&&near(m.cgz,701,.5),'e_x −2.3 % · e_y 0.0 % · CG_z 701 mm — got '+m.ex.toFixed(2)+' % / '+m.cgz.toFixed(1));
 ok(near(m.sFront,53.9,.06),'front-half mass 53.9 % — got '+m.sFront.toFixed(2));
 ok(verdicts(r)===[P,P,P,P,P,W,P,P,W,P].join(),'V1..V10: V6 WARNING (1,100 > 1,011) and V9 WARNING, the rest PASS — '+verdicts(r));
 ok(res(r,'V3').result===P&&near(m.payloadUsed,28288)&&res(r,'V4').result===P,'V3 PASS (28,288 ≤ 28,300) · V4 PASS (32,188 ≤ 32,500)');
 ok(res(r,'V5').result===P&&near(m.maxCartonLoad,1079,.5),'V5 PASS: 1,079 N ≤ 1,500 N');
 ok(res(r,'V6').code==='V06-W-001','V6 reason code V06-W-001');
 // stopping at the five full layers removes the V6 warning (1,150 cartons, 25,300 kg)
 const L5=LS.singleLayout(cB,rB,B,capB,1150),r5=LS.evaluate({container:cB,rules:rB,skus:{B},cartons:L5});
 ok(res(r5,'V6').result===P&&near(r5.metrics.cargo,25300)&&near(r5.metrics.qmax,917,.5),'5 full layers only (1,150 cartons, 25,300 kg): V6 PASS at 917 kg/m²');
}
function C(c){return c}

console.log('--- Example C · 40 GP · mixed SKUs, same cartons placed three ways');
const cC=U('40GP'),H={id:'SKU-H',l:300,w:250,h:200,m:18.0,restr:'upright-turn',stackable:'yes',bct:3600,sf:4,status:'APPROVED'},Lo={id:'SKU-L',l:600,w:400,h:400,m:9.0,restr:'upright-turn',stackable:'',bct:null,sf:null,status:''},rC=rules(cC,{dun:150});
ok(LS.capacity(cC,rC,H).nBCT===6,'SKU-H: m·g = 176.5 N, allowed 900 N, n_BCT = 6');
const build=(rowsH,rowsL,x0)=>LS.grid({sku:'SKU-H',a:300,b:250,h:200,m:18,x0:x0,y0:(2352-9*250)/2,rows:rowsH,cols:9,layers:4,seq:1}).concat(LS.grid({sku:'SKU-L',a:600,b:400,h:400,m:9,x0:x0,y0:(2352-5*400)/2,z0:800,rows:rowsL,cols:5,layers:1,seq:2}));
const ev=k=>LS.evaluate({container:cC,rules:rC,skus:{'SKU-H':H,'SKU-L':Lo},cartons:k});
{const k=build(38,19,0),r=ev(k),m=r.metrics;
 ok(k.length===1463&&near(m.cargo,25479)&&near(m.gross,29379),'C1: 1,463 cartons · cargo 25,479 kg · G 29,379 kg');
 ok(near(m.payloadUsed,25629)&&near(m.uw,89.1,.05),'payload used 25,629 kg (89.1 %)');
 ok(near(m.occupied,11400)&&near(m.voidDoor,632),'occupied length 11,400 mm · void to the doors 632 mm');
 ok(near(m.cg.x,5700,.5)&&near(m.ex,-2.6,.05)&&near(m.sFront,52.6,.05)&&near(m.cgz,420,.5),'CG_x 5,700 mm · e_x −2.6 % · front half 52.6 % · CG_z 420 mm');
 ok(near(m.qmax,997.5,.05),'zone load 997.5 kg/m² (98 % of q_ref 1,016)');
 ok(near(m.maxCartonLoad,557.1,.05)&&m.maxCartonSku==='SKU-H'&&near(m.maxCartonLoad/900*100,61.9,.05),'bottom SKU-H carton load 557.1 N (61.9 % of 900 N)');
 ok(verdicts(r)===[P,P,P,P,W,P,P,P,W,P].join()&&r.overall===W,'C1 V1..V10: V5 WARNING (SKU-L top only) and V9 WARNING, rest PASS; overall WARNING — '+verdicts(r));
 ok(res(r,'V5').code==='V05-W-002'&&/BCT missing for SKU-L; limited to top of stack/.test(res(r,'V5').reasons[0].text),'V05-W-002 BCT missing for SKU-L; limited to top of stack');
 ok(/632 mm at the door end needs blocking/.test(res(r,'V9').reasons[0].text),'V9 names the 632 mm door-end void');
 ok(near(m.doorFace,1200),'V2: door-end face 1,200 mm ≤ 2,292');
 ok(m.sequence.length===2&&m.sequence[0].skus[0]==='SKU-H'&&m.sequence[1].skus[0]==='SKU-L'&&near(m.sequence[0].z1,800)&&near(m.sequence[1].z0,800),'sequence: (1) SKU-H layers 1–4 · (2) SKU-L layer 5');
 // SKU-L must not carry anything
 const bad=k.concat(LS.grid({sku:'SKU-L',a:600,b:400,h:400,m:9,x0:0,y0:176,z0:1200,rows:1,cols:5,layers:1,seq:2})),rb=ev(bad);
 ok(res(rb,'V5').result===F&&res(rb,'V5').code==='V05-F-002','a carton stacked on SKU-L (no BCT) is FAIL V05-F-002');
}
{const k=build(24,12,0),r=ev(k),m=r.metrics;
 ok(k.length===924&&near(m.cargo,16092)&&near(m.gross,19992)&&near(m.payloadUsed,16242)&&near(m.uw,56.5,.05),'C2: 924 cartons · cargo 16,092 kg · G 19,992 kg · payload used 16,242 kg (56.5 %)');
 ok(near(m.occupied,7200)&&near(m.voidDoor,4832),'occupied 7,200 mm · void to the doors 4,832 mm');
 ok(near(m.cg.x,3600,.5)&&near(m.ex,-20.1,.05)&&near(m.sFront,83.3,.05),'CG_x 3,600 mm · e_x −20.1 % · front half 83.3 %');
 ok(res(r,'V8').result===F&&res(r,'V8').code==='V08-F-001'&&res(r,'V8').reasons[0].text==='Longitudinal CG offset −20.1 % exceeds the 10 % limit','V08-F-001: "Longitudinal CG offset −20.1 % exceeds the 10 % limit"');
 ok(res(r,'V7').result===W&&verdicts(r)===[P,P,P,P,W,P,W,F,W,P].join()&&r.overall===F,'C2 V1..V10: V5 W · V7 W · V8 F · V9 W; overall FAIL — '+verdicts(r));
 ok(/4,832 mm at the door end needs blocking/.test(res(r,'V9').reasons[0].text),'V9 names the 4,832 mm void');
}
{const k=build(24,12,(12032-7200)/2),r=ev(k),m=r.metrics;
 ok(near(m.cg.x,6016,.5)&&near(m.ex,0,.05)&&near(m.sFront,50,.05),'C3 (same cartons centred): CG_x 6,016 mm · e_x 0.0 % · front half 50.0 %');
 ok(near(m.voidFront,2416)&&near(m.voidDoor,2416),'2,416 mm void at each end');
 ok(verdicts(r)===[P,P,P,P,W,P,P,P,W,P].join()&&r.overall===W,'C3 V1..V10: WARNING (V5, V9) — only the position changed, the verdict moved from FAIL to WARNING — '+verdicts(r));
 ok(/2,416 mm at the closed end/.test(res(r,'V9').reasons[0].text)&&/2,416 mm at the door end/.test(res(r,'V9').reasons[0].text),'V9 names both 2,416 mm voids');
}

console.log('--- Example D1 · door fails although the interior passes');
{const D={id:'D',l:600,w:400,h:2300,m:25,restr:'upright-fixed'},r=LS.evaluate({container:cC,rules:rC,skus:{D},cartons:[],required:['D']});
 ok(res(r,'V1').result===P&&res(r,'V2').result===F&&res(r,'V2').code==='V02-F-001'&&res(r,'V2').reasons[0].text==='Door height exceeded by 8 mm for SKU 600 × 400 × 2,300 mm','V1 PASS (95 mm spare) · V2 FAIL V02-F-001 "Door height exceeded by 8 mm for SKU 600 × 400 × 2,300 mm"');
 ok(r.overall===F&&r.checks.length===2,'overall FAIL (V1 and V2 only: nothing is placed)');
 const cap=LS.capacity(cC,rC,D);ok(cap.nFinal===0&&cap.reasons[0].code==='V02-F-001','capacity: no permitted orientation clears the door → 0 cartons');
 const lay=LS.capacity(cC,rC,Object.assign({},D,{restr:'any'}));ok(lay.nFinal>0&&lay.best.o.h<=2292,'with "any" orientation the same carton can lie on its side and pass the door ('+lay.best.o.id+')');
}

console.log('--- Missing inputs never give PASS (Section 11)');
{const k=LS.singleLayout(cA,rA,A,capA,256),base={container:cA,rules:rA,skus:{A},cartons:k};
 const run=(rx,sx,cx)=>LS.evaluate({container:cx||cA,rules:Object.assign({},rA,rx||{}),skus:{A:Object.assign({},A,sx||{})},cartons:k});
 ok(res(run({clrL:null}),'V1').code==='V01-W-001'&&res(run({clrL:null}),'V1').result===W,'clearance not entered → V01-W-001 (zero used); an entered 0 is a value and passes');
 ok(res(run({reserve:null}),'V3').code==='V03-W-003','payload reserve not entered → V03-W-003 (no default reserve)');
 ok(res(run({},{restr:''}),'V1').result===W&&/Orientation restriction missing/.test(res(run({},{restr:''}),'V1').reasons[0].text),'orientation restriction missing → V1 WARNING (recorded orientation only)');
 const td=LS.container('20GP',{});
 ok(res(run({},{},td),'V2').code==='V02-W-001'&&res(run({},{},td),'V3').code==='V03-W-002'&&res(run({},{},td),'V4').code==='V04-W-002','type-default container data → V2 / V3 / V4 WARNING (rating and door UNVERIFIED)');
 ok(res(run({limRoad:null}),'V4').code==='V04-W-001','an unknown road limit → V04-W-001');
 ok(res(run({equip:''}),'V6').code==='V06-W-002','loading equipment not stated → V06-W-002');
 ok(res(run({equip:'forklift',axle:null}),'V6').code==='V06-W-002'&&res(run({equip:'forklift',axle:6000}),'V6').code==='V06-F-001'&&res(run({equip:'forklift',axle:5000}),'V6').result===P,'forklift: axle not entered WARNING · 6,000 kg FAIL (> 5,460) · 5,000 kg PASS');
 ok(res(run({},{status:'MEASURED'}),'V5').code==='V05-W-003'&&res(run({},{status:''}),'V5').code==='V05-W-003','BCT not APPROVED → V05-W-003');
 ok(res(run({secStatus:'SECURED',secRef:'',doorProtected:true}),'V9').code==='V09-W-002'&&res(run({secStatus:'SECURED',secRef:'X',doorProtected:false}),'V9').code==='V09-F-002'&&res(run({secStatus:'NOT SECURED'}),'V9').code==='V09-F-001','securing: SECURED without a record WARNING · door end not protected FAIL · NOT SECURED FAIL');
 ok(res(run({dun:30000}),'V3').code==='V03-F-001'&&res(run({dun:30000}),'V4').result!==P,'over the payload → V03-F-001 FAIL');
 ok(res(run({reserve:25000}),'V3').code==='V03-W-001','inside the reserve band → V03-W-001 WARNING');
 ok(res(run({limVessel:5000}),'V4').code==='V04-F-001','gross over a known vessel limit → V04-F-001 FAIL');
 ok(res(run({},{m:0}),'V3').code==='V03-F-002','gross mass per carton missing → V03-F-002 FAIL');
 ok(res(run({tipOk:false}),'V8').result===P,'CG_z below half the height passes the tipping rule');
 const tall=LS.grid({sku:'A',a:500,b:400,h:300,m:500,x0:2700,y0:976,z0:0,rows:1,cols:1,layers:1}).concat(LS.grid({sku:'A',a:500,b:400,h:300,m:500,x0:2700,y0:976,z0:300,rows:1,cols:1,layers:7}));
 const rt=LS.evaluate({container:cA,rules:rA,skus:{A},cartons:tall});ok(res(rt,'V8').code==='V08-F-003','CG height at or above half the height without a tipping check → V08-F-003 FAIL');
 const rt2=LS.evaluate({container:cA,rules:Object.assign({},rA,{tipOk:true}),skus:{A},cartons:tall});ok(res(rt2,'V8').code==='V08-W-003','…with a passing tipping check recorded → V08-W-003 WARNING');
 const off=LS.grid({sku:'A',a:500,b:400,h:300,m:14,x0:0,y0:0,z0:0,rows:2,cols:2,layers:1}),ro=LS.evaluate({container:cA,rules:rA,skus:{A},cartons:off});
 ok(res(ro,'V8').result===F,'cartons in one corner: CG offset over 10 % → V8 FAIL');
 const lo=LS.grid({sku:'A',a:500,b:400,h:300,m:14,x0:2000,y0:0,z0:0,rows:2,cols:2,layers:1}).concat([]),rl=LS.evaluate({container:cA,rules:rA,skus:{A},cartons:lo});
 ok(res(rl,'V8').reasons.some(x=>x.code==='V08-F-002'),'a load pushed to one wall: transverse offset over 10 % → V08-F-002');
}
console.log('--- Plan layout helpers (one Model after the other)');
{const cT=U('40HC'),sk={id:'T',l:600,w:400,h:300,m:12,restr:'upright-turn',stackable:'yes',bct:5000,sf:2,status:'APPROVED'};
 const pb=LS.planBlock(cT,rules(cT),sk,100,0);
 ok(pb.fit&&pb.layers===Math.min(8,pb.st.layers)&&pb.rows*pb.perRow>=100,'planBlock: layers = min(height term, strength term), rows cover the quantity');
 const blk=LS.blockCartons({model:'T',pl:pb,fitCtn:100,m:12},0,cT.W,1);
 ok(blk.length===100&&blk.every(c=>c.z>0&&c.sku==='T'&&c.seq===1),'blockCartons: one carton record per carton, position and sequence number');
 const none=LS.planBlock(cT,rules(cT),Object.assign({},sk,{bct:null}),100,0);ok(none.fit&&none.layers===1&&none.st.top,'no BCT: the plan layout is one layer (top of stack only)');
 const door=LS.planBlock(U('40GP'),rules(U('40GP')),{id:'D',l:600,w:400,h:2300,m:25,restr:'upright-fixed'},10,0);ok(door.fit===false&&door.why==='door','a carton that fits the interior but not the door cannot be planned (why = door)');
 const cap2=LS.planBlock(cT,rules(cT),sk,100,2);ok(cap2.layers===2,'the planner\'s max-layers cap still applies');
}
console.log(fail?'\nFAILED '+fail:'\nALL PASSED');process.exit(fail?1:0);
