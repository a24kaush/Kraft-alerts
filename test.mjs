import {findStale,cfg,inWindow,dur,findBreakdowns,findResolved} from './lib.mjs';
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
assert.equal(r.send.length,1);console.log(r.send[0].text);
let r2=findStale(jobs,mach,r.next,now+30*6e4,c);assert.equal(r2.send.length,0);
let r3=findStale(jobs,mach,r.next,now+121*6e4,c);assert.equal(r3.send.length,2);
const upd=[{...jobs[0],lastUpdate:ts(now+10*6e4)}];
assert.equal(findStale(upd,mach,r.next,now+20*6e4,c).send.length,0);
assert.equal(findStale([{...jobs[0],lastUpdate:ts(now-300*6e4)}],mach,r.next,now,c).send.length,1);
assert(inWindow(Date.UTC(2026,11,10,4,0),c)&&!inWindow(Date.UTC(2026,11,10,17,0),c)&&!inWindow(Date.UTC(2026,11,10,2,0),c));
assert.equal(dur(135*6e4),'2h 15m');
console.log('all ok');

const op=[{id:'p1',machineId:'m1',jobId:'a',start:ts(now-20*6e4)}];
const jb={a:jobs[0]};
let b1=findBreakdowns(op,jb,mach,{},now,c);assert.equal(b1.send.length,1);console.log(b1.send[0].text);
assert.equal(findBreakdowns(op,jb,mach,b1.next,now+30*6e4,c).send.length,0);
let b3=findBreakdowns(op,jb,mach,b1.next,now+121*6e4,c);assert.equal(b3.send.length,1);console.log(b3.send[0].text);
let rs=findResolved(b1.next,new Set(),{p1:{end:ts(now+50*6e4)}},mach);assert.equal(rs.length,1);console.log(rs[0].text);
assert.equal(findResolved(b1.next,new Set(['p1']),{},mach).length,0);
console.log('breakdown ok');
