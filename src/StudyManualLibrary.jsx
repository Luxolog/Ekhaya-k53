import React,{useEffect,useState} from 'react';
import {BookOpen,Eye,School,RefreshCw} from 'lucide-react';

/** Ekhaya-owned study manual catalogue and school-level access control. */
export default function StudyManualLibrary({client,user}){
 const [manuals,setManuals]=useState([]),[schools,setSchools]=useState([]),[assignments,setAssignments]=useState([]);
 const [manualId,setManualId]=useState(''),[schoolId,setSchoolId]=useState(''),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){
  setBusy(true);setError('');
  try{
   const [m,s,a]=await Promise.all([
    client.from('study_manuals').select('id,code,title,description,audience_codes,source_reference,rights_status,version,status,published_at').order('title').limit(200),
    client.from('schools').select('id,name,status').eq('status','active').order('name').limit(100),
    client.from('school_study_manual_assignments').select('id,school_id,manual_id,enabled,assigned_at').limit(500)
   ]);
   if(m.error||s.error||a.error)throw m.error||s.error||a.error;
   setManuals(m.data||[]);setSchools(s.data||[]);setAssignments(a.data||[]);
   if(!manualId&&m.data?.length)setManualId(m.data[0].id);if(!schoolId&&s.data?.length)setSchoolId(s.data[0].id);
  }catch(e){setError('Could not load study manuals and school assignments: '+(e.message||'Unknown error'))}
  finally{setBusy(false)}
 }
 useEffect(()=>{load()},[]);
 async function assign(manual,enabled){
  if(!schoolId){setError('Select a school.');return}
  setBusy(true);setError('');setNotice('');
  try{
   const row=assignments.find(x=>x.manual_id===manual.id&&x.school_id===schoolId);
   const result=row?await client.from('school_study_manual_assignments').update({enabled}).eq('id',row.id):await client.from('school_study_manual_assignments').insert({manual_id:manual.id,school_id:schoolId,enabled,assigned_by:user?.id||user?.user?.id});
   if(result.error)throw result.error;setNotice(enabled?'Manual assigned to school learners.':'Manual access removed for this school.');await load();
  }catch(e){setError('Manual assignment failed: '+(e.message||'Unknown error'))}
  finally{setBusy(false)}
 }
 const chosen=manuals.find(m=>m.id===manualId);
 return <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">CONTENT PREVIEW · STUDY MANUALS</p><h2>Preview and assign study manuals</h2><p className="muted">Study manuals are independent of tests. Choose a manual such as Road Signs, preview its catalogue details, then grant a school access.</p></div><button className="secondary" type="button" disabled={busy} onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  {manuals.length===0?<p className="muted">No study manuals are in the central catalogue yet.</p>:<div className="form-grid"><label>Study manual<select value={manualId} onChange={e=>{setManualId(e.target.value);setPreview(null)}}>{manuals.map(m=><option key={m.id} value={m.id}>{m.title} · {m.status}</option>)}</select></label><label>Driving school<select value={schoolId} onChange={e=>setSchoolId(e.target.value)}><option value="">Choose active school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>}
  {chosen&&<article className="learner-question-preview"><div className="button-row"><h3><BookOpen size={18}/> {chosen.title}</h3><span className="tag">{chosen.status}</span></div><p>{chosen.description||'Study manual available in the central Ekhaya library.'}</p><p><b>Manual code:</b> {chosen.code} · <b>Version:</b> {chosen.version}</p><p><b>Audience:</b> {(chosen.audience_codes||[]).join(', ')||'All learners'}</p><p><b>Source:</b> {chosen.source_reference||'Central Ekhaya content'}</p><p><b>Rights status:</b> {chosen.rights_status||'Review pending'}</p><button type="button" className="secondary" onClick={()=>setPreview(preview?.id===chosen.id?null:chosen)}><Eye size={14}/> {preview?.id===chosen.id?'Hide manual details':'Preview manual details'}</button>{preview?.id===chosen.id&&<div className="notice">This is a catalogue preview. The manual's full reading content is opened through the learner study centre when its source file/content is attached.</div>}<div className="button-row"><button type="button" className="primary" disabled={busy||!schoolId||chosen.status!=='published'} onClick={()=>assign(chosen,true)}><School size={14}/> Assign to school</button><button type="button" className="secondary" disabled={busy||!schoolId} onClick={()=>assign(chosen,false)}>Unassign</button><span className="tag">{assignments.some(a=>a.manual_id===chosen.id&&a.school_id===schoolId&&a.enabled)?'Assigned':'Not assigned'}</span></div></article>}
 </section>;
}
