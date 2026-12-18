import {findStale,cfg,inWindow,dur,findPauses,findResolved,digestDue,buildMessage} from './lib.mjs';
import {matchPair,opRecipients,opStale,istDate,istDow} from './lib.mjs';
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

// operator nudge and pairing
{const T0=Date.UTC(2026,11,18,5,0);
 assert.equal(istDate(T0),'2026-12-18');assert.equal(istDow(T0),5);assert.equal(istDow(Date.UTC(2026,11,19,5,0)),6);
 const roster={a:{name:'RAJU',alert:true,code:'R5XPC8'},b:{name:'SHIV',alert:true,code:'4BW8AP'},c:{name:'Rupesh',alert:true,code:'ZZ99AA'},d:{name:'ANIL',alert:false,code:'QQ22WW'},e:{name:'GONE',alert:true,code:'GGG111',left:'2026-12-01'}};
 assert.equal(matchPair('/start r5xpc8',roster),'a');assert.equal(matchPair(' 4bw8ap ',roster),'b');
 assert.equal(matchPair('/start QQ22WW',roster),'');assert.equal(matchPair('/start GGG111',roster),'');assert.equal(matchPair('hello',roster),'');assert.equal(matchPair('/start',roster),'');
 const tg={a:{chatId:111},c:{chatId:333},d:{chatId:444}};
 const mc=[{id:'m1',name:'Corr. 52B',order:1,type:'Corrugator',operator:'Bharat'},{id:'m2',name:'Sheeter',order:2,type:'Sheeter',operator:'Rupesh'},{id:'m3',name:'Die',order:3,type:'Die',operator:'Abdul'},{id:'m4',name:'Corr. 52C',order:4,type:'Corrugator'}];
 const crew={m1:{ids:['a','b']}};
 assert.deepEqual(opRecipients(mc[0],crew,roster,tg),['a']);
 assert.deepEqual(opRecipients(mc[1],crew,roster,tg),['c']);
 assert.deepEqual(opRecipients(mc[2],crew,roster,tg),[]);
 // area and machine tags
 {const R={...roster,f:{name:'AREA GUY',alert:true,code:'F1',tag:'falli'},g:{name:'MACH GUY',alert:true,code:'G1',tag:'m1'},h:{name:'OTHER AREA',alert:true,code:'H1',tag:'die'},i:{name:'AWAY',alert:true,code:'I1',tag:'falli'},j:{name:'BUSY',alert:true,code:'J1',tag:'falli'},k:{name:'NOT PAIRED',alert:true,code:'K1',tag:'falli'}};
  const TG={...tg,f:{chatId:6},g:{chatId:7},h:{chatId:8},i:{chatId:9},j:{chatId:10}};
  const AT={i:{s:'V'}},CR={m1:{ids:['a']},m3:{ids:['j']}};
  assert.deepEqual(opRecipients(mc[0],CR,R,TG,AT).sort(),['a','f','g']);
  assert.deepEqual(opRecipients(mc[3],CR,R,TG,AT).sort(),['f']);
  assert.deepEqual(opRecipients(mc[2],CR,R,TG,AT).sort(),['h','j']);
 }
 const t=ms=>({toMillis:()=>ms}),N=T0+5*6e4;
 const J=(age,extra={})=>[{id:'1',status:'running',machineId:'m1',item:'MD 400ML ESL',produced:4000,target:12000,unit:'Falli',lastUpdate:t(N-age*6e4),...extra},
  {id:'2',status:'running',machineId:'m2',item:'MD 400ML ESL',produced:1900,target:12000,unit:'Paper',lastUpdate:t(N-100*6e4)},
  {id:'3',status:'running',machineId:'m3',item:'SAFAL',produced:200,target:10000,unit:'Sheet',lastUpdate:t(N-300*6e4)},
  {id:'4',status:'paused',machineId:'m1',item:'X',lastUpdate:t(N-500*6e4)}];
 // 25 min since update on m1: not stale, no message for it; m2 is 100 min -> message to Rupesh only
 let r1=opStale(J(25),mc,crew,roster,tg,{},N);
 assert.deepEqual(Object.keys(r1.msgs),['333']);
 assert(r1.msgs['333'].text.startsWith('Stale · ')&&r1.msgs['333'].text.includes('Sheeter · MD 400ML ESL · 1,900 of 12,000 Paper · no update for 1h 40m'));
 assert.deepEqual(Object.keys(r1.next),['2']);
 // 80 min: still under 90
 assert.deepEqual(Object.keys(opStale(J(80),mc,crew,roster,tg,{},N).msgs),['333']);
 // 95 min on m1: both get one
 let r2=opStale(J(95),mc,crew,roster,tg,{},N);
 assert.deepEqual(Object.keys(r2.msgs).sort(),['111','333']);
 assert(r2.msgs['111'].text.includes('Corr. 52B · MD 400ML ESL · 4,000 of 12,000 Falli · no update for 1h 35m'));
 assert(!r2.msgs['111'].text.includes('Die')&&!r2.msgs['111'].text.includes('X'));
 // next tick 15 min later: no repeat
 let r3=opStale(J(0,{lastUpdate:t(N-95*6e4)}),mc,crew,roster,tg,r2.next,N+15*6e4);
 assert.deepEqual(Object.keys(r3.msgs),[]);assert.equal(r3.next['1'].sent,r2.next['1'].sent);
 // 90 minutes after the first message: repeats
 let r4=opStale(J(0,{lastUpdate:t(N-95*6e4)}),mc,crew,roster,tg,r2.next,N+90*6e4);
 assert.deepEqual(Object.keys(r4.msgs).sort(),['111','333']);
 // job updated (lastUpdate changed) then goes stale again: sent again, and state drops it in between
 let r5=opStale(J(10),mc,crew,roster,tg,r2.next,N+20*6e4);
 assert.equal(r5.next['1'],undefined);
 let r6=opStale(J(95,{lastUpdate:t(N+30*6e4-95*6e4)}),mc,crew,roster,tg,r2.next,N+30*6e4);
 assert(r6.msgs['111']);
 console.log(r2.msgs['111'].text);console.log(r2.msgs['333'].text);console.log('operator ok');
}
