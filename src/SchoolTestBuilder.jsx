import React,{useEffect,useState} from 'react';
import {BookOpen,ClipboardCheck,Clock3,Plus,RefreshCw} from 'lucide-react';

export default function SchoolTestBuilder({client,school}){
 const [versions,setVersions]=useState([]),[categories,setCategories]=useState([]),[questions,setQuestions]=useState([]),[tests,setTests]=useState([]),[learners,setLearners]=useState([]),[selectedLearners,setSelectedLearners]=useState([]),[centralTests,setCentralTests]=useState([]),[centralTestId,setCentralTestId]=useState(''),[centralLearnerId,setCentralLearnerId]=useState(''),[publishedTestId,setPublishedTestId]=useState(''),[publishedLearnerId,setPublishedLearnerId]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState(''),[selected,setSelected]=useState([]);
 const [preview,setPreview]=useState(null),[previewMedia,setPreviewMedia]=useState({});
 const [code,setCode]=useState('FIRST-TEST'),[title,setTitle]=useState('First school practice test'),[description,setDescription]=useState(''),[duration,setDuration]=useState(30),[passMark,setPassMark]=useState(80);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){
  setError('');
  try{
   const [{data:v,error:ve},{data:c,error:ce},{data:t,error:te},{data:l,error:le},{data:ct,error:cte}]=await Promise.all([
    client.from('content_versions').select('id,title,status,version_code,notes').like('notes','School-scoped practice content; school_id='+school.id).order('created_at',{ascending:false}),
    client.from('content_categories').select('id,name').eq('is_active',true).order('name'),
    client.from('test_templates').select('id,code,title,status,duration_minutes,pass_mark_percent,content_versions(title),content_categories(name),test_template_questions(question_id)').eq('school_id',school.id).order('created_at',{ascending:false}),
    client.from('school_memberships').select('user_id').eq('school_id',school.id).eq('role','learner').eq('status','active').order('created_at',{ascending:false}),
    client.from('school_test_templates').select('test_template_id,test_templates(id,code,title,status,duration_minutes,pass_mark_percent)').eq('school_id',school.id)
   ]);
   if(ve||ce||te||le||cte)throw ve||ce||te||le||cte;
   setVersions(v||[]);setCategories(c||[]);setTests(t||[]);setCentralTests((ct||[]).map(x=>x.test_templates).filter(x=>x&&x.school_id==null&&x.status==='published'));
   const learnerIds=(l||[]).map(m=>m.user_id);let profiles=[];if(learnerIds.length){const {data:p,error:pe}=await client.from('profiles').select('id,full_name').in('id',learnerIds);if(pe)throw pe;profiles=p||[];}const profileMap=new Map(profiles.map(p=>[p.id,p.full_name]));setLearners((l||[]).map(m=>({...m,full_name:profileMap.get(m.user_id)||null})));
   if(!versionId&&v?.length)setVersionId(v.find(x=>x.status==='published')?.id||v[0].id);
   if(!categoryId&&c?.length)setCategoryId(c[0].id);
  }catch(e){setError(e.message||'Could not load school test builder.')}
 }
 async function loadQuestions(){
  if(!versionId||!categoryId){setQuestions([]);return}
  const {data,error}=await client.from('questions').select('id,question_code,prompt,status').eq('school_id',school.id).eq('content_version_id',versionId).eq('category_id',categoryId).eq('status','approved').order('question_code');
  if(error)setError(error.message);else setQuestions(data||[]);
  setSelected([]);
 }
 useEffect(()=>{load()},[school.id]);
 useEffect(()=>{loadQuestions()},[versionId,categoryId]);
 function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}
 async function previewTest(id){
  setBusy(true);setError('');setNotice('');
  try{
   const test=tests.find(t=>t.id===id);if(!test)throw new Error('Test not found.');
   const ids=(test.test_template_questions||[]).map(row=>row.question_id);
   if(!ids.length)throw new Error('This test has no questions to preview.');
   const {data:rows,error}=await client.from('questions').select('id,question_code,prompt,question_options(id,option_key,option_text),question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id)').in('id',ids);
   if(error)throw error;
   const byId=new Map((rows||[]).map(q=>[q.id,q]));
   const ordered=(test.test_template_questions||[]).sort((a,b)=>a.display_order-b.display_order).map(row=>byId.get(row.question_id)).filter(Boolean);
   const mediaItems=ordered.flatMap(q=>[...(q.question_media||[]),...(q.question_options||[]).flatMap(o=>o.question_media||[])]);
   const signed=await Promise.all(mediaItems.map(async item=>{const {data,error}=await client.storage.from('k53-content').createSignedUrl(item.storage_path,3600);if(error)throw error;return [item.id,data?.signedUrl||''];}));
   setPreviewMedia(Object.fromEntries(signed));setPreview({test,questions:ordered});
  }catch(e){setError(e.message||'Could not preview test.')}finally{setBusy(false)}
 }
async function create(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{
   const {data,error}=await client.rpc('k53_school_create_test_template',{p_school_id:school.id,p_content_version_id:versionId,p_category_id:categoryId,p_code:code.trim(),p_title:title.trim(),p_description:description.trim(),p_duration_minutes:Number(duration),p_pass_mark_percent:Number(passMark),p_question_ids:selected});
   if(error)throw error;
   setNotice('School test saved as a draft. Publish it to assign it to this school’s learners.');setSelected([]);await load();
  }catch(e){setError(e.message||'Could not create this school test.')}
  finally{setBusy(false)}
 }
 async function assignCentralTest(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{if(!centralTestId||!centralLearnerId)throw new Error('Choose a central test and learner.');
   const {error}=await client.rpc('k53_school_assign_test_to_learner',{p_school_id:school.id,p_test_template_id:centralTestId,p_learner_user_id:centralLearnerId});if(error)throw error;
   setNotice('Central Ekhaya test assigned to the selected learner.');setCentralLearnerId('');await load();
  }catch(e){setError(e.message||'Could not assign central test.')}finally{setBusy(false)}
 }
 async function assignPublishedTest(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{if(!publishedTestId||!publishedLearnerId)throw new Error('Choose a published test and learner.');
   const {error}=await client.rpc('k53_school_assign_test_to_learner',{p_school_id:school.id,p_test_template_id:publishedTestId,p_learner_user_id:publishedLearnerId});if(error)throw error;
   setNotice('Published test assigned to the selected learner.');setPublishedLearnerId('');await load();
  }catch(e){setError(e.message||'Could not assign published test.')}finally{setBusy(false)}
 }
 async function publish(id){
  setBusy(true);setError('');setNotice('');
  try{
   const {data:user,error:ue}=await client.auth.getUser();if(ue||!user?.user)throw ue||new Error('Could not verify current account.');
   // Assign all selected learners before publishing, so a failed assignment never leaves a published test with a misleading partial-success message.
   const {error:ae}=await client.from('school_test_templates').insert({school_id:school.id,test_template_id:id,assigned_by:user.user.id});if(ae&&ae.code!=='23505')throw ae;
   for(const learnerId of selectedLearners){const {error:la}=await client.rpc('k53_school_assign_test_to_learner',{p_school_id:school.id,p_test_template_id:id,p_learner_user_id:learnerId});if(la)throw la;}
   const {error:pe}=await client.rpc('k53_school_publish_test',{p_school_id:school.id,p_test_template_id:id});if(pe)throw pe;
   setNotice('Test published and assigned to the selected learners.');setSelectedLearners([]);await load();
  }catch(e){setError(e.message||'Test could not be published and assigned.')}
  finally{setBusy(false)}
 }
 return <section className="surface table-surface" aria-label="School first practice test">
  <div className="section-heading"><div><p className="eyebrow">SCHOOL ASSESSMENTS</p><h2>First practice test</h2><p className="muted">Build a test from this school’s approved questions. Published tests are assigned to this school only.</p></div><span className="tag">School-only</span></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  <form className="form-grid" onSubmit={create}>
   <label>Published school content<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Select published content</option>{versions.filter(v=>v.status==='published').map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label>
   <label>Question category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>Test code<input required value={code} onChange={e=>setCode(e.target.value)} /></label><label>Test title<input required value={title} onChange={e=>setTitle(e.target.value)} /></label>
   <label>Duration (minutes)<input type="number" min="1" max="240" required value={duration} onChange={e=>setDuration(e.target.value)} /></label><label>Pass mark (%)<input type="number" min="1" max="100" required value={passMark} onChange={e=>setPassMark(e.target.value)} /></label>
   <label className="full-width">Description<textarea rows="2" value={description} onChange={e=>setDescription(e.target.value)} /></label>
   <div className="full-width"><div className="section-heading"><b>Select approved school questions</b><span className="tag">{selected.length}/70 selected</span></div><div className="question-picker">{questions.map(q=><label className="question-pick" key={q.id}><input type="checkbox" checked={selected.includes(q.id)} onChange={()=>toggle(q.id)} /><span><b>{q.question_code}</b><small>{q.prompt}</small></span></label>)}{!questions.length&&<p className="muted">No approved questions for this published version and category. Create and approve school questions first.</p>}</div></div>
   <div className="form-actions"><button className="primary" disabled={busy||!versionId||!categoryId||selected.length<1||selected.length>70}>{busy?'Saving…':'Create school test draft'}</button><button type="button" className="secondary" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  </form>
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">EKHAYA CENTRAL TESTS</p><h2>Tests assigned by platform owner</h2><p className="muted">Assign a published central test to learners in this school. Central question bank remains owned and managed by Ekhaya.</p></div><span className="tag">Shared content</span></div>
   {centralTests.length===0?<p className="muted">No central tests have been assigned to this school yet.</p>:<form className="form-grid" onSubmit={assignCentralTest}><label>Central test<select required value={centralTestId} onChange={e=>setCentralTestId(e.target.value)}><option value="">Choose central test</option>{centralTests.map(t=><option key={t.id} value={t.id}>{t.title} · {t.code}</option>)}</select></label><label>Learner<select required value={centralLearnerId} onChange={e=>setCentralLearnerId(e.target.value)}><option value="">Choose learner</option>{learners.map(m=><option key={m.user_id} value={m.user_id}>{m.full_name||'Learner account'}</option>)}</select></label><div className="form-actions"><button className="primary" disabled={busy||!centralTestId||!centralLearnerId}>{busy?'Assigning…':'Assign central test to learner'}</button></div></form>}
   {centralTests.length>0&&<div className="table-wrap"><table><thead><tr><th>Test</th><th>Duration</th><th>Pass mark</th><th>Status</th></tr></thead><tbody>{centralTests.map(t=><tr key={t.id}><td>{t.title}</td><td>{t.duration_minutes} min</td><td>{t.pass_mark_percent}%</td><td><span className="tag green">Published by Ekhaya</span></td></tr>)}</tbody></table></div>}
  </section>
  <section className="surface table-surface" aria-label="Assign published test to learner"><div className="section-heading"><div><p className="eyebrow">INDIVIDUAL ACCESS</p><h2>Assign a published test</h2><p className="muted">Choose a published school test and one active learner. Only that learner receives access.</p></div></div><form className="form-grid" onSubmit={assignPublishedTest}><label>Published school test<select required value={publishedTestId} onChange={e=>setPublishedTestId(e.target.value)}><option value="">Choose published test</option>{tests.filter(t=>t.status==="published").map(t=><option key={t.id} value={t.id}>{t.title} · {t.code}</option>)}</select></label><label>School learner<select required value={publishedLearnerId} onChange={e=>setPublishedLearnerId(e.target.value)}><option value="">Choose learner</option>{learners.map(m=><option key={m.user_id} value={m.user_id}>{m.full_name||"Learner account"}</option>)}</select></label><div className="form-actions"><button className="primary" disabled={busy||!publishedTestId||!publishedLearnerId}>{busy?"Assigning…":"Assign published test"}</button></div></form></section>
  <div className="section-heading"><h3>Assign tests to individual learners</h3><span className="tag">{selectedLearners.length} selected</span></div><p className="muted">Select active learners before publishing. Published school tests will only be visible to learners individually assigned here.</p><div className="question-picker">{learners.map(m=><label className="question-pick" key={m.user_id}><input type="checkbox" checked={selectedLearners.includes(m.user_id)} onChange={()=>setSelectedLearners(old=>old.includes(m.user_id)?old.filter(x=>x!==m.user_id):[...old,m.user_id])}/><span><b>{m.full_name||"Learner account"}</b><small>{m.user_id.slice(0,8)}…</small></span></label>)}{!learners.length&&<p className="muted">No active learners in this school yet.</p>}</div><div className="section-heading"><h3>School test library</h3><span className="tag">{tests.length} tests</span></div>
  {!tests.length?<p className="muted">No school test created yet.</p>:<div className="table-wrap"><table><thead><tr><th>Test</th><th>Questions</th><th>Time</th><th>Pass mark</th><th>Status</th><th>Action</th></tr></thead><tbody>{tests.map(t=><tr key={t.id}><td><b>{t.title}</b><small>{t.code}</small></td><td>{t.test_template_questions?.length||0}</td><td><span className="table-meta"><Clock3 size={13}/>{t.duration_minutes} min</span></td><td>{t.pass_mark_percent}%</td><td><span className={'tag '+(t.status==='published'?'green':'')}>{t.status}</span></td><td><button className="mini-approve" disabled={busy} onClick={()=>previewTest(t.id)}>Preview</button>{t.status==='draft'?<button className="mini-approve" disabled={busy||selectedLearners.length===0} onClick={()=>publish(t.id)}>Publish & assign</button>:<span className="muted">Assigned to school</span>}</td></tr>)}</tbody></table></div>}
  {preview&&<section className="surface table-surface" aria-label="Test preview"><div className="section-heading"><div><p className="eyebrow">PRE-PUBLISH REVIEW</p><h2>{preview.test.title}</h2><p className="muted">{preview.questions.length} questions · {preview.test.duration_minutes} minutes · Pass mark {preview.test.pass_mark_percent}%</p></div><button className="secondary" onClick={()=>{setPreview(null);setPreviewMedia({});}}>Close preview</button></div>{preview.questions.map((q,i)=><article className="question-pick" key={q.id}><b>{i+1}. {q.question_code}</b><p>{q.prompt}</p>{(q.question_media||[]).filter(m=>!m.option_id).map(m=><div key={m.id}>{previewMedia[m.id]?<img src={previewMedia[m.id]} alt={m.alt_text||m.caption||'Question image'} style={{maxWidth:'100%',maxHeight:320,objectFit:'contain'}}/>:<p>{m.alt_text||m.caption||'Question image unavailable'}</p>}</div>)}<ol type="A">{(q.question_options||[]).sort((a,b)=>a.option_key.localeCompare(b.option_key)).map(o=><li key={o.id}>{o.option_text}{(o.question_media||[]).map(m=><div key={m.id}>{previewMedia[m.id]?<img src={previewMedia[m.id]} alt={m.alt_text||m.caption||'Answer option image'} style={{maxWidth:'100%',maxHeight:220,objectFit:'contain'}}/>:<small>{m.alt_text||m.caption||'Option image unavailable'}</small>}</div>)}</li>)}</ol></article>)}</section>}
  <p className="fine-print"><BookOpen size={14}/> Learners only see published tests assigned to their own school. The server validates school ownership and approved question keys.</p>
 </section>;
}
