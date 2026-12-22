/* eslint-disable @typescript-eslint/no-explicit-any */
/** Nezávislý přepočet: vlastní zápis tabulek a vzorců ČSN EN 62305-2 ed. 2, náhodná zadání, shoda s jádrem. */
import { it, expect } from "vitest";
import { calculate } from "@/core/risk";
// nezávislá implementace podle IEC 62305-2:2010 – vlastní tabulky
const CD:any={surrounded_higher:.25,surrounded_same_or_lower:.5,isolated:1,isolated_hilltop:2};
const CI:any={aerial:1,buried:.5,buried_meshed:.01};const CT:any={lv_tlc:1,hv_with_transformer:.2};const CE:any={rural:1,suburban:.5,urban:.1,urban_tall:.01};
const PB:any={none:1,lps_iv:.2,lps_iii:.1,lps_ii:.05,lps_i:.02,lps_i_framework:.01,metal_roof_framework:.001};
const SP:any={none:1,lpl_iii_iv:.05,lpl_ii:.02,lpl_i:.01,better_0005:.005,better_0002:.002,better_0001:.001};
const CL:any={aerial_unshielded:[1,1],buried_unshielded:[1,1],multi_grounded_neutral:[1,.2],shielded_buried_not_bonded:[1,.3],shielded_aerial_not_bonded:[1,.1],shielded_buried_bonded:[1,0],shielded_aerial_bonded:[1,0],lightning_protective_cable:[0,0],no_external_line:[0,0],isolating_interface:[0,0]};
const KS3:any={unshielded_no_precaution:1,unshielded_avoid_large_loops:.2,unshielded_avoid_loops:.01,shielded_bonded:.0001};
const PTA:any={none:1,warning_notices:.1,insulation:.01,soil_equipotential:.01,physical_restrictions:0};const PTU:any={none:1,warning_notices:.1,insulation:.01,physical_restrictions:0};
const U=["1","1.5","2.5","4","6"];const PLD:any={rs_5_20:[1,1,.95,.9,.8],rs_1_5:[.9,.8,.6,.3,.1],rs_le_1:[.6,.4,.2,.04,.02]};const PLI:any={power:[1,.6,.3,.16,.1],tlc:[1,.5,.2,.08,.04]};
const RT:any={agricultural_concrete:1e-2,marble_ceramic:1e-3,gravel_carpet:1e-4,asphalt_linoleum_wood:1e-5};const RP:any={none:1,manual:.5,automatic:.2};
const RF:any={explosion_zone_0_20:1,explosion_zone_1_21:.1,explosion_zone_2_22:.001,fire_high:.1,fire_ordinary:.01,fire_low:.001,none:0};const HZ:any={none:1,panic_low:2,panic_average:5,evacuation_difficult:5,panic_high:10};
const LF1:any={explosion:.1,hospital_hotel_school_civic:.1,entertainment_church_museum:.05,industrial_commercial:.02,other:.01};const LO1:any={explosion:.1,icu_operating:.01,hospital_other:.001};
const L2F:any={gas_water_power:.1,tv_tlc:.01},L2O:any={gas_water_power:.01,tv_tlc:.001};
const L4F:any={explosion:1,hospital_industrial_museum_agriculture:.5,hotel_school_office_church_entertainment_commercial:.2,other:.1};const L4O:any={explosion:.1,hospital_industrial_office_hotel_commercial:.01,museum_agriculture_school_church_entertainment:.001,other:.0001};
let s=12345;const r=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};const p=(o:any)=>{const k=Object.keys(o);return k[Math.floor(r()*k.length)]};const n=(a:number,b:number)=>a+r()*(b-a);
const area=(L:number,W:number,H:number)=>L*W+6*H*(L+W)+9*Math.PI*H*H;
const t=(key:string)=>({source:"table",key});
it("výsledky jádra odpovídají nezávislému přepočtu (400 náhodných zadání, R1–R4)",()=>{let max=0,cnt=0;
 for(let i=0;i<400;i++){
  const nl=Math.floor(r()*4);const lines=[...Array(nl)].map((_,j)=>{const sh=p(CL);const b=["shielded_buried_bonded","shielded_aerial_bonded","lightning_protective_cable"].includes(sh);const inst=p(CI);return{id:"l"+j,name:"v"+j,service:p(PLI),installation:inst,lineType:p(CT),environment:p(CE),lengthM:r()<.2?null:n(5,3000),shielding:sh,shieldResistance:b?p(PLD):null,peb:p(SP),soilResistivity:r()<.3?n(50,2000):null,adjacentStructure:r()<.3?{L:n(5,50),W:n(5,50),H:n(3,30),cd:p(CD)}:null}});
  const danger=r()<.4,animals=r()<.4;
  const zones=[...Array(1+Math.floor(r()*3))].map((_,j)=>({id:"z"+j,name:"z"+j,location:r()<.2?"outside":"inside",persons:n(0,50),hoursPerYear:n(0,8760),floor:p(RT),pta:r()<.3?["warning_notices","insulation"]:[p(PTA)],ptu:p(PTU),fireRisk:p(RF),fireProvisions:p(RP),specialHazard:p(HZ),l1:{lt:t("all"),lf:t(p(LF1)),lo:t(p(LO1))},l2:{lf:t(p(L2F)),lo:t(p(L2O)),servedUsers:n(0,100)},l3:{lf:t("museums_galleries"),valueShare:r()},l4:{lt:t("animals"),lf:t(p(L4F)),lo:t(p(L4O)),shareAnimals:r(),shareTotal:r(),shareSystems:r()},shieldExternal:{wm:r()<.5?n(.1,20):null,continuous:r()<.1},shieldInternal:{wm:r()<.5?n(.1,20):null,continuous:r()<.1},internalSystems:[...Array(Math.floor(r()*4))].map((_,k)=>({id:"s"+k,name:"s"+k,lineId:nl&&r()<.85?"l"+Math.floor(r()*nl):null,uw:U[Math.floor(r()*5)],ks3:p(KS3),pspd:p(SP),nonCompliant:r()<.1}))}));
  const td=r()<.5;const inp:any={structure:{L:n(5,200),W:n(5,200),H:n(3,60),prominentHeight:r()<.3?n(3,80):null,cd:p(CD),lps:p(PB),totalPersons:n(50,200),totalServedUsers:n(100,300)},lightning:{mode:td?"td":"ng",ng:td?null:n(.5,5),td:td?n(10,40):null,tdMethod:r()<.5?"annex_a":"csn_332000_4_443",source:"test"},lossTypes:{L1:true,L2:true,L3:true,L4:true},options:{l1InternalSystemsEndangerLife:danger,l4Animals:animals},tolerableL4:null,lines,zones};
  const o:any=calculate("CSN_EN_62305_2_ED2",inp,new Date("2026-12-22"));if(!o.ok)throw new Error(JSON.stringify(o.issues));
  const S=inp.structure,NG=td?(inp.lightning.tdMethod==="annex_a"?.1*inp.lightning.td:.04*inp.lightning.td**1.25):inp.lightning.ng;
  const ND=NG*Math.max(area(S.L,S.W,S.H),S.prominentHeight?9*Math.PI*S.prominentHeight**2:0)*CD[S.cd]*1e-6,NM=NG*(1000*(S.L+S.W)+Math.PI*250000)*1e-6;
  const R:any={L1:0,L2:0,L3:0,L4:0};
  for(const z of zones as any[]){
   const ks=(q:any)=>q.continuous?1e-4:q.wm==null?1:Math.min(1,.12*q.wm);const k12=ks(z.shieldExternal)*ks(z.shieldInternal);
   let pc=1,pm=1;for(const y of z.internalSystems){const l=lines.find(q=>q.id===y.lineId);const cld=l?CL[l.shielding][0]:0;pc*=1-(S.lps==="none"?1:SP[y.pspd])*cld;pm*=1-(y.nonCompliant?1:SP[y.pspd]*(k12*KS3[y.ks3]/parseFloat(y.uw))**2)}pc=1-pc;pm=1-pm;
   let ru=0,rv=0,rw=0,rz=0;for(const l of lines as any[]){const ys=z.internalSystems.filter((y:any)=>y.lineId===l.id);if(!ys.length)continue;const ui=Math.min(...ys.map((y:any)=>U.indexOf(y.uw))),sp=Math.max(...ys.map((y:any)=>SP[y.pspd]));const LL=l.lengthM??1000;const f=CI[l.installation]*CE[l.environment]*CT[l.lineType]*1e-6*NG;const rho=l.soilResistivity&&l.installation!=="aerial"?Math.sqrt(l.soilResistivity/400):1;const N=40*LL*rho*f+(l.adjacentStructure?NG*area(l.adjacentStructure.L,l.adjacentStructure.W,l.adjacentStructure.H)*CD[l.adjacentStructure.cd]*CT[l.lineType]*1e-6:0),NI=4000*LL*f;const pld=l.shieldResistance?PLD[l.shieldResistance][ui]:1,[cld,cli]=CL[l.shielding];ru+=N*PTU[z.ptu]*SP[l.peb]*pld*cld;rv+=N*SP[l.peb]*pld*cld;rw+=N*sp*pld*cld;rz+=NI*sp*PLI[l.service][ui]*cli}
   const pa=z.pta.reduce((a:number,k:string)=>a*PTA[k],1)*PB[S.lps];const rp=z.fireRisk.startsWith("explosion")?1:RP[z.fireProvisions],fr=rp*RF[z.fireRisk],occ=z.persons/S.totalPersons*z.hoursPerYear/8760,us=z.l2.servedUsers/S.totalServedUsers;
   const add=(k:string,LA:number,LB:number,LC:number,a:boolean,c:boolean)=>{const out=z.location==="outside";if(a)R[k]+=ND*pa*LA+(out?0:ru*LA);if(!out)R[k]+=(ND*PB[S.lps]+rv)*LB;if(c&&!out)R[k]+=(ND*pc+NM*pm+rw+rz)*LC};
   add("L1",RT[z.floor]*.01*occ,fr*HZ[z.specialHazard]*LF1[z.l1.lf.key]*occ,LO1[z.l1.lo.key]*occ,true,danger);add("L2",0,fr*L2F[z.l2.lf.key]*us,L2O[z.l2.lo.key]*us,false,true);add("L3",0,fr*.1*z.l3.valueShare,0,false,false);add("L4",RT[z.floor]*.01*z.l4.shareAnimals,fr*L4F[z.l4.lf.key]*z.l4.shareTotal,L4O[z.l4.lo.key]*z.l4.shareSystems,animals,true);
  }
  for(const k of Object.keys(R)){const g=o.result.designed.risks[k].total;const d=R[k]===0?Math.abs(g):Math.abs(g/R[k]-1);if(d>1e-9)throw new Error(`i=${i} ${k} app=${g} own=${R[k]}`);max=Math.max(max,d);cnt++}
 }expect(cnt).toBe(1600);expect(max).toBeLessThan(1e-9)});
