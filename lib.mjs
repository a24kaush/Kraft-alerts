export const cfg=(e=process.env)=>({
  staleMs:(Number(e.STALE_HOURS)||2)*36e5,
  repeatMs:(Number(e.REPEAT_HOURS)||2)*36e5,
  from:e.WINDOW_START!=null&&e.WINDOW_START!==''?Number(e.WINDOW_START):9,
  to:e.WINDOW_END!=null&&e.WINDOW_END!==''?Number(e.WINDOW_END):22
});
export const istHour=now=>new Date(now+5.5*36e5).getUTCHours();
export const inWindow=(now,c)=>{const h=istHour(now);return h>=c.from&&h<c.to};
export const dur=ms=>{const m=Math.max(0,Math.floor(ms/6e4)),h=Math.floor(m/60);return h?h+'h '+String(m%60).padStart(2,'0')+'m':m+'m'};
const tm=ms=>new Date(ms+5.5*36e5).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'UTC'}).toLowerCase();
const nf=n=>Number(n||0).toLocaleString('en-IN');
export function findStale(jobs,machines,state,now,c){
  const names=Object.fromEntries(machines.map(m=>[m.id,m.name||m.id]));
  const next={},send=[];
  for(const j of jobs){
    if(j.status!=='running')continue;
    const lu=j.lastUpdate&&j.lastUpdate.toMillis?j.lastUpdate.toMillis():j.started&&j.started.toMillis?j.started.toMillis():0;
    if(!lu)continue;
    const age=now-lu;
    if(age<c.staleMs)continue;
    const prev=state[j.id],sentAt=prev&&prev.lu===lu?prev.sent:0;
    if(!sentAt||now-sentAt>=c.repeatMs){
      send.push({id:j.id,text:(names[j.machineId]||'Machine')+' · '+(j.item||'')+' · no update for '+dur(age)+' (last '+tm(lu)+', '+nf(j.produced)+(j.target?' of '+nf(j.target):'')+' '+(j.unit||'')+')'});
      next[j.id]={lu,sent:now};
    }else next[j.id]=prev;
  }
  return{send,next};
}
const ms_=x=>x&&x.toMillis?x.toMillis():0;
export function findBreakdowns(open,jobsById,machines,state,now,c){
  const names=Object.fromEntries(machines.map(m=>[m.id,m.name||m.id]));
  const next={},send=[];
  for(const p of open){
    const s=ms_(p.start);if(!s)continue;
    const j=jobsById[p.jobId]||{},prev=state[p.id],sentAt=prev?prev.sent:0;
    if(!sentAt||now-sentAt>=c.repeatMs){
      send.push({id:p.id,text:(names[p.machineId]||'Machine')+' · '+(j.item||'')+' · breakdown since '+tm(s)+(sentAt?' ('+dur(now-s)+')':'')});
      next[p.id]={sent:now,start:s,machineId:p.machineId,item:j.item||''};
    }else next[p.id]=prev;
  }
  return{send,next};
}
export function findResolved(state,openIds,pausesById,machines){
  const names=Object.fromEntries(machines.map(m=>[m.id,m.name||m.id]));
  const send=[];
  for(const id of Object.keys(state)){
    if(openIds.has(id))continue;
    const p=pausesById[id],e=p?ms_(p.end):0,s=state[id].start;
    send.push({id,text:(names[state[id].machineId]||'Machine')+' · '+state[id].item+' · breakdown over'+(e&&s?' ('+dur(e-s)+')':'')});
  }
  return send;
}
