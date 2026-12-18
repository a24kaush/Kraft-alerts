import admin from 'firebase-admin';
import {cfg,inWindow,findStale,findPauses,findResolved,digestDue,buildMessage,REASONS,matchPair,opStale,istDate,istDow} from './lib.mjs';
const c=cfg(),now=Date.now(),dry=process.env.DRY_RUN==='1';
admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore();
const tgApi=(m,b)=>fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/'+m,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
const TG=db.doc('config/telegram'),tgs=await TG.get(),T=tgs.exists?tgs.data():{};
const rs=await db.doc('manpower/roster').get(),roster=rs.exists?(rs.data().items||{}):{};
// pair people who sent /start CODE to the bot (runs on every check)
try{
  const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/getUpdates?timeout=0&offset='+((T.offset||0))+'&allowed_updates=%5B%22message%22%5D');
  const j=r.ok?await r.json():{result:[]};let off=T.offset||0;const add={};
  for(const u of j.result||[]){off=Math.max(off,u.update_id+1);const m=u.message;
    if(!m||!m.chat||m.chat.type!=='private'||!m.text)continue;
    const id=matchPair(m.text,roster);
    if(id){add[id]={chatId:m.chat.id,name:roster[id].name,at:now};console.log('Paired',roster[id].name);if(!dry)await tgApi('sendMessage',{chat_id:m.chat.id,text:'Paired · '+roster[id].name})}
    else if(/^\/start/i.test(m.text)&&!dry)await tgApi('sendMessage',{chat_id:m.chat.id,text:'Send /start and your code'})}
  if(!dry&&(Object.keys(add).length||off!==(T.offset||0))){await TG.set({people:add,offset:off},{merge:true});T.people={...(T.people||{}),...add};T.offset=off}
}catch(e){console.error('Pairing check failed',e.message)}
if(!inWindow(now,c)){console.log('Outside hours, nothing to do');process.exit(0)}
const [js,ms,st]=await Promise.all([db.collection('jobs').where('status','==','running').get(),db.collection('machines').get(),db.doc('config/staleAlerts').get()]);
const jobs=js.docs.map(d=>({id:d.id,...d.data()})),machines=ms.docs.map(d=>({id:d.id,...d.data()}));
const S=st.exists?st.data():{};
const stale=findStale(jobs,machines,S.jobs||{},now,c);
const bd=S.breakdowns||{};
const ps=await db.collection('pauses').where('reason','in',REASONS).where('end','==',null).get();
const open=ps.docs.map(d=>({id:d.id,...d.data()})),openIds=new Set(open.map(p=>p.id));
const need=[...new Set(open.map(p=>p.jobId).filter(Boolean))];
const jobsById=Object.fromEntries((need.length?await db.getAll(...need.map(i=>db.collection('jobs').doc(i))):[]).filter(d=>d.exists).map(d=>[d.id,d.data()]));
const pauses=findPauses(open,jobsById,machines,bd,now);
const gone=Object.keys(bd).filter(k=>!openIds.has(k));
const pausesById=Object.fromEntries((gone.length?await db.getAll(...gone.map(i=>db.collection('pauses').doc(i))):[]).filter(d=>d.exists).map(d=>[d.id,d.data()]));
const resolved=findResolved(bd,openIds,pausesById,machines);
const digest=digestDue(S.digestAt,now,c);
console.log('Running',jobs.length,'· stale',stale.all.length,'· paused',pauses.all.length,'· new',stale.fresh.length+pauses.fresh.length,'· resolved',resolved.length,'· digest',digest);
const text=buildMessage({pauses,stale,resolved,digest,running:jobs.length,now});
if(text){
  if(dry)console.log(text);
  else{const r=await tgApi('sendMessage',{chat_id:process.env.TELEGRAM_CHAT_ID,text});
    if(!r.ok){console.error('Telegram failed',r.status,await r.text());process.exit(1)}}
}
// operator nudge: a running job with no update for 90 minutes goes to the people ticked on that machine, repeated every 90 minutes until it is updated. Never on Saturday.
if(istDow(now)!==6){
  const cs=await db.doc('manpower/'+istDate(now)).get(),cd=cs.exists?cs.data():{},crew=cd.crew||{},att=cd.att||{};
  const prevS=T.opStale||{};
  const {msgs,next}=opStale(jobs,machines,crew,roster,T.people||{},prevS,now,Number(process.env.OP_STALE_MIN)||90,Number(process.env.OP_REPEAT_MIN)||90,att);
  console.log('Operator nudge · people',Object.keys(msgs).length);
  for(const [chat,m] of Object.entries(msgs)){
    if(dry){console.log('To',chat+':\n'+m.text);continue}
    const r=await tgApi('sendMessage',{chat_id:chat,text:m.text});
    if(!r.ok){console.error('Operator send failed',chat,r.status);for(const id of m.ids){if(prevS[id])next[id]=prevS[id];else delete next[id]}}}
  if(!dry)await TG.set({opStale:next},{mergeFields:['opStale']});
}
if(!dry)await db.doc('config/staleAlerts').set({jobs:stale.next,breakdowns:pauses.next,digestAt:digest?now:(S.digestAt||0),updated:admin.firestore.FieldValue.serverTimestamp()});
