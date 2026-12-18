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
const ms_=x=>x&&x.toMillis?x.toMillis():0;
export const LABEL={'Breakdown':'Breakdown','No paper / material':'No material','No operator':'No operator'};
export const REASONS=Object.keys(LABEL);
export const tmNow=tm;
export function findStale(jobs,machines,state,now,c){
  const names=Object.fromEntries(machines.map(m=>[m.id,m.name||m.id]));
  const next={},fresh=[],all=[];
  for(const j of jobs){
    if(j.status!=='running')continue;
    const lu=ms_(j.lastUpdate)||ms_(j.started);
    if(!lu)continue;
    const age=now-lu;
    if(age<c.staleMs)continue;
    const prev=state[j.id],same=prev&&prev.lu===lu;
    const x={id:j.id,text:(names[j.machineId]||'Machine')+' · '+(j.item||'')+' · no update for '+dur(age)+' (last '+tm(lu)+', '+nf(j.produced)+(j.target?' of '+nf(j.target):'')+' '+(j.unit||'')+')'};
    all.push(x);if(!same)fresh.push(x);
    next[j.id]={lu,sent:same?prev.sent:now};
  }
  return{fresh,all,next};
}
export function findPauses(open,jobsById,machines,state,now){
  const names=Object.fromEntries(machines.map(m=>[m.id,m.name||m.id]));
  const next={},fresh=[],all=[];
  for(const p of open){
    const s=ms_(p.start);if(!s||!LABEL[p.reason])continue;
    const j=jobsById[p.jobId]||{},prev=state[p.id];
    const x={id:p.id,label:LABEL[p.reason],text:(names[p.machineId]||'Machine')+' · '+(j.item||'')+' · since '+tm(s)+' ('+dur(now-s)+')'};
    all.push(x);if(!prev)fresh.push(x);
    next[p.id]={start:s,machineId:p.machineId,item:j.item||'',reason:p.reason};
  }
  return{fresh,all,next};
}
export function findResolved(state,openIds,pausesById,machines){
  const names=Object.fromEntries(machines.map(m=>[m.id,m.name||m.id]));
  const send=[];
  for(const id of Object.keys(state)){
    if(openIds.has(id))continue;
    const p=pausesById[id],e=p?ms_(p.end):0,s=state[id].start,lb=LABEL[state[id].reason]||'Breakdown';
    send.push({id,text:(names[state[id].machineId]||'Machine')+' · '+state[id].item+' · '+lb.toLowerCase()+' over'+(e&&s?' ('+dur(e-s)+')':'')});
  }
  return send;
}
export function digestDue(last,now,c){return !last||now-last>=c.repeatMs-6e5}
export function buildMessage({pauses,stale,resolved,digest,running,now}){
  const items=digest?pauses.all:pauses.fresh,st=digest?stale.all:stale.fresh,L=[];
  if(digest)L.push('Update · '+tm(now));
  for(const lb of ['Breakdown','No material','No operator']){
    const xs=items.filter(x=>x.label===lb);if(xs.length)L.push(lb,...xs.map(x=>x.text));
  }
  if(st.length)L.push('Stale jobs',...st.map(x=>x.text));
  if(resolved.length)L.push('Back running',...resolved.map(x=>x.text));
  if(digest&&L.length===1)L.push('All running fine · '+running+' running');
  return L.length?L.join('\n'):'';
}

const IST=5.5*36e5,DAY=864e5;
export const istDayStart=ms=>Math.floor((ms+IST)/DAY)*DAY-IST;
const merge=a=>{a.sort((x,y)=>x[0]-y[0]);const o=[];for(const s of a){const l=o[o.length-1];if(l&&s[0]<=l[1])l[1]=Math.max(l[1],s[1]);else o.push([...s])}return o};
export function activeSegs(j,pauses,now){
  const s=ms_(j.started);if(!s)return[];
  const fin=j.status==='done'||j.status==='interrupted';
  const e=fin?(ms_(j.ended)||now):now;if(e<=s)return[];
  const ps=merge(pauses.filter(p=>p.jobId===j.id).map(p=>[Math.max(s,ms_(p.start)),Math.min(e,ms_(p.end)||now)]).filter(x=>x[1]>x[0]));
  const out=[];let cur=s;
  for(const p of ps){if(p[0]>cur)out.push([cur,p[0]]);cur=Math.max(cur,p[1])}
  if(cur<e)out.push([cur,e]);
  return out;
}
export function dayOutput(jobs,pauses,day0,now,t1){
  const day1=t1||day0+DAY,by={};
  for(const j of jobs){
    const segs=activeSegs(j,pauses,now),tot=segs.reduce((a,x)=>a+x[1]-x[0],0);
    if(!tot||!j.produced)continue;
    const inDay=segs.reduce((a,x)=>a+Math.max(0,Math.min(x[1],day1)-Math.max(x[0],day0)),0);
    if(inDay>0)by[j.machineId]=(by[j.machineId]||0)+j.produced*inDay/tot;
  }
  return by;
}
export function givenOutput(jobs,t0,t1){
  const g={};
  for(const j of jobs){
    const st=ms_(j.started);if(!st||st<t0||st>=t1)continue;
    const v=j.status==='interrupted'?(j.produced||0):(j.target||0);
    g[j.machineId]=(g[j.machineId]||0)+v;
  }
  return g;
}
function lines(machines,by,given,days){
  const ms=[...machines].sort((a,b)=>(a.order||0)-(b.order||0));
  const rows=[];let n=0,ok=0,tgt=0;
  for(const m of ms){
    const o=Math.round(by[m.id]||0),gv=Math.round(given[m.id]||0),t=(Number(m.dailyTarget)||0)*days;
    if(!t&&!o&&!gv)continue;n++;
    const pg=gv?Math.round(o/gv*100)+'%':'–',pp=t?Math.round(o/t*100)+'%':'–';
    if(t){tgt++;if(o/t>=0.7)ok++}
    rows.push(n+'. '+(m.name||m.id)+' - '+nf(o)+' / '+nf(gv)+' / '+(t?nf(t):'–')+' ('+pg+' · '+pp+')');
  }
  return{rows,ok,tgt};
}
export function dailyText(machines,by,day0){
  const d=new Date(day0+IST).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).replace(',','');
  const ms=[...machines].sort((a,b)=>(a.order||0)-(b.order||0));
  const rows=[];let n=0,ok=0,tgt=0;
  for(const m of ms){
    const o=Math.round(by[m.id]||0),t=Number(m.dailyTarget)||0;
    if(!t&&!o)continue;
    n++;
    if(t){tgt++;const p=Math.round(o/t*100);if(p>=70)ok++;rows.push(n+'. '+(m.name||m.id)+' - '+nf(o)+'/'+nf(t)+' ('+p+'%)')}
    else rows.push(n+'. '+(m.name||m.id)+' - '+nf(o));
  }
  return 'Daily production report · '+d+'\n\n'+rows.join('\n')+(tgt?'\n\n'+ok+' of '+tgt+' at 70% or more':'');
}

export const workDays=(t0,t1,off=6)=>{let n=0;for(let t=t0;t<t1;t+=DAY)if(new Date(t+IST).getUTCDay()!==off)n++;return n};
const fd=(ms,o)=>new Date(ms+IST).toLocaleDateString('en-GB',{...o,timeZone:'UTC'});
export function period(kind,now,day){
  const d0=day?Date.parse(day+'T00:00:00+05:30'):null;
  if(kind==='weekly'){
    let s=d0;if(s==null){const t=istDayStart(now),dow=(new Date(t+IST).getUTCDay()+6)%7;s=t-dow*DAY-7*DAY}
    const e=s+7*DAY;return{t0:s,t1:e,key:fd(s,{year:'numeric',month:'2-digit',day:'2-digit'}),title:'Weekly production report · '+fd(s,{day:'numeric',month:'short'})+' – '+fd(e-DAY,{day:'numeric',month:'short'})}
  }
  if(kind==='monthly'){
    const b=new Date((d0==null?istDayStart(now):d0)+IST);
    let y=b.getUTCFullYear(),m=b.getUTCMonth();if(d0==null){m--;if(m<0){m=11;y--}}
    const s=Date.UTC(y,m,1)-IST,e=Date.UTC(y,m+1,1)-IST;
    return{t0:s,t1:e,key:y+'-'+String(m+1).padStart(2,'0'),title:'Monthly production report · '+fd(s,{month:'long',year:'numeric'})}
  }
  const s=d0==null?istDayStart(now)-DAY:d0;
  return{t0:s,t1:s+DAY,key:new Date(s+IST).toISOString().slice(0,10),title:null};
}
export function periodText(machines,by,title,days,given={}){
  const {rows,ok,tgt}=lines(machines,by,given,days);
  return title+'\nPreset target: '+days+' working days\nMade / Given / Preset (% of given · % of preset)\n\n'+rows.join('\n')+(tgt?'\n\n'+ok+' of '+tgt+' at 70% or more of preset':'');
}

/* ===== Operator updates (every 90 minutes) and Telegram pairing ===== */
export const istDow=now=>new Date(now+IST).getUTCDay();
export const istDate=now=>new Date(now+IST).toISOString().slice(0,10);
export function matchPair(text,roster){
  const t=String(text||'').trim().replace(/^\/start(@\w+)?\s*/i,'').trim().toUpperCase();
  if(!t)return '';
  for(const [id,p] of Object.entries(roster||{}))if(p&&p.alert&&!p.left&&p.code&&String(p.code).toUpperCase()===t)return id;
  return '';
}
const TYPE_GRP={Sheeter:'paper',Flexo:'paper',Corrugator:'falli',Pasting:'paste',Die:'die',Stitching:'final','Folder gluer':'final'};
export const mGroup=m=>TYPE_GRP[m&&m.type]||'';
export function opRecipients(machine,crew,roster,tg,att={}){
  const away=id=>{const a=(att||{})[id];return !!a&&(a.s==='A'||a.s==='V')};
  const ok=id=>{const p=(roster||{})[id];return p&&p.alert&&!p.left&&tg&&tg[id]&&tg[id].chatId&&!away(id)};
  const here=((crew||{})[machine.id]||{}).ids||[];
  const elsewhere=new Set(Object.entries(crew||{}).filter(([k])=>k!==machine.id).flatMap(([,v])=>(v&&v.ids)||[]));
  const grp=mGroup(machine),set=new Set(here.filter(ok));
  for(const [id,p] of Object.entries(roster||{})){
    if(!p||elsewhere.has(id)||!ok(id))continue;
    if(p.tag===machine.id||(grp&&p.tag===grp))set.add(id);
  }
  if(!set.size&&machine.operator){
    const n=String(machine.operator).trim().toLowerCase();
    Object.entries(roster||{}).filter(([id,p])=>p&&String(p.name||'').trim().toLowerCase()===n&&ok(id)).forEach(([id])=>set.add(id));
  }
  return [...set];
}
export function opStale(jobs,machines,crew,roster,tg,state,now,staleMin=90,repeatMin=90,att={}){
  const ms=[...machines].sort((a,b)=>(a.order||0)-(b.order||0)),by={},next={};
  for(const m of ms){
    const rc=opRecipients(m,crew,roster,tg,att);if(!rc.length)continue;
    for(const j of jobs.filter(x=>x.status==='running'&&x.machineId===m.id)){
      const lu=ms_(j.lastUpdate)||ms_(j.started);if(!lu)continue;
      const age=now-lu;if(age<staleMin*6e4)continue;
      const prev=state&&state[j.id],same=prev&&prev.lu===lu;
      const due=!same||now-prev.sent>=(repeatMin-5)*6e4;
      next[j.id]={lu,sent:due?now:prev.sent};
      if(!due)continue;
      const line=(m.name||m.id)+' · '+(j.item||'')+' · '+nf(j.produced)+(j.target?' of '+nf(j.target):'')+' '+(j.unit||'')+' · no update for '+dur(age);
      for(const id of rc){const c=String(tg[id].chatId);(by[c]=by[c]||{lines:new Set(),ids:new Set()});by[c].lines.add(line);by[c].ids.add(j.id)}
    }
  }
  const msgs={};
  for(const [c,v] of Object.entries(by))msgs[c]={text:'Stale · '+tm(now)+'\n'+[...v.lines].join('\n'),ids:[...v.ids]};
  return{msgs,next};
}
