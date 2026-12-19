import React,{useEffect,useState} from 'react';
import {Clock3,RefreshCw} from 'lucide-react';

const days=[['monday_minutes','Monday'],['tuesday_minutes','Tuesday'],['wednesday_minutes','Wednesday'],['thursday_minutes','Thursday'],['friday_minutes','Friday'],['saturday_minutes','Saturday'],['sunday_minutes','Sunday']];
const blank={learner_user_id:'',start_date:new Date().toLocaleDateString('en-CA'),end_date:'',monday_minutes:120,tuesday_minutes:120,wednesday_minutes:120,thursday_minutes:120,friday_minutes:120,saturday_minutes:0,sunday_minutes:0};

export default function SchoolStudySchedules({client,school,learners}){
 const [form,setForm]=useState(blank),[rows,setRows]=useState([]),[logs,setLogs]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function load(){
  setError('');
  const [{data:s,error:se},{data:l,error:le}]=await Promise.all([
   client.from('school_learner_study_schedules').select('*').eq('school_id',school.id).order('created_at',{ascending:false}),
   client.from('k53_study_sessions').select('id,learner_user_id,started_at,ended_at,duration_seconds,session_status').eq('school_id',school.id).order('started_at',{ascending:false}).limit(300)
  ]);
  if(se||le){setError(se?.message||le?.message);return}
  const names=new Map(learners.map(x=>[x.user_id,x.full_name||'Learner']));
  setRows((s||[]).map(x=>({...x,learner_name:names.get(x.learner_user_id)||'Learner'})));
  setLogs((l||[]).map(x=>({...x,learner_name:names.get(x.learner_user_id)||'Learner'})));
 }
 useEffect(()=>{load()},[school.id,learners.length]);
 async function save(e){
  e.preventDefault();setError('');setMessage('');
  if(!form.learner_user_id||!form.start_date||!form.end_date){setError('Select a learner and schedule start/end dates.');return}
  if(form.end_date<form.start_date){setError('End date must be on or after the start date.');return}
  for(const [key,label] of days){const n=Number(form[key]);if(!Number.isInteger(n)||n<0||n>180){setError(label+' allocation must be 0–180 minutes.');return}}
  setBusy(true);
  const payload={school_id:school.id,learner_user_id:form.learner_user_id,start_date:form.start_date,end_date:form.end_date,created_by:(await client.auth.getUser()).data.user.id,...Object.fromEntries(days.map(([k])=>[k,Number(form[k])]))};
  const {error}=await client.from('school_learner_study_schedules').insert(payload);
  if(error)setError(error.message);else{setMessage('Learner study schedule saved. Daily limits apply and the allowance resets at midnight South African time.');setForm(blank);await load()}
  setBusy(false);
 }
 async function remove(id){const {error}=await client.from('school_learner_study_schedules').delete().eq('id',id);if(error)setError(error.message);else{setMessage('Schedule removed.');load()}}
 const fmt=s=>Math.floor(Number(s||0)/60)+'m '+Number(s||0)%60+'s';
 return <section className="surface table-surface"><div className="section-heading"><div><h2><Clock3 size={18}/> Learner study time</h2><p className="muted">Set an individual date range and separate daily allocation. School managers cannot allocate more than 3 hours per day.</p></div><button className="secondary small-button" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
 {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}
 <form className="form-grid" onSubmit={save}>
 <label>Learner<select required value={form.learner_user_id} onChange={e=>setForm({...form,learner_user_id:e.target.value})}><option value="">Choose learner</option>{learners.map(x=><option key={x.user_id} value={x.user_id}>{x.full_name||x.user_id.slice(0,8)}</option>)}</select></label>
 <label>Schedule starts<input required type="date" value={form.start_date} onChange={e=>setForm({...form,start_date:e.target.value})}/></label>
 <label>Schedule ends<input required type="date" value={form.end_date} onChange={e=>setForm({...form,end_date:e.target.value})}/></label>
 {days.map(([key,label])=><label key={key}>{label} (minutes)<input type="number" min="0" max="180" step="5" value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/><small className="muted">Max 180 minutes</small></label>)}
 <div className="form-actions"><button className="primary" disabled={busy||!form.learner_user_id}>{busy?'Saving…':'Save study allocation'}</button></div></form>
 <h3>Schedules</h3>{rows.length===0?<p className="muted">No learner study schedules set yet.</p>:<div className="table-wrap"><table><thead><tr><th>Learner</th><th>Dates</th><th>Daily allocation</th><th>Manage</th></tr></thead><tbody>{rows.map(x=><tr key={x.id}><td>{x.learner_name}</td><td>{x.start_date} – {x.end_date}</td><td>{days.map(([k,l])=><div key={k}>{l}: {x[k]} min</div>)}</td><td><button className="secondary small-button" onClick={()=>remove(x.id)}>Remove</button></td></tr>)}</tbody></table></div>}
 <h3>Study activity logs</h3>{logs.length===0?<p className="muted">No study sessions recorded.</p>:<div className="table-wrap"><table><thead><tr><th>Learner</th><th>Started</th><th>Time counted</th><th>Status</th></tr></thead><tbody>{logs.map(x=><tr key={x.id}><td>{x.learner_name}</td><td>{new Date(x.started_at).toLocaleString()}</td><td>{fmt(x.duration_seconds)}</td><td><span className="tag">{x.session_status}</span></td></tr>)}</tbody></table></div>}
 </section>;
}
