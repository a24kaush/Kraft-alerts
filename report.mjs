import admin from 'firebase-admin';
import {givenOutput,dayOutput,dailyText,period,periodText,workDays} from './lib.mjs';
const now=Date.now(),dry=process.env.DRY_RUN==='1';
const kind=process.env.PERIOD||'daily',P=period(kind,now,process.env.DAY),day0=P.t0,key=P.key,fld=kind==='daily'?'last':kind==='weekly'?'lastWeek':'lastMonth';
admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore(),T=admin.firestore.Timestamp;
const st=await db.doc('config/dailyReport').get();
if(!dry&&!process.env.DAY&&st.exists&&st.data()[fld]===key){console.log('Already sent',key);process.exit(0)}
const from=T.fromMillis(day0);
const [fin,live,ms]=await Promise.all([
  db.collection('jobs').where('ended','>=',from).get(),
  db.collection('jobs').where('status','in',['running','paused']).get(),
  db.collection('machines').get()]);
const seen=new Map();
for(const d of [...fin.docs,...live.docs])seen.set(d.id,{id:d.id,...d.data()});
const jobs=[...seen.values()].filter(j=>j.started&&j.started.toMillis()<P.t1);
const minS=Math.min(...jobs.map(j=>j.started.toMillis()),day0);
const ps=await db.collection('pauses').where('start','>=',T.fromMillis(minS)).get();
const pauses=ps.docs.map(d=>({id:d.id,...d.data()}));
const machines=ms.docs.map(d=>({id:d.id,...d.data()}));
const by=dayOutput(jobs,pauses,day0,now,P.t1);
const given=givenOutput(jobs,day0,P.t1);
const text=kind==='daily'?dailyText(machines,by,day0,given):periodText(machines,by,P.title,workDays(day0,P.t1),given);
if(dry){console.log(text);process.exit(0)}
const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})});
if(!r.ok){console.error('Telegram failed',r.status,await r.text());process.exit(1)}
if(!process.env.DAY)await db.doc('config/dailyReport').set({[fld]:key,sent:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
