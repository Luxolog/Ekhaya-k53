import React,{useEffect,useState} from 'react';
import {BookOpen,CheckCircle2,Library,RefreshCw} from 'lucide-react';

export default function SchoolStudyManualAssignments({client,school,canManage=true}){
 const [manuals,setManuals]=useState([]),[assigned,setAssigned]=useState([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function load(){
  setLoading(true);setError('');
  const [{data:m,error:me},{data:a,error:ae}]=await Promise.all([
   client.from('study_manuals').select('id,code,title,description,audience_codes,version,status,rights_status').eq('status','published').order('title'),
   client.from('school_study_manual_assignments').select('id,manual_id,enabled,assigned_at').eq('school_id',school.id)
  ]);
  if(me||ae)setError(me?.message||ae?.message||'Could not load manual library.');
  setManuals(m||[]);setAssigned(a||[]);setLoading(false);
 }
 useEffect(()=>{load()},[client,school.id]);
 async function toggle(manual,enabled){
  if(!canManage)return;
  setBusy(true);setError('');setMessage('');
  try{
   const current=assigned.find(x=>x.manual_id===manual.id);
   let result;
   if(current)result=await client.from('school_study_manual_assignments').update({enabled}).eq('id',current.id).eq('school_id',school.id);
   else result=await client.from('school_study_manual_assignments').insert({school_id:school.id,manual_id:manual.id,enabled});
   if(result.error)throw result.error;
   setMessage(enabled?'Manual assigned to your school.':'Manual removed from learner access.');await load();
  }catch(e){setError(e.message||'Assignment could not be saved.')}
  finally{setBusy(false)}
 }
 return <section className="surface table-surface" aria-label="Study manual assignments">
  <div className="section-heading"><div><p className="eyebrow">LEARNER STUDY CENTRE</p><h2>Central study manuals</h2><p className="muted">Assign Ekhaya-published manuals to your learners. The central version remains managed by Ekhaya; your school cannot edit the master copy.</p></div><span className="tag"><Library size={14}/> Shared library</span></div>
  {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}
  {loading?<p className="muted">Loading published manuals…</p>:manuals.length===0?<div className="empty-state"><BookOpen size={22}/><h3>No published manuals available</h3><p>Ekhaya will show verified study material here once it is reviewed and published.</p></div>:<div className="table-wrap"><table><thead><tr><th>Manual</th><th>Codes</th><th>Version</th><th>Assigned</th><th>Action</th></tr></thead><tbody>{manuals.map(m=>{const row=assigned.find(a=>a.manual_id===m.id);return <tr key={m.id}><td><b>{m.title}</b><small style={{display:'block'}}>{m.description||m.code}</small></td><td>{(m.audience_codes||[]).join(', ')}</td><td>{m.version}</td><td>{row?.enabled?<span className="tag green">Assigned</span>:<span className="tag">Not assigned</span>}</td><td><button className={row?.enabled?'secondary':'primary'} disabled={busy||!canManage} onClick={()=>toggle(m,!row?.enabled)}>{busy?'Saving…':row?.enabled?'Unassign':'Assign manual'}</button></td></tr>})}</tbody></table></div>}
  <button className="secondary small-button" type="button" onClick={load}><RefreshCw size={14}/> Refresh library</button>
 </section>;
}
