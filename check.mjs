import admin from 'firebase-admin';
import {cfg,inWindow,findStale,findBreakdowns,findResolved} from './lib.mjs';
const c=cfg(),now=Date.now(),dry=process.env.DRY_RUN==='1';
if(!inWindow(now,c)){console.log('Outside hours, nothing to do');process.exit(0)}
admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore();
const [js,ms,st]=await Promise.all([db.collection('jobs').where('status','==','running').get(),db.collection('machines').get(),db.doc('config/staleAlerts').get()]);
const jobs=js.docs.map(d=>({id:d.id,...d.data()})),machines=ms.docs.map(d=>({id:d.id,...d.data()}));
const state=st.exists?(st.data().jobs||{}):{};
const {send,next}=findStale(jobs,machines,state,now,c);
const bd=st.exists?(st.data().breakdowns||{}):{};
const ps=await db.collection('pauses').where('reason','==','Breakdown').where('end','==',null).get();
const open=ps.docs.map(d=>({id:d.id,...d.data()})),openIds=new Set(open.map(p=>p.id));
const need=[...new Set(open.map(p=>p.jobId).filter(Boolean))];
const jobsById=Object.fromEntries((need.length?await db.getAll(...need.map(i=>db.collection('jobs').doc(i))):[]).filter(d=>d.exists).map(d=>[d.id,d.data()]));
const b=findBreakdowns(open,jobsById,machines,bd,now,c);
const gone=Object.keys(bd).filter(k=>!openIds.has(k));
const pausesById=Object.fromEntries((gone.length?await db.getAll(...gone.map(i=>db.collection('pauses').doc(i))):[]).filter(d=>d.exists).map(d=>[d.id,d.data()]));
const resolved=findResolved(bd,openIds,pausesById,machines);
console.log('Running',jobs.length,'· stale',send.length,'· breakdowns',b.send.length,'· resolved',resolved.length);
const lines=[];
if(b.send.length)lines.push('Breakdown',...b.send.map(x=>x.text));
if(resolved.length)lines.push('Back running',...resolved.map(x=>x.text));
if(send.length)lines.push('Stale jobs',...send.map(x=>x.text));
if(lines.length){
  const text=lines.join('\n');
  if(dry)console.log(text);
  else{const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})});
    if(!r.ok){console.error('Telegram failed',r.status,await r.text());process.exit(1)}}
}
if(!dry)await db.doc('config/staleAlerts').set({jobs:next,breakdowns:b.next,updated:admin.firestore.FieldValue.serverTimestamp()});
