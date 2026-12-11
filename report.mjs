import admin from 'firebase-admin';
import {istDayStart,dayOutput,dailyText} from './lib.mjs';
const now=Date.now(),dry=process.env.DRY_RUN==='1';
const day0=process.env.DAY?Date.parse(process.env.DAY+'T00:00:00+05:30'):istDayStart(now)-864e5;
const key=new Date(day0+5.5*36e5).toISOString().slice(0,10);
admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore(),T=admin.firestore.Timestamp;
const st=await db.doc('config/dailyReport').get();
if(!dry&&!process.env.DAY&&st.exists&&st.data().last===key){console.log('Already sent',key);process.exit(0)}
const from=T.fromMillis(day0);
const [fin,live,ms]=await Promise.all([
  db.collection('jobs').where('ended','>=',from).get(),
  db.collection('jobs').where('status','in',['running','paused']).get(),
  db.collection('machines').get()]);
const seen=new Map();
for(const d of [...fin.docs,...live.docs])seen.set(d.id,{id:d.id,...d.data()});
const jobs=[...seen.values()].filter(j=>j.started&&j.started.toMillis()<day0+864e5);
const minS=Math.min(...jobs.map(j=>j.started.toMillis()),day0);
const ps=await db.collection('pauses').where('start','>=',T.fromMillis(minS)).get();
const pauses=ps.docs.map(d=>({id:d.id,...d.data()}));
const machines=ms.docs.map(d=>({id:d.id,...d.data()}));
const text=dailyText(machines,dayOutput(jobs,pauses,day0,now),day0);
if(dry){console.log(text);process.exit(0)}
const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})});
if(!r.ok){console.error('Telegram failed',r.status,await r.text());process.exit(1)}
if(!process.env.DAY)await db.doc('config/dailyReport').set({last:key,sent:admin.firestore.FieldValue.serverTimestamp()});
