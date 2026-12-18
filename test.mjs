import {findStale,cfg,inWindow,dur,findPauses,findResolved,digestDue,buildMessage} from './lib.mjs';
import {opSlotDue,matchPair,opRecipients,opMessages,istDate} from './lib.mjs';
import assert from 'node:assert';
const ts=ms=>({toMillis:()=>ms});
const now=Date.UTC(2026,11,10,8,30);
const c=cfg({});
const mach=[{id:'m1',name:'Auto Die'},{id:'m2',name:'Flexo'}];
const jobs=[
 {id:'a',status:'running',machineId:'m1',item:'MD 500ML TIN',produced:900,target:5000,unit:'Sheet',lastUpdate:ts(now-135*6e4)},
 {id:'b',status:'running',machineId:'m2',item:'AMUL',produced:10,target:50,unit:'Paper',lastUpdate:ts(now-30*6e4)},
 {id:'c',status:'paused',machineId:'m2',item:'X',lastUpdate:ts(now-9*36e5)},
];
let r=findStale(jobs,mach,{},now,c);
assert.equal(r.fresh.length,1);assert.equal(r.all.length,1);console.log(r.fresh[0].text);
let r2=findStale(jobs,mach,r.next,now+30*6e4,c);assert.equal(r2.fresh.length,0);assert.equal(r2.all.length,1);
let r3=findStale(jobs,mach,r.next,now+121*6e4,c);assert.equal(r3.fresh.length,1);assert.equal(r3.all.length,2);
const upd=[{...jobs[0],lastUpdate:ts(now+10*6e4)}];
assert.equal(findStale(upd,mach,r.next,now+20*6e4,c).all.length,0);
assert.equal(findStale([{...jobs[0],lastUpdate:ts(now-300*6e4)}],mach,r.next,now,c).fresh.length,1);
assert(inWindow(Date.UTC(2026,11,10,4,0),c)&&!inWindow(Date.UTC(2026,11,10,17,0),c)&&!inWindow(Date.UTC(2026,11,10,2,0),c));
assert.equal(dur(135*6e4),'2h 15m');
const op=[{id:'p1',machineId:'m1',jobId:'a',reason:'Breakdown',start:ts(now-20*6e4)},{id:'p2',machineId:'m2',jobId:'b',reason:'No paper / material',start:ts(now-65*6e4)},{id:'p3',machineId:'m2',jobId:'b',reason:'No operator',start:ts(now-5*6e4)},{id:'p4',machineId:'m2',jobId:'b',reason:'Break',start:ts(now-5*6e4)}];
const jb={a:jobs[0],b:jobs[1]};
let b1=findPauses(op,jb,mach,{},now);assert.equal(b1.fresh.length,3);assert.equal(b1.all.length,3);
let b2=findPauses(op,jb,mach,b1.next,now+30*6e4);assert.equal(b2.fresh.length,0);assert.equal(b2.all.length,3);
let m1=buildMessage({pauses:b1,stale:r,resolved:[],digest:false,running:2,now});console.log(m1);
assert(m1.includes('Breakdown')&&m1.includes('No material')&&m1.includes('No operator')&&m1.includes('Stale jobs'));
assert.equal(buildMessage({pauses:b2,stale:r2,resolved:[],digest:false,running:2,now}),'');
let m2=buildMessage({pauses:b2,stale:r2,resolved:[],digest:true,running:2,now:now+30*6e4});console.log(m2);assert(m2.startsWith('Update'));
let m3=buildMessage({pauses:{fresh:[],all:[]},stale:{fresh:[],all:[]},resolved:[],digest:true,running:7,now});console.log(m3);assert(m3.includes('All running fine · 7 running'));
assert(digestDue(0,now,c)&&!digestDue(now-60*6e4,now,c)&&digestDue(now-115*6e4,now,c));
let rs=findResolved(b1.next,new Set(['p1']),{p2:{end:ts(now+50*6e4)}},mach);assert.equal(rs.length,2);console.log(rs.map(x=>x.text).join('\n'));
console.log('alerts ok');

import {istDayStart,dayOutput,dailyText,activeSegs,givenOutput} from './lib.mjs';
const D0=Date.UTC(2026,11,10)-5.5*36e5; // 10 Dec 00:00 IST
assert.equal(istDayStart(D0+5*36e5),D0);
const H=36e5,now2=D0+33*H;
const M=[{id:'s',name:'Sheeter',order:1,dailyTarget:25000},{id:'f',name:'Flexo',order:2,dailyTarget:25000},{id:'x',name:'Misc',order:3}];
const J=[
 {id:'j1',machineId:'s',status:'done',started:ts(D0+9*H),ended:ts(D0+12*H),produced:2000},
 {id:'j2',machineId:'s',status:'done',started:ts(D0+12*H),ended:ts(D0+18*H),produced:6000},
 // overnight: 20:00 -> 04:00 next day = 4h in day, 4h out, 8000 total -> 4000 in day
 {id:'j3',machineId:'f',status:'done',started:ts(D0+20*H),ended:ts(D0+28*H),produced:8000},
 // with a 2h pause inside the day part: active in day=2h, out=4h, 6000 -> 2000
 {id:'j4',machineId:'x',status:'done',started:ts(D0+20*H),ended:ts(D0+28*H),produced:6000},
 {id:'j5',machineId:'f',status:'done',started:ts(D0-30*H),ended:ts(D0-20*H),produced:999},
];
const P=[{jobId:'j4',start:ts(D0+21*H),end:ts(D0+23*H)}];
const out=dayOutput(J,P,D0,now2);
assert.equal(Math.round(out.s),8000);assert.equal(Math.round(out.f),4000);assert.equal(Math.round(out.x),2000);
const gv=givenOutput(J,D0,D0+24*H);
const J2=[...J,{id:'j6',machineId:'s',status:'interrupted',started:ts(D0+19*H),ended:ts(D0+20*H),produced:3000,target:10000}];
const gv2=givenOutput(J2,D0,D0+24*H);
const tx=dailyText(M,out,D0);console.log(tx);
assert(tx.includes('1. Sheeter - 8,000/25,000 (32%)'));
console.log('daily ok');

import {period,periodText,workDays} from './lib.mjs';
const now3=Date.UTC(2026,11,14,4,0); // Mon 14 Dec 09:30 IST
const w=period('weekly',now3);console.log(w.title);assert.equal(w.t0,Date.UTC(2026,11,7)-5.5*36e5);assert.equal(workDays(w.t0,w.t1),6);
const mo=period('monthly',Date.UTC(2026,11,1,4,0));console.log(mo.title,mo.key);
assert.equal(workDays(mo.t0,mo.t1),26); // Nov 2026: 30 days, 4 Saturdays
const mo2=period('monthly',Date.UTC(2027,0,1,4,0));assert.equal(mo2.key,'2026-12');
const wt=periodText(M,{s:120000,f:60000},w.title,6,{s:150000});console.log(wt);assert(wt.includes('Sheeter - 1,20,000 / 1,50,000 / 1,50,000 (80% · 80%)'));
console.log('period ok');

const Gj=[
 {id:'g1',machineId:'s',status:'done',started:ts(D0+9*H),ended:ts(D0+30*H),produced:10000,target:10000},
 {id:'g2',machineId:'s',status:'interrupted',started:ts(D0+10*H),ended:ts(D0+12*H),produced:3000,target:10000},
 {id:'g3',machineId:'f',status:'running',started:ts(D0-5*H),produced:100,target:7000},
 {id:'g4',machineId:'f',status:'done',started:ts(D0+23*H),ended:ts(D0+26*H),produced:500,target:2000}];
const gg=givenOutput(Gj,D0,D0+24*H);
assert.equal(gg.s,13000);assert.equal(gg.f,2000);
console.log('given ok');

// operator updates and pairing
{const T0=Date.UTC(2026,11,18,5,0); // Fri 10:30 IST
 assert.equal(opSlotDue(T0+5*6e4,0),T0);
 assert.equal(opSlotDue(T0+5*6e4,T0),0);
 assert.equal(opSlotDue(T0+61*6e4,0),0);
 assert.equal(opSlotDue(Date.UTC(2026,11,18,6,32),T0),Date.UTC(2026,11,18,6,30));
 assert.equal(opSlotDue(Date.UTC(2026,11,18,3,30),0),0);          // 9:00 IST, before first slot
 assert.equal(opSlotDue(Date.UTC(2026,11,18,16,35),0),0);         // 10:05 pm, 65 min after the last slot
 assert.equal(opSlotDue(Date.UTC(2026,11,19,5,5),0),0);           // Saturday off
 assert(opSlotDue(Date.UTC(2026,11,20,5,5),0)>0);                  // Sunday works
 assert.equal(istDate(T0),'2026-12-18');
 const roster={a:{name:'RAJU',alert:true,code:'R5XPC8'},b:{name:'SHIV',alert:true,code:'4BW8AP'},c:{name:'Rupesh',alert:true,code:'ZZ99AA'},d:{name:'ANIL',alert:false,code:'QQ22WW'},e:{name:'GONE',alert:true,code:'GGG111',left:'2026-12-01'}};
 assert.equal(matchPair('/start r5xpc8',roster),'a');assert.equal(matchPair(' 4bw8ap ',roster),'b');
 assert.equal(matchPair('/start QQ22WW',roster),'');assert.equal(matchPair('/start GGG111',roster),'');assert.equal(matchPair('hello',roster),'');assert.equal(matchPair('/start',roster),'');
 const tg={a:{chatId:111},c:{chatId:333},d:{chatId:444}};
 const mc=[{id:'m1',name:'Corr. 52B',order:1,operator:'Bharat'},{id:'m2',name:'Sheeter',order:2,operator:'Rupesh'},{id:'m3',name:'Die',order:3,operator:'Abdul'}];
 const crew={m1:{ids:['a','b']}};
 assert.deepEqual(opRecipients(mc[0],crew,roster,tg),['a']);     // SHIV not paired
 assert.deepEqual(opRecipients(mc[1],crew,roster,tg),['c']);     // fallback to machine operator name
 assert.deepEqual(opRecipients(mc[2],crew,roster,tg),[]);
 const t=ms=>({toMillis:()=>ms}),N=T0+5*6e4;
 const jj=[{id:'1',status:'running',machineId:'m1',item:'MD 400ML ESL',produced:4000,target:12000,unit:'Falli',lastUpdate:t(N-25*6e4)},
  {id:'2',status:'running',machineId:'m2',item:'MD 400ML ESL',produced:1900,target:12000,unit:'Paper',lastUpdate:t(N-90*6e4)},
  {id:'3',status:'running',machineId:'m3',item:'SAFAL',produced:200,target:10000,unit:'Sheet',lastUpdate:t(N-200*6e4)},
  {id:'4',status:'paused',machineId:'m1',item:'X',lastUpdate:t(N)}];
 const mm=opMessages(jj,mc,crew,roster,tg,N,60);
 assert.deepEqual(Object.keys(mm).sort(),['111','333']);
 assert(mm['111'].startsWith('Update · ')&&mm['111'].includes('Corr. 52B · MD 400ML ESL · 4,000 of 12,000 Falli · last update 25m ago')&&!mm['111'].includes('stale'));
 assert(mm['333'].includes('Sheeter')&&mm['333'].includes('1h 30m ago · stale'));
 assert(!mm['111'].includes('Die'));
 console.log(mm['111']);console.log(mm['333']);console.log('operator ok');
}
