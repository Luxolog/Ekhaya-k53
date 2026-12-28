import React,{useEffect,useState} from 'react';
import {Eye,School,RefreshCw} from 'lucide-react';

/** Central test library: tests are browsed, previewed and assigned here, not from a content release screen. */
export default function TestLibrary({client,user}){
 const [tests,setTests]=useState([]),[schools,setSchools]=useState([]),[assignments,setAssignments]=useState([]);
 const [selectedSchool,setSelectedSchool]=useState(''),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){
  setBusy(true);setError('');
  try{
   const [t,s,a]=await Promise.all([
    client.from('test_templates').select('id,title,code,status,duration_minutes,pass_mark_percent,created_at').order('created_at',{ascending:false}).limit(100),
    client.from('schools').select('id,name,status').eq('status','active').order('name').limit(100),
    client.from('school_test_templates').select('id,school_id,test_template_id,created_at').order('created_at',{ascending:false}).limit(500)
   ]);
   if(t.error||s.error||a.error)throw t.error||s.error||a.error;
   setTests(t.data||[]);setSchools(s.data||[]);setAssignments(a.data||[]);
   if(!selectedSchool&&s.data?.length)setSelectedSchool(s.data[0].id);
  }catch(e){setError('Could not load central test library: '+(e.message||'Unknown error'))}
  finally{setBusy(false)}
 }
 useEffect(()=>{load()},[]);
 async function openPreview(test){
  setBusy(true);setError('');
  try{
   const links=await client.from('test_template_questions').select('question_id,display_order').eq('test_template_id',test.id).order('display_order').limit(70);
   if(links.error)throw links.error;
   const ids=(links.data||[]).map(x=>x.question_id);if(!ids.length)throw Error('This saved test has no linked questions yet.');
   // Fetch small batches to avoid PostgREST statement timeouts on large tests.
   const questionRows=[],optionRows=[],mediaRows=[];
   for(let start=0;start<ids.length;start+=10){
    const batch=ids.slice(start,start+10);
    const [q,o,m]=await Promise.all([
     client.from('questions').select('id,prompt,question_code').in('id',batch),
     client.from('question_options').select('question_id,option_key,option_text,display_order').in('question_id',batch).order('display_order'),
     client.from('question_media').select('question_id,storage_path,alt_text,caption,display_order').in('question_id',batch).order('display_order')
    ]);
    if(q.error||o.error||m.error)throw q.error||o.error||m.error;
    questionRows.push(...(q.data||[]));optionRows.push(...(o.data||[]));mediaRows.push(...(m.data||[]));
   }
   const ordered=ids.map(id=>{const row=questionRows.find(x=>x.id===id);return row?{...row,options:optionRows.filter(x=>x.question_id===id),media:mediaRows.filter(x=>x.question_id===id)}:null}).filter(Boolean);
   if(ordered.length!==ids.length)throw Error('Some linked questions are missing or inaccessible.');
   for(const q of ordered)for(const m of q.media){const signed=await client.storage.from('k53-content').createSignedUrl(m.storage_path,3600);if(signed.error)throw signed.error;m.signedUrl=signed.data?.signedUrl||'';}
   setPreview({...test,questions:ordered});
  }catch(e){setError('Preview failed: '+(e.message||'Unknown error'))}
  finally{setBusy(false)}
 }
 async function assign(test){
  if(test.status!=='published'){setError('Only a published test can be assigned to a school. Save and review the test, then publish it first.');return}
  if(!selectedSchool){setError('Choose a school first.');return}
  setBusy(true);setError('');setNotice('');
  try{
   const existing=await client.from('school_test_templates').select('id').eq('school_id',selectedSchool).eq('test_template_id',test.id).limit(1);
   if(existing.error)throw existing.error;
   if(existing.data?.length){setNotice('This test is already assigned to that school.');return}
   const result=await client.from('school_test_templates').insert({school_id:selectedSchool,test_template_id:test.id,assigned_by:user?.id||user?.user?.id});
   if(result.error)throw result.error;
   setNotice('Test assigned to the selected school.');await load();
  }catch(e){setError('Assignment failed: '+(e.message||'Unknown error'))}
  finally{setBusy(false)}
 }
 return <section className="surface table-surface">
  <div className="section-heading"><div><p className="eyebrow">QUESTION BANK · TEST LIBRARY</p><h2>Saved tests</h2><p className="muted">Select any saved test to preview it. Assign published tests directly to a school from here.</p></div><button className="secondary" type="button" disabled={busy} onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  <label style={{display:'block',maxWidth:420,margin:'12px 0'}}>Assign to school<select value={selectedSchool} onChange={e=>setSelectedSchool(e.target.value)}><option value="">Choose active school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  {tests.length===0?<p className="muted">No saved tests yet. Build and save a test in Test Builder; it will appear here.</p>:<div className="table-wrap"><table><thead><tr><th>Test</th><th>Status</th><th>Length</th><th>School assignment</th><th>Actions</th></tr></thead><tbody>{tests.map(t=><tr key={t.id}><td><b>{t.title}</b><small style={{display:'block'}}>{t.code||'Manual test name'}</small></td><td><span className="tag">{t.status}</span></td><td>{t.duration_minutes} min</td><td>{assignments.some(a=>a.test_template_id===t.id)?'Assigned':'Not assigned'}</td><td><div className="button-row"><button className="secondary small-button" type="button" disabled={busy} onClick={()=>openPreview(t)}><Eye size={14}/> Preview</button><button className="primary small-button" type="button" disabled={busy||t.status!=='published'||!selectedSchool} onClick={()=>assign(t)}><School size={14}/> Assign</button></div></td></tr>)}</tbody></table></div>}
  {preview&&<div className="media-modal-backdrop" onClick={()=>setPreview(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">TEST PREVIEW · REVIEW ONLY</p><h2>{preview.title}</h2><p className="muted">{preview.duration_minutes} min · {preview.questions.length} questions · answer key hidden</p></div><button className="secondary" type="button" onClick={()=>setPreview(null)}>Close</button></div>{preview.questions.map((q,i)=><article className="learner-question-preview" key={q.id}><b>Question {i+1} · {q.question_code}</b><p>{q.prompt}</p>{q.media.map((m,j)=><img key={j} src={m.signedUrl||''} alt={m.alt_text||'Question image'} style={{maxWidth:'100%',maxHeight:250}}/>)}{q.options.map(o=><div key={o.option_key}><b>{o.option_key}.</b> {o.option_text}</div>)}</article>)}</section></div>}
 </section>;
}
