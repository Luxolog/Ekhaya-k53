import React,{useEffect,useState} from 'react';
import {ClipboardCheck,Clock3,Plus,ShieldCheck} from 'lucide-react';

export default function TestTemplateManager({client}){
 const [versions,setVersions]=useState([]),[categories,setCategories]=useState([]),[questions,setQuestions]=useState([]),[templates,setTemplates]=useState([]),[schools,setSchools]=useState([]),[assignments,setAssignments]=useState([]),[assignSchool,setAssignSchool]=useState(''),[assignTemplate,setAssignTemplate]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState(''),[selected,setSelected]=useState([]);
 const [code,setCode]=useState(''),[title,setTitle]=useState(''),[description,setDescription]=useState(''),[duration,setDuration]=useState(30),[passMark,setPassMark]=useState(80);
 const [show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function loadBase(){
  const [v,c,t,s,a]=await Promise.all([
   client.from('content_versions').select('id,version_code,title,status').order('created_at',{ascending:false}),
   client.from('content_categories').select('id,name').eq('is_active',true).order('name'),
   client.from('test_templates').select('id,code,title,status,duration_minutes,pass_mark_percent,content_versions(title),content_categories(name),test_template_questions(question_id)').order('created_at',{ascending:false}),
   client.from('schools').select('id,name,slug,status').eq('status','active').order('name'),
   client.from('school_test_templates').select('id,school_id,test_template_id,schools(name),test_templates(title,status)').order('created_at',{ascending:false})
  ]);
  if(v.error||c.error||t.error||s.error||a.error)setError(v.error?.message||c.error?.message||t.error?.message||s.error?.message||a.error?.message);
  setVersions(v.data||[]);setCategories(c.data||[]);setTemplates(t.data||[]);setSchools(s.data||[]);setAssignments(a.data||[]);
  if(!assignSchool&&s.data?.length)setAssignSchool(s.data[0].id);
  if(!assignTemplate&&t.data?.some(x=>x.status==='published'))setAssignTemplate(t.data.find(x=>x.status==='published').id);
  if(!versionId&&v.data?.length)setVersionId(v.data[0].id);
  if(!categoryId&&c.data?.length)setCategoryId(c.data[0].id);
 }
 async function loadQuestions(){
  if(!versionId||!categoryId){setQuestions([]);return}
  const {data,error}=await client.from('questions').select('id,question_code,prompt,content_versions(status)').eq('content_version_id',versionId).eq('category_id',categoryId).eq('status','approved').order('question_code');
  if(error)setError(error.message);else setQuestions(data||[]);
  setSelected([]);
 }
 useEffect(()=>{loadBase()},[]);
 useEffect(()=>{loadQuestions()},[versionId,categoryId]);
 function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}
 async function create(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{
   const {error}=await client.rpc('k53_admin_create_test_template',{
    p_content_version_id:versionId,p_category_id:categoryId,p_code:code.trim(),p_title:title.trim(),p_description:description.trim(),
    p_duration_minutes:Number(duration),p_pass_mark_percent:Number(passMark),p_question_ids:selected
   });
   if(error)setError(error.message);
   else{setNotice('Practice test created as a draft. Publish the linked content version first, then publish the test.');setCode('');setTitle('');setDescription('');setSelected([]);setShow(false);await loadBase()}
  }catch(e){setError(e?.message||'Unexpected practice-test creation error.')}
  finally{setBusy(false)}
 }
 async function assignToSchool(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{const {data:user,error:userError}=await client.auth.getUser();if(userError||!user?.user)throw userError||new Error('Sign-in required.');
   const selectedTest=templates.find(t=>t.id===assignTemplate&&t.status==='published');const selectedSchool=schools.find(s=>s.id===assignSchool&&s.status==='active');
   if(!selectedTest||!selectedSchool)throw new Error('Choose a published central test and an active school.');
   if(assignments.some(a=>a.school_id===assignSchool&&a.test_template_id===assignTemplate))throw new Error('This test is already assigned to this school.');
   const {error}=await client.from('school_test_templates').insert({school_id:assignSchool,test_template_id:assignTemplate,assigned_by:user.user.id});if(error)throw error;
   setNotice('Published central practice test assigned to '+selectedSchool.name+'. The school can now assign it to learners.');await loadBase();
  }catch(e){setError(e?.message||'Could not assign test to school.')}finally{setBusy(false)}
 }
 async function publish(id){
  setBusy(true);setError('');setNotice('');
  try{
   const {error}=await client.rpc('k53_admin_publish_test_template',{p_test_template_id:id});
   if(error)setError(error.message);
   else{setNotice('Practice test is now published to learners.');await loadBase()}
  }catch(e){setError(e?.message||'Unexpected practice-test publishing error.')}
  finally{setBusy(false)}
 }
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">ASSESSMENT BUILDER</p><h1>Practice tests</h1><p className="muted">Assemble approved questions into timed learner assessments.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={16}/> Create test</button></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  {show&&<form className="surface template-builder" onSubmit={create}>
   <div className="section-heading"><div><p className="eyebrow">NEW ASSESSMENT</p><h2>Test configuration</h2></div><span className="tag amber">Draft until published</span></div>
   <div className="form-grid"><label>Content version<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Choose version</option>{versions.map(v=><option key={v.id} value={v.id}>{v.title} · {v.status}</option>)}</select></label><label>Question category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Test code<input required value={code} onChange={e=>setCode(e.target.value)} placeholder="ROAD-SIGNS-01"/></label><label>Test title<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Road signs practice test"/></label><label>Duration (minutes)<input type="number" min="1" max="240" required value={duration} onChange={e=>setDuration(e.target.value)}/></label><label>Pass mark (%)<input type="number" min="1" max="100" required value={passMark} onChange={e=>setPassMark(e.target.value)}/></label><label className="span-two">Description<textarea rows="2" value={description} onChange={e=>setDescription(e.target.value)} placeholder="What this test helps learners practise."/></label></div>
   <div className="notice">Choose between 1 and 70 approved questions. You can create a shorter practice test; 70 is the maximum.</div><div className="question-picker-head"><div><b>Select approved questions</b><small>{selected.length} of 70 selected · {questions.length} approved questions available in this category</small></div><span className={'tag '+(selected.length>=1&&selected.length<=70?'green':'amber')}>{selected.length}/70 chosen</span></div>
   <div className="question-picker">{questions.map(q=><label className="question-pick" key={q.id}><input type="checkbox" checked={selected.includes(q.id)} onChange={()=>toggle(q.id)}/><span><b>{q.question_code}</b><small>{q.prompt}</small></span></label>)}{questions.length===0&&<p className="muted picker-empty">No approved questions match this version and category yet.</p>}</div>
   <div className="form-actions"><button className="primary" disabled={busy||selected.length<1||selected.length>70||!versionId||!categoryId}>{busy?'Creating…':selected.length>=1&&selected.length<=70?'Create practice test':'Select between 1 and 70 questions'}</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div>
  </form>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">ASSESSMENT LIBRARY</p><h2>Practice test templates</h2></div><span className="tag">{templates.length} total</span></div>
   {templates.length===0?<div className="empty-state"><div className="empty-icon"><ClipboardCheck size={22}/></div><h3>No practice tests yet</h3><p>Publish verified questions, then create a test from the approved question bank.</p></div>:<div className="table-wrap"><table><thead><tr><th>Test</th><th>Category</th><th>Questions</th><th>Time</th><th>Status</th><th>Action</th></tr></thead><tbody>{templates.map(t=><tr key={t.id}><td><b>{t.title}</b><div className="mono">{t.code}</div></td><td>{t.content_categories?.name||'—'}</td><td>{t.test_template_questions?.length||0}</td><td><span className="table-meta"><Clock3 size={13}/>{t.duration_minutes} min</span></td><td><span className={'tag '+(t.status==='published'?'green':'')}>{t.status}</span></td><td>{t.status==='draft'?<button className="mini-approve" disabled={busy} onClick={()=>publish(t.id)}>Publish</button>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">SCHOOL DISTRIBUTION</p><h2>Assign a central test to a school</h2><p className="muted">Only published central tests and active schools can be linked. The school then assigns the test to its own learners.</p></div><span className="tag">Platform owner</span></div>
   <form className="form-grid" onSubmit={assignToSchool}><label>Published central test<select required value={assignTemplate} onChange={e=>setAssignTemplate(e.target.value)}><option value="">Choose test</option>{templates.filter(t=>t.status==='published'&&!t.school_id).map(t=><option key={t.id} value={t.id}>{t.title} · {t.code}</option>)}</select></label><label>Active school<select required value={assignSchool} onChange={e=>setAssignSchool(e.target.value)}><option value="">Choose school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name} · {s.slug}</option>)}</select></label><div className="form-actions"><button className="primary" disabled={busy||!assignSchool||!assignTemplate}>{busy?'Assigning…':'Assign published test'}</button></div></form>
   {assignments.length===0?<p className="muted">No central tests assigned to schools yet.</p>:<div className="table-wrap"><table><thead><tr><th>Test</th><th>School</th><th>Status</th></tr></thead><tbody>{assignments.map(a=><tr key={a.id}><td>{a.test_templates?.title||a.test_template_id}</td><td>{a.schools?.name||a.school_id}</td><td><span className="tag green">Assigned</span></td></tr>)}</tbody></table></div>}
  </section>
  <div className="learner-footnote"><ShieldCheck size={16}/> Publishing is blocked until the content version and every selected question have passed validation.</div>
 </div>;
}
