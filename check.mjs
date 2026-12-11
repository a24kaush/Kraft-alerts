import admin from 'firebase-admin';
import {cfg,inWindow,findStale,findPauses,findResolved,digestDue,buildMessage,REASONS} from './lib.mjs';
const c=cfg(),now=Date.now(),dry=process.env.DRY_RUN==='1';
if(!inWindow(now,c)){console.log('Outside hours, nothing to do');process.exit(0)}
admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore();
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
  else{const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})});
    if(!r.ok){console.error('Telegram failed',r.status,await r.text());process.exit(1)}}
}
if(!dry)await db.doc('config/staleAlerts').set({jobs:stale.next,breakdowns:pauses.next,digestAt:digest?now:(S.digestAt||0),updated:admin.firestore.FieldValue.serverTimestamp()});
