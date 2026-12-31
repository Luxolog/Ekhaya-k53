import React,{useEffect,useState} from 'react';
import {ClipboardCheck,Clock3,Eye,MoveDown,MoveUp,Plus,ShieldCheck} from 'lucide-react';

export default function TestTemplateManager({client}){
 const [versions,setVersions]=useState([]),[categories,setCategories]=useState([]),[questions,setQuestions]=useState([]),[templates,setTemplates]=useState([]),[schools,setSchools]=useState([]),[assignments,setAssignments]=useState([]),[assignSchool,setAssignSchool]=useState(''),[assignTemplate,setAssignTemplate]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState(''),[selected,setSelected]=useState([]),[questionPage,setQuestionPage]=useState(0),[questionHasMore,setQuestionHasMore]=useState(false),[questionLoading,setQuestionLoading]=useState(false);
 const [manualOpen,setManualOpen]=useState(false),[manualTitle,setManualTitle]=useState(''),[manualDescription,setManualDescription]=useState(''),[manualQuestions,setManualQuestions]=useState([{prompt:'',options:['','',''],correct:0,image:null,imageCaption:''}]),[manualSaving,setManualSaving]=useState(false),[manualSaved,setManualSaved]=useState('');
 const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[duration,setDuration]=useState(30),[passMark,setPassMark]=useState(80),[totalMarks,setTotalMarks]=useState(70);
 const [mediaPreviewUrls,setMediaPreviewUrls]=useState({}); const [previewTemplate,setPreviewTemplate]=useState(null),[deleteTemplate,setDeleteTemplate]=useState(null),[deletePhrase,setDeletePhrase]=useState(''),[editingTemplate,setEditingTemplate]=useState(null);
 const [show,setShow]=useState(false),[preview,setPreview]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[validation,setValidation]=useState([]);
 async function loadBase(){
  setError('');setNotice('');setBusy(true);
  try{
   // Run each admin query sequentially: parallel RLS-heavy requests were saturating
   // the DB and returning statement_timeout on page load.
   const v=await client.from('content_versions').select('id,version_code,title,status').order('created_at',{ascending:false}).limit(50);
   if(v.error)throw new Error('Content versions: '+v.error.message);
   const c=await client.from('content_categories').select('id,name').eq('is_active',true).order('name').limit(50);
   if(c.error)throw new Error('Categories: '+c.error.message);
   const t=await client.from('test_templates').select('id,code,title,status,duration_minutes,pass_mark_percent,total_marks,content_version_id,category_id').order('created_at',{ascending:false}).limit(50);
   if(t.error)throw new Error('Saved tests: '+t.error.message);
   const s=await client.from('schools').select('id,name,slug,status').eq('status','active').order('name').limit(50);
   if(s.error)throw new Error('Active schools: '+s.error.message);
   const a=await client.from('school_test_templates').select('id,school_id,test_template_id,assigned_by,created_at').order('created_at',{ascending:false}).limit(100);
   if(a.error)throw new Error('School assignments: '+a.error.message);
   const templateIds=(t.data||[]).map(x=>x.id);
   let linksData=[];
   if(templateIds.length){const links=await client.from('test_template_questions').select('test_template_id,question_id,display_order').in('test_template_id',templateIds).order('display_order').limit(500);if(links.error)throw new Error('Test question links: '+links.error.message);linksData=links.data||[];}
   const versionMap=new Map((v.data||[]).map(x=>[x.id,x.title])),categoryMap=new Map((c.data||[]).map(x=>[x.id,x.name])),schoolMap=new Map((s.data||[]).map(x=>[x.id,x.name])),templateMap=new Map((t.data||[]).map(x=>[x.id,x.title]));
   const grouped={};for(const x of linksData)(grouped[x.test_template_id]||(grouped[x.test_template_id]=[])).push(x);
   setVersions(v.data||[]);setCategories(c.data||[]);setTemplates((t.data||[]).map(x=>({...x,content_versions:{title:versionMap.get(x.content_version_id)},content_categories:{name:categoryMap.get(x.category_id)},test_template_questions:grouped[x.id]||[]})));setSchools(s.data||[]);setAssignments((a.data||[]).map(x=>({...x,schools:{name:schoolMap.get(x.school_id)},test_templates:{title:templateMap.get(x.test_template_id)}})));
   if(!assignSchool&&s.data?.length)setAssignSchool(s.data[0].id);
   if(!assignTemplate&&t.data?.some(x=>x.status==='published'))setAssignTemplate(t.data.find(x=>x.status==='published').id);
   if(!versionId&&v.data?.length)setVersionId(v.data.find(x=>x.status==='published')?.id||v.data[0].id);
   if(!categoryId&&c.data?.length)setCategoryId(c.data[0].id);
  }catch(e){setError('Test Builder data load failed: '+(e?.message||'Unknown database error'));setVersions([]);setCategories([]);setTemplates([]);setSchools([]);setAssignments([]);}
  finally{setBusy(false);}
 }
 useEffect(()=>{loadBase();},[]);
 async function loadQuestions(page=0,append=false){
  if(!versionId||!categoryId){setQuestions([]);setQuestionHasMore(false);return;}
  setError('');setQuestionLoading(true);
  try{
   const {data:base,error}=await client.from('questions').select('id,question_code,prompt,status,content_version_id,category_id').eq('content_version_id',versionId).eq('category_id',categoryId).eq('status','approved').order('question_code').order('id').range(page*100,page*100+99);
   if(error)throw error;
   const ids=(base||[]).map(q=>q.id);
   if(!ids.length){if(!append){setQuestions([]);setSelected([]);}setQuestionHasMore(false);setQuestionPage(page);return;}
   const [opts,media]=await Promise.all([client.from('question_options').select('id,question_id,option_key,option_text').in('question_id',ids).order('display_order'),client.from('question_media').select('id,question_id,storage_path,alt_text,caption,media_type,display_order').in('question_id',ids).order('display_order')]);
   if(opts.error||media.error)throw opts.error||media.error;
   const group=(rows,key)=>{const grouped={};for(const row of rows||[])(grouped[row[key]]||(grouped[row[key]]=[])).push(row);return grouped;};
   const optionMap=group(opts.data,'question_id'),mediaMap=group(media.data,'question_id');
   const loaded=(base||[]).map(q=>({...q,content_versions:{status:versions.find(v=>v.id===q.content_version_id)?.status},question_options:optionMap[q.id]||[],question_media:mediaMap[q.id]||[]}));
   setQuestions(old=>append?[...old,...loaded]:loaded);setQuestionHasMore((base||[]).length===100);setQuestionPage(page);
  }catch(e){setError('Question list failed: '+e.message);if(!append)setQuestions([]);}
  finally{setQuestionLoading(false);}
 }
 useEffect(()=>{setQuestionPage(0);loadQuestions(0,false)},[versionId,categoryId]);
 function toggle(id){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}
 function move(id,delta){setSelected(old=>{const i=old.indexOf(id),j=i+delta;if(i<0||j<0||j>=old.length)return old;const next=[...old];[next[i],next[j]]=[next[j],next[i]];return next})}
 const ordered=selected.map(id=>questions.find(q=>q.id===id)).filter(Boolean);
 async function validateTest(){
  const problems=[];
  if(!title.trim())problems.push('Test title is required.');
  
  if(!versionId||!categoryId)problems.push('Choose a content version and category.');
  if(!Number.isInteger(Number(duration))||Number(duration)<1||Number(duration)>240)problems.push('Duration must be 1–240 minutes.');
  if(!Number.isInteger(Number(passMark))||Number(passMark)<1||Number(passMark)>100)problems.push('Pass mark must be 1–100%.');
  if(!Number.isInteger(Number(totalMarks))||Number(totalMarks)<1||Number(totalMarks)>1000)problems.push('Total marks must be 1–1,000.');
  const validQuestionCount=selected.length>=1&&selected.length<=70;
  if(!validQuestionCount)problems.push('Select 1–70 approved questions.');
  if(new Set(selected).size!==selected.length)problems.push('Duplicate question selection detected.');
  for(const q of ordered){if(!q.prompt?.trim())problems.push(q.question_code+': question text is empty.');if(!['draft','review','published'].includes(q.content_versions?.status))problems.push(q.question_code+': invalid or archived content version.');}
  const media=ordered.flatMap(q=>(q.question_media||[]).map(m=>({q,m})));
  for(const {q,m} of media){if(!m.storage_path)problems.push(q.question_code+': media is missing a storage path.');if(!m.alt_text?.trim())problems.push(q.question_code+': media needs alternative text for accessibility.');if(m.storage_path){const {error}=await client.storage.from('k53-content').download(m.storage_path);if(error)problems.push(q.question_code+': attached media could not be read from private storage ('+error.message+').');}}
  setValidation(problems);return problems;
 }
 async function create(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{const problems=await validateTest();if(problems.length)throw new Error('Please resolve the validation items shown below before saving.');
   if(editingTemplate){const {error}=await client.from('test_templates').update({title:title.trim(),description:description.trim(),duration_minutes:Number(duration),pass_mark_percent:Number(passMark)}).eq('id',editingTemplate.id).eq('status','draft');if(error)throw error;setNotice('Draft test details updated.');setEditingTemplate(null);}else{const {error}=await client.rpc('k53_admin_create_test_template_with_marks',{p_content_version_id:versionId,p_category_id:categoryId,p_code:'INTERNAL-'+Date.now().toString(36).toUpperCase(),p_title:title.trim(),p_description:description.trim(),p_duration_minutes:Number(duration),p_pass_mark_percent:Number(passMark),p_question_ids:selected,p_total_marks:Number(totalMarks)});if(error)throw error;setNotice('Test saved as draft with selected question order. Each question is equally weighted.');setSelected([]);}setTitle('');setDescription('');setShow(false);setPreview(false);await loadBase();
  }catch(e){setError(e?.message||'Unexpected practice-test creation error.')}
  finally{setBusy(false)}
 }
 async function openTemplatePreview(t){setBusy(true);setError('');setPreviewTemplate(null);try{const links=(t.test_template_questions||[]).slice().sort((a,b)=>a.display_order-b.display_order);const ids=links.map(x=>x.question_id);if(!ids.length)throw new Error('This saved test has no linked questions. Its draft record exists, but question links are missing.');const [questionsResult,optionsResult,mediaResult]=await Promise.all([client.from('questions').select('id,question_code,prompt,status').in('id',ids),client.from('question_options').select('question_id,option_key,option_text,display_order').in('question_id',ids).order('display_order'),client.from('question_media').select('question_id,storage_path,alt_text,caption,media_type,display_order').in('question_id',ids).order('display_order')]);if(questionsResult.error||optionsResult.error||mediaResult.error)throw questionsResult.error||optionsResult.error||mediaResult.error;const optionMap={},mediaMap={};for(const row of optionsResult.data||[])(optionMap[row.question_id]||(optionMap[row.question_id]=[])).push(row);for(const row of mediaResult.data||[])(mediaMap[row.question_id]||(mediaMap[row.question_id]=[])).push(row);const byId=new Map((questionsResult.data||[]).map(q=>[q.id,{...q,question_options:optionMap[q.id]||[],question_media:mediaMap[q.id]||[]}]));const previewQuestions=links.map(x=>byId.get(x.question_id)).filter(Boolean);if(previewQuestions.length!==ids.length)throw new Error('Preview loaded '+previewQuestions.length+' of '+ids.length+' linked questions. Some questions are hidden by permissions or missing from the bank.');setPreviewTemplate({...t,previewQuestions});}catch(e){setError('Preview could not load: '+(e.message||'Unknown error'));}finally{setBusy(false)}}
 async function deleteDraftTemplate(){if(!deleteTemplate||deletePhrase!=='Delete')return;setBusy(true);setError('');try{if(deleteTemplate.status!=='draft')throw new Error('Only drafts can be deleted.');const {error}=await client.from('test_templates').delete().eq('id',deleteTemplate.id).eq('status','draft');if(error)throw error;setNotice('Draft test deleted.');setDeleteTemplate(null);setDeletePhrase('');await loadBase();}catch(e){setError(e.message||'Delete failed.')}finally{setBusy(false)}}
 async function assignToSchool(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  try{const {data:user,error:userError}=await client.auth.getUser();if(userError||!user?.user)throw userError||new Error('Sign-in required.');
   const selectedTest=templates.find(t=>t.id===assignTemplate&&t.status==='published');const selectedSchool=schools.find(s=>s.id===assignSchool&&s.status==='active');
   if(!selectedTest||!selectedSchool)throw new Error('Choose a published central test and an active school.');
   if(assignments.some(a=>a.school_id===assignSchool&&a.test_template_id===assignTemplate))throw new Error('This test is already assigned to this school.');
   const {error}=await client.from('school_test_templates').insert({school_id:assignSchool,test_template_id:assignTemplate,assigned_by:user.user.id});if(error)throw error;
   setNotice('Published central practice test assigned to '+selectedSchool.name+'. The school can now assign it to its own learners.');await loadBase();
  }catch(e){setError(e?.message||'Could not assign test to school.')}finally{setBusy(false)}
 }
 async function publish(id){
  setBusy(true);setError('');setNotice('');
  try{
   const {error}=await client.rpc('k53_admin_publish_test_template',{p_test_template_id:id});
   if(error)throw error;
   setNotice('Practice test is now published to learners.');await loadBase();
  }catch(e){setError(e?.message||'Unexpected practice-test publishing error.')}finally{setBusy(false)}
 }
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">ASSESSMENT BUILDER</p><h1>Test Builder</h1><p className="muted">Select approved questions, set the title, timing and marks, preview the learner experience, then publish after validation.</p></div><div className="button-row"><button type="button" className="secondary" onClick={loadBase} disabled={busy}>Reload content lists</button><button className="primary" onClick={()=>{setShow(!show);setValidation([])}}><Plus size={16}/> Create test</button></div></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  <section className="surface table-surface" aria-label="Test creation workflow">
   <div className="section-heading"><div><p className="eyebrow">CONTROLLED WORKFLOW</p><h2>Build, review and release a test</h2><p className="muted">Tests are assembled from approved question-bank items. Saving creates a draft only; publishing and school assignment are separate actions.</p></div><span className="tag">Max 70 questions per test</span></div>
   <div className="stats-grid">
    <article className="stat-card"><div className="stat-icon"><ClipboardCheck size={19}/></div><p>Step 1</p><strong>Build</strong><small>Choose approved content and questions; give the test your own name.</small></article>
    <article className="stat-card"><div className="stat-icon"><Eye size={19}/></div><p>Step 2</p><strong>Preview</strong><small>Check question order, wording, options and images before release.</small></article>
    <article className="stat-card"><div className="stat-icon"><ShieldCheck size={19}/></div><p>Step 3</p><strong>Validate</strong><small>Confirm correct answers and server-side release checks.</small></article>
    <article className="stat-card"><div className="stat-icon"><ClipboardCheck size={19}/></div><p>Step 4</p><strong>Publish & assign</strong><small>Choose a school; school staff then assign to learners.</small></article>
   </div>
  </section>
  {show&&<section className="surface template-builder" aria-label="Create test form"><h2>{editingTemplate?'Edit draft test':'Create a test'}</h2><div className="form-grid">
   <label>Test title<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Name this test"/></label>
   <label>Content version<select required value={versionId} onChange={e=>{setVersionId(e.target.value);setSelected([])}}><option value="">Choose version</option>{versions.map(v=><option key={v.id} value={v.id}>{v.title} · {v.status}</option>)}</select></label>
   <label>Category<select required value={categoryId} onChange={e=>{setCategoryId(e.target.value);setSelected([])}}><option value="">Choose category</option>{categories.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
   <label>Duration (minutes)<input type="number" min="1" max="240" value={duration} onChange={e=>setDuration(e.target.value)} required/></label>
   <label>Pass mark (%)<input type="number" min="1" max="100" value={passMark} onChange={e=>setPassMark(e.target.value)} required/></label>
   <label>Total marks<input type="number" min="1" max="1000" value={totalMarks} onChange={e=>setTotalMarks(e.target.value)} required/></label>
   <label className="span-two">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} rows="2"/></label>
  </div>
  <h3>Approved question bank</h3><p className="muted">Select between 1 and 70 approved questions. Results load in stable pages of 100.</p>
  <div className="button-row"><span>{questions.length} loaded · {selected.length} selected</span><button type="button" className="secondary" disabled={questionLoading||questionPage===0} onClick={()=>loadQuestions(questionPage-1,false)}>Previous page</button><span>Page {questionPage+1}</span><button type="button" className="secondary" disabled={questionLoading||!questionHasMore} onClick={()=>loadQuestions(questionPage+1,true)}>Load next page</button></div>
  {questionLoading&&<p>Loading approved questions…</p>}
  {questions.length===0&&!questionLoading&&<p className="muted">No approved questions found for this version/category. Check Question Bank approval and filters.</p>}
  <div className="table-wrap"><table><thead><tr><th>Select</th><th>Reference</th><th>Question</th><th>Options</th><th>Images</th></tr></thead><tbody>{questions.map(q=><tr key={q.id}><td><input type="checkbox" checked={selected.includes(q.id)} disabled={!selected.includes(q.id)&&selected.length>=70} onChange={()=>toggle(q.id)}/></td><td>{q.question_code}</td><td>{q.prompt}</td><td>{q.question_options?.length||0}</td><td>{q.question_media?.length||0}</td></tr>)}</tbody></table></div>
  <h3>Final learner order</h3><ol>{ordered.map((q,i)=><li key={q.id}>{q.question_code} — {q.prompt}<button type="button" className="secondary" disabled={i===0} onClick={()=>move(q.id,-1)}>Move up</button><button type="button" className="secondary" disabled={i===ordered.length-1} onClick={()=>move(q.id,1)}>Move down</button><button type="button" className="secondary" onClick={()=>toggle(q.id)}>Remove</button></li>)}</ol>
  <div className="button-row"><button type="button" className="secondary" onClick={()=>{setShow(false);setEditingTemplate(null)}}>Cancel</button><button type="button" className="secondary" disabled={selected.length<1||selected.length>70} onClick={async()=>{const problems=await validateTest();setPreview(problems.length===0);if(problems.length) setError('Please resolve the validation items shown below before preview.')}}>Validate and preview</button><button type="button" className="primary" disabled={busy||selected.length<1||selected.length>70} onClick={()=>create({preventDefault(){}})}>{busy?'Saving…':'Validate and save draft'}</button></div>
  {validation.length>0&&<ul className="notice error">{validation.map((v,i)=><li key={i}>{v}</li>)}</ul>}
  {preview&&<div className="surface"><h3>LEARNER-FACING PREVIEW</h3><p>{title} · {duration} minutes · {ordered.length} questions · {totalMarks} marks</p><p>Answer key hidden in learner preview.</p>{ordered.map((q,i)=><article key={q.id}><b>Question {i+1}</b><p>{q.prompt}</p>{q.question_options?.map(o=><p key={o.id}>{o.option_key}. {o.option_text}</p>)}{q.question_media?.map(m=><p key={m.id}>Image: {m.alt_text} — {m.caption}</p>)}</article>)}</div>}
  </section>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">MANUAL AUTHORING · GEMINI NOT REQUIRED</p><h2>Manually add questions</h2><p className="muted">Add questions and answer options to the Question Bank as drafts. Approve them before assembling a publishable test.</p></div><button type="button" className="primary" onClick={()=>setManualOpen(v=>!v)}>{manualOpen?"Hide builder":"＋ Manual test"}</button></div>
  {manualOpen&&<form className="form-grid" onSubmit={async e=>{e.preventDefault();setManualSaving(true);setError('');setNotice('');try{
   if(!manualTitle.trim()||!versionId||!categoryId)throw new Error('Enter test name, content version and category.');
   if(manualQuestions.length<1||manualQuestions.length>70)throw new Error('A test must contain 1–70 questions.');
   for(let i=0;i<manualQuestions.length;i++){const q=manualQuestions[i];if(!q.prompt.trim()||q.options.length<2||q.options.some(v=>!v.trim())||q.correct<0||q.correct>=q.options.length)throw new Error('Complete question '+(i+1)+' and select its correct answer.');}
   for(let i=0;i<manualQuestions.length;i++){const q=manualQuestions[i],opts=q.options.map((v,j)=>({option_key:String.fromCharCode(65+j),option_text:v.trim(),is_correct:j===q.correct}));const {data:questionId,error}=await client.rpc('k53_admin_create_imported_question_draft',{p_content_version_id:versionId,p_category_id:categoryId,p_question_code:'MANUAL-'+crypto.randomUUID().slice(0,8).toUpperCase()+'-'+String(i+1).padStart(3,'0'),p_prompt:q.prompt.trim(),p_explanation:null,p_source_reference:'Manual test '+manualTitle.trim(),p_options:opts,p_correct_option_key:String.fromCharCode(65+q.correct)});if(error)throw new Error('Question '+(i+1)+' save failed: '+error.message);if(q.image){if(!questionId)throw new Error('Question '+(i+1)+' saved but RPC returned no ID for image attachment.');const ext=q.image.type==='image/jpeg'?'jpg':q.image.type==='image/png'?'png':'webp';const storagePath='questions/'+questionId+'/manual-'+crypto.randomUUID()+'.'+ext;const {error:uploadError}=await client.storage.from('k53-content').upload(storagePath,q.image,{contentType:q.image.type,upsert:false});if(uploadError)throw new Error('Question '+(i+1)+' saved, image upload failed: '+uploadError.message);const {error:mediaError}=await client.from('question_media').insert({question_id:questionId,storage_path:storagePath,alt_text:q.image.name,caption:q.imageCaption.trim()||null,media_type:'image',display_order:0,option_id:null,display_width:100,display_height:null});if(mediaError)throw new Error('Question '+(i+1)+' image uploaded but attachment record failed: '+mediaError.message);}}
   setNotice(manualQuestions.length+' questions saved as drafts in Question Bank. These are not yet a test: approve each question with its verified answer key, then use Create test to assemble and save the test record.');setManualOpen(false);setManualQuestions([{prompt:'',options:['','',''],correct:0,image:null,imageCaption:''}]);setManualTitle('');setManualDescription('');await loadBase();
  }catch(e){setError(e.message||'Manual test save failed.')}finally{setManualSaving(false)}}}>
   <label>Test title<input value={manualTitle} onChange={e=>setManualTitle(e.target.value)} required placeholder="K53 Manual Test"/></label>
   <label>Content version<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Choose version</option>{versions.map(v=><option key={v.id} value={v.id}>{v.title} · {v.status}</option>)}</select>{versions.length===0&&<small className="notice error">No versions loaded. Check the load error above or click Reload content lists.</small>}</label>
   <label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>Duration (minutes)<input type="number" min="1" max="240" value={duration} onChange={e=>setDuration(e.target.value)} required/></label>
   <label>Pass mark (%)<input type="number" min="1" max="100" value={passMark} onChange={e=>setPassMark(e.target.value)} required/></label>\n   <label>Total marks<input type="number" min="1" max="1000" value={totalMarks} onChange={e=>setTotalMarks(e.target.value)} required/></label>
   <label className="span-two">Description<textarea rows="2" value={manualDescription} onChange={e=>setManualDescription(e.target.value)}/></label>
   {manualQuestions.map((q,i)=><article className="surface learner-question-preview span-two" key={i}><div className="section-heading"><b>Question {i+1}</b><button type="button" className="secondary" disabled={manualQuestions.length===1} onClick={()=>setManualQuestions(old=>old.filter((_,j)=>j!==i))}>Remove</button></div><label>Question text<textarea rows="3" required value={q.prompt} onChange={e=>setManualQuestions(old=>old.map((x,j)=>j===i?{...x,prompt:e.target.value}:x))}/></label><label>Question image (JPG, PNG or WebP, max 10 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0]||null;if(file&&(file.size>10*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))){setError('Image must be JPG, PNG or WebP and no larger than 10 MB.');e.target.value='';return;}setError('');setManualQuestions(old=>old.map((x,j)=>j===i?{...x,image:file}:x));}}/>{q.image&&<small>{q.image.name} selected</small>}</label><label>Image caption (optional)<input value={q.imageCaption||''} onChange={e=>setManualQuestions(old=>old.map((x,j)=>j===i?{...x,imageCaption:e.target.value}:x))}/></label><div className="form-grid">{q.options.map((opt,j)=><label key={j}>Option {String.fromCharCode(65+j)}<input required value={opt} onChange={e=>setManualQuestions(old=>old.map((x,k)=>k===i?{...x,options:x.options.map((v,n)=>n===j?e.target.value:v)}:x))}/></label>)}</div><label>Correct answer<select value={q.correct} onChange={e=>setManualQuestions(old=>old.map((x,j)=>j===i?{...x,correct:Number(e.target.value)}:x))}>{q.options.map((_,j)=><option key={j} value={j}>{String.fromCharCode(65+j)}</option>)}</select></label></article>)}
   <div className="button-row span-two"><button type="button" className="secondary" disabled={manualQuestions.length>=70} onClick={()=>setManualQuestions(old=>[...old,{prompt:'',options:['','',''],correct:0,image:null,imageCaption:''}])}>＋ Add question</button><button type="submit" className="primary" disabled={manualSaving}>{manualSaving?'Saving…':'Save questions to Question Bank'}</button></div>
  </form>}
  </section>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">ASSESSMENT LIBRARY</p><h2>Practice test templates</h2></div><span className="tag">{templates.length} total</span></div>
   {templates.length===0?<div className="empty-state"><div className="empty-icon"><ClipboardCheck size={22}/></div><h3>No practice tests yet</h3><p>Publish verified questions, then create a test from the approved question bank.</p></div>:<div className="table-wrap"><table><thead><tr><th>Test name</th><th>Category</th><th>Questions</th><th>Time</th><th>Status</th><th>Assigned schools</th><th>Actions</th></tr></thead><tbody>{templates.map(t=><tr key={t.id}><td><b>{t.title}</b></td><td>{t.content_categories?.name||'—'}</td><td>{t.test_template_questions?.length||0}</td><td><span className="table-meta"><Clock3 size={13}/>{t.duration_minutes} min</span></td><td><span className={'tag '+(t.status==='published'?'green':'')}>{t.status}</span></td><td>{assignments.filter(a=>a.test_template_id===t.id).map(a=><span className="tag green" key={a.id}>{a.schools?.name||schools.find(s=>s.id===a.school_id)?.name||'School'}</span>)}{assignments.every(a=>a.test_template_id!==t.id)&&<span className="muted">Not assigned</span>}</td><td><button type="button" disabled={busy} onClick={()=>openTemplatePreview(t)}>Preview</button>{t.status==='draft'&&<><button type="button" disabled={busy} onClick={()=>{setEditingTemplate(t);setTitle(t.title||'');setDescription(t.description||'');setDuration(t.duration_minutes||30);setPassMark(t.pass_mark_percent||80);setTotalMarks(t.total_marks||1);setShow(true);setValidation([])}}>Edit details</button><button className="mini-approve" disabled={busy} onClick={()=>publish(t.id)}>Publish</button><button type="button" disabled={busy} onClick={()=>{setDeleteTemplate(t);setDeletePhrase('')}}>Delete</button></>}{t.status==='draft'&&<small>Publish requires a published version and validated approved answer keys.</small>}</td></tr>)}</tbody></table></div>}
  </section>
  {previewTemplate&&<div role="dialog" aria-modal="true" className="test-preview-overlay"><section className="surface learner-test-preview test-preview-dialog"><div className="section-heading"><div><p className="eyebrow">TEST PREVIEW · LEARNER VIEW</p><h2>{previewTemplate.title}</h2><p className="muted">{previewTemplate.duration_minutes} minutes · {previewTemplate.previewQuestions.length} questions · Answer key hidden</p></div><button type="button" className="secondary" onClick={()=>setPreviewTemplate(null)}>Close preview ✕</button></div>{previewTemplate.previewQuestions.map((q,i)=><article className="learner-question-preview" key={q.id}><b>Question {i+1}</b><p>{q.prompt}</p>{q.question_media?.map((m,j)=><div key={j} className="question-preview-media"><img src={client.storage.from('k53-content').getPublicUrl(m.storage_path).data.publicUrl} alt={m.alt_text||'Question image'} style={{maxWidth:'100%',height:'auto'}}/><small>{m.caption}</small></div>)}{(q.question_options||[]).sort((a,b)=>a.option_key.localeCompare(b.option_key)).map(o=><p key={o.option_key}><b>{o.option_key}.</b> {o.option_text}</p>)}</article>)}</section></div>}
  {deleteTemplate&&<section className="surface template-builder" role="dialog" aria-modal="true"><h2>Security confirmation: Delete test?</h2><p>Deleting {deleteTemplate.title} is permanent. Type <b>Delete</b> to confirm.</p><label>Type Delete<input value={deletePhrase} onChange={e=>setDeletePhrase(e.target.value)} /></label><button type="button" onClick={()=>{setDeleteTemplate(null);setDeletePhrase('')}}>Cancel</button><button type="button" disabled={busy||deletePhrase!=='Delete'} onClick={deleteDraftTemplate}>Confirm Delete</button></section>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">SCHOOL DISTRIBUTION</p><h2>Assign a central test to a school</h2><p className="muted">Only published central tests and active schools can be linked. The school then assigns the test to its own learners.</p></div><span className="tag">Platform owner</span></div>
   <form className="form-grid" onSubmit={assignToSchool}><label>Published central test<select required value={assignTemplate} onChange={e=>setAssignTemplate(e.target.value)}><option value="">Choose test</option>{templates.filter(t=>t.status==='published'&&!t.school_id).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label><label>Active school<select required value={assignSchool} onChange={e=>setAssignSchool(e.target.value)}><option value="">Choose school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name} · {s.slug}</option>)}</select></label><div className="form-actions"><button className="primary" disabled={busy||!assignSchool||!assignTemplate}>{busy?'Assigning…':'Assign published test'}</button></div></form>
   {assignments.length===0?<p className="muted">No central tests assigned to schools yet.</p>:<div className="table-wrap"><table><thead><tr><th>Assigned test</th><th>Driving school</th><th>Assignment status</th><th>Assigned on</th></tr></thead><tbody>{assignments.map(a=><tr key={a.id}><td><b>{a.test_templates?.title||'Unknown test'}</b></td><td><b>{a.schools?.name||'Unknown school'}</b><div className="mono">{schools.find(s=>s.id===a.school_id)?.slug||a.school_id.slice(0,8)}</div></td><td><span className="tag green">Assigned · Published</span></td><td>{a.created_at?new Date(a.created_at).toLocaleDateString():'—'}</td></tr>)}</tbody></table></div>}
  </section>
  <div className="learner-footnote"><ShieldCheck size={16}/> Publish is server-gated until the content version and every selected question have a verified answer key. No test is published by saving a draft.</div>
 </div>;
}

.test-preview-overlay{position:fixed;inset:0;z-index:9999;background:rgba(8,18,32,.72);display:flex;align-items:flex-start;justify-content:center;padding:24px;overflow:auto}.test-preview-dialog{width:min(100%,1000px);max-height:none;margin:auto;background:var(--surface,#fff);box-shadow:0 20px 60px rgba(0,0,0,.25)}.test-preview-dialog .section-heading{position:sticky;top:0;background:inherit;z-index:2;padding:12px 0}.test-preview-dialog .learner-question-preview{margin:16px 0;padding:20px;border:1px solid var(--border,#ddd);border-radius:12px}.question-preview-media{margin:12px 0}.question-preview-media img{display:block;max-height:360px;object-fit:contain}
