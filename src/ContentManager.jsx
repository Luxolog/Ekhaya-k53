import React,{useEffect,useState} from 'react';
import {BookOpen,CheckCircle2,ChevronDown,FilePlus2,Library,Plus,ShieldCheck,UploadCloud} from 'lucide-react';

const emptyOptions=[{option_key:'A',option_text:'',is_correct:true},{option_key:'B',option_text:'',is_correct:false},{option_key:'C',option_text:'',is_correct:false},{option_key:'D',option_text:'',is_correct:false}];

export default function ContentManager({client}) {
 const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState([]);
 const [showCategory,setShowCategory]=useState(false),[showQuestion,setShowQuestion]=useState(false);
 const [categoryCode,setCategoryCode]=useState(''),[categoryName,setCategoryName]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState('');
 const [questionCode,setQuestionCode]=useState(''),[prompt,setPrompt]=useState(''),[explanation,setExplanation]=useState('');
 const [options,setOptions]=useState(emptyOptions),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(){
  setError('');
  const [c,v,q]=await Promise.all([
   client.from('content_categories').select('id,code,name,is_active').order('name'),
   client.from('content_versions').select('id,version_code,title,status').order('created_at',{ascending:false}),
   client.from('questions').select('id,question_code,prompt,status,content_versions(title),content_categories(name)').order('created_at',{ascending:false}).limit(100)
  ]);
  if(c.error||v.error||q.error)setError(c.error?.message||v.error?.message||q.error?.message);
  setCategories(c.data||[]);setVersions(v.data||[]);setQuestions(q.data||[]);
  if(!versionId&&v.data?.length)setVersionId(v.data.find(x=>x.status==='draft'||x.status==='review')?.id||'');
  if(!categoryId&&c.data?.length)setCategoryId(c.data[0].id);
 }
 useEffect(()=>{load()},[]);
 async function addCategory(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  const {error}=await client.from('content_categories').insert({code:categoryCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),name:categoryName.trim()});
  if(error)setError(error.message);else{setCategoryCode('');setCategoryName('');setShowCategory(false);setNotice('Category created.');await load()}
  setBusy(false);
 }
 function updateOption(i,key,value){setOptions(old=>old.map((o,index)=>index===i?{...o,[key]:value}:key==='is_correct'?{...o,is_correct:false}:o))}
 async function addQuestion(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  const {data,error}=await client.rpc('k53_admin_create_question',{
   p_content_version_id:versionId,p_category_id:categoryId,p_question_code:questionCode.trim(),
   p_prompt:prompt.trim(),p_explanation:explanation.trim(),
   p_options:options.map(o=>({...o,option_text:o.option_text.trim()}))
  });
  if(error)setError(error.message);else{setNotice('Question saved as draft. Review it before publishing.');setQuestionCode('');setPrompt('');setExplanation('');setOptions(emptyOptions);setShowQuestion(false);await load()}
  setBusy(false);
 }
 async function reviewQuestion(id,approved){
  setBusy(true);setError('');setNotice('');
  const {error}=await client.rpc('k53_admin_review_question',{p_question_id:id,p_approved:approved});
  if(error)setError(error.message);else{setNotice(approved?'Question approved.':'Question rejected.');await load()}
  setBusy(false);
 }
 async function publishVersion(id){
  setBusy(true);setError('');setNotice('');
  const {error}=await client.rpc('k53_admin_publish_content_version',{p_version_id:id});
  if(error)setError(error.message);else{setNotice('Content version published.');await load()}
  setBusy(false);
 }
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">CENTRAL CONTENT</p><h1>Question bank</h1><p className="muted">Create, review and publish Ekhaya-owned K53 learning content.</p></div><div className="button-row"><button className="secondary" onClick={()=>setShowCategory(!showCategory)}><Plus size={16}/> Category</button><button className="primary" onClick={()=>setShowQuestion(!showQuestion)}><FilePlus2 size={16}/> Add question</button></div></div>
  <div className="mini-stats"><div><b>{categories.length}</b><span>Categories</span></div><div><b>{questions.length}</b><span>Questions shown</span></div><div><b>{versions.length}</b><span>Content versions</span></div></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  {showCategory&&<form className="surface form-grid" onSubmit={addCategory}><div className="form-heading"><h2>Create category</h2><span className="tag">Content taxonomy</span></div><label>Category code<input required value={categoryCode} onChange={e=>setCategoryCode(e.target.value)} placeholder="ROAD_SIGNS"/></label><label>Category name<input required value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="Road signs"/></label><div className="form-actions"><button className="primary" disabled={busy}>Save category</button><button type="button" className="secondary" onClick={()=>setShowCategory(false)}>Cancel</button></div></form>}
  {showQuestion&&<form className="surface question-form" onSubmit={addQuestion}>
   <div className="section-heading"><div><p className="eyebrow">QUESTION AUTHORING</p><h2>New K53 question</h2></div><span className="tag amber">Saved as draft</span></div>
   <div className="form-grid"><label>Content version<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Choose a draft version</option>{versions.filter(v=>['draft','review'].includes(v.status)).map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label><label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Question reference<input required value={questionCode} onChange={e=>setQuestionCode(e.target.value)} placeholder="RS-001"/></label><label className="span-two">Question text<textarea required rows="3" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Enter the question exactly as it should appear to learners."/></label><label className="span-two">Explanation<textarea rows="2" value={explanation} onChange={e=>setExplanation(e.target.value)} placeholder="Explain why the correct answer is correct."/></label></div>
   <div className="options-heading"><b>Answer options</b><small>Select exactly one correct answer. The answer key is stored privately.</small></div>
   <div className="author-options">{options.map((o,i)=><div className="author-option" key={o.option_key}><span className="option-key">{o.option_key}</span><input required value={o.option_text} onChange={e=>updateOption(i,'option_text',e.target.value)} placeholder={'Option '+o.option_key}/><label className="correct-choice"><input type="radio" name="correct" checked={o.is_correct} onChange={()=>setOptions(old=>old.map((v,index)=>({...v,is_correct:index===i})))}/> Correct</label></div>)}</div>
   <div className="form-actions"><button className="primary" disabled={busy||!versionId||!categoryId}>{busy?'Saving…':'Save question'}</button><button type="button" className="secondary" onClick={()=>setShowQuestion(false)}>Cancel</button></div>
  </form>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">AUTHORING QUEUE</p><h2>Questions</h2></div><span className="tag">{questions.length} records</span></div>
   {questions.length===0?<div className="empty-state"><div className="empty-icon"><Library size={22}/></div><h3>Question bank is empty</h3><p>Create categories and a draft content version, then begin authoring verified questions.</p></div>:<div className="table-wrap"><table><thead><tr><th>Reference / question</th><th>Category</th><th>Version</th><th>Status</th><th>Review</th></tr></thead><tbody>{questions.map(q=><tr key={q.id}><td><b>{q.question_code}</b><div className="question-preview">{q.prompt}</div></td><td>{q.content_categories?.name||'—'}</td><td>{q.content_versions?.title||'—'}</td><td><span className={'tag '+(q.status==='approved'?'green':'')}>{q.status}</span></td><td>{q.status==='draft'||q.status==='review'?<div className="button-row"><button className="mini-approve" disabled={busy} onClick={()=>reviewQuestion(q.id,true)}>Approve</button><button className="mini-reject" disabled={busy} onClick={()=>reviewQuestion(q.id,false)}>Reject</button></div>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">RELEASE CONTROL</p><h2>Content versions</h2></div><span className="tag">{versions.length}</span></div>
   {versions.map(v=><div className="list-row" key={v.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{v.title}</b><small className="mono">{v.version_code}</small></span><span className="tag">{v.status}</span>{['draft','review'].includes(v.status)&&<button className="mini-approve" disabled={busy} onClick={()=>publishVersion(v.id)}>Publish</button>}</div>)}
   {versions.length===0&&<div className="empty-state"><BookOpen size={22}/><h3>No content versions yet</h3><p>Create a draft version from the Content Versions section.</p></div>}
  </section>
 </div>;
}
