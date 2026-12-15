import React,{useEffect,useState} from 'react';
import {BookOpen,FilePlus2,ImagePlus,Library,Plus,ShieldCheck,Sparkles,Trash2,UploadCloud,X} from 'lucide-react';

const blankOptions=()=>[{option_key:'A',option_text:'',is_correct:true},{option_key:'B',option_text:'',is_correct:false},{option_key:'C',option_text:'',is_correct:false},{option_key:'D',option_text:'',is_correct:false}];
const IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
const MAX_IMAGE_BYTES=10*1024*1024;

export default function ContentManager({client}) {
 const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState([]);
 const [showCategory,setShowCategory]=useState(false),[showQuestion,setShowQuestion]=useState(false);
 const [categoryCode,setCategoryCode]=useState(''),[categoryName,setCategoryName]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState('');
 const [questionCode,setQuestionCode]=useState(''),[prompt,setPrompt]=useState(''),[explanation,setExplanation]=useState('');
 const [options,setOptions]=useState(blankOptions),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [aiTopic,setAiTopic]=useState(''),[aiInstruction,setAiInstruction]=useState(''),[aiBusy,setAiBusy]=useState(false),[aiNote,setAiNote]=useState('');
 const [batchCount,setBatchCount]=useState(5),[batchDrafts,setBatchDrafts]=useState([]),[batchProgress,setBatchProgress]=useState('');
 const [mediaQuestion,setMediaQuestion]=useState(null),[media,setMedia]=useState([]),[mediaBusy,setMediaBusy]=useState(false);
 const [imageFile,setImageFile]=useState(null),[imageFiles,setImageFiles]=useState([]),[imageAlt,setImageAlt]=useState(''),[imageCaption,setImageCaption]=useState('');

 async function load(){
  setError('');
  const [c,v,q]=await Promise.all([
   client.from('content_categories').select('id,code,name,is_active').order('name'),
   client.from('content_versions').select('id,version_code,title,status').order('created_at',{ascending:false}),
   client.from('questions').select('id,question_code,prompt,status,content_versions(title),content_categories(name),question_media(id,storage_path,alt_text,caption,media_type,display_order)').order('created_at',{ascending:false}).limit(100)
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
 async function generateWithAI(){
  if(!aiTopic.trim()){setError('Enter a topic for OpenAI to draft.');return}
  setAiBusy(true);setError('');setAiNote('');
  try{
   const {data,error}=await client.functions.invoke('k53-ai-draft-question',{body:{topic:aiTopic.trim(),instruction:aiInstruction.trim(),category:categories.find(c=>c.id===categoryId)?.name||'K53'}})
   if(error)throw error;
   if(!data?.draft)throw new Error(data?.error||'OpenAI did not return a question draft.');
   const d=data.draft;
   setPrompt(d.prompt||'');setExplanation(d.explanation||'');setOptions(d.options||blankOptions());
   setQuestionCode('AI-'+Date.now().toString().slice(-8));setAiNote(d.review_note||'AI-generated draft: verify every road rule and answer before approval.');
   setNotice('OpenAI draft loaded into the editor. Review and edit it before saving.');
  }catch(e){setError(e.message||'Unable to generate a draft.')}
  finally{setAiBusy(false)}
 }
 async function generateBatch(){
  if(!aiTopic.trim()){setError('Enter a topic before generating a batch.');return}
  if(!categoryId){setError('Choose a category first.');return}
  setAiBusy(true);setError('');setNotice('');setBatchDrafts([]);
  const drafts=[];const total=Math.min(10,Math.max(1,Number(batchCount)||1));
  try{
   for(let i=0;i<total;i++){
    setBatchProgress('Generating draft '+(i+1)+' of '+total+'…');
    const {data,error}=await client.functions.invoke('k53-ai-draft-question',{body:{topic:aiTopic.trim(),instruction:aiInstruction.trim()+' Create a distinct question. Avoid repeating earlier questions in this batch. This is item '+(i+1)+' of '+total+'.',category:categories.find(c=>c.id===categoryId)?.name||'K53'}});
    if(error)throw error;
    if(!data?.draft)throw new Error(data?.error||'OpenAI did not return draft '+(i+1)+'.');
    drafts.push({...data.draft,batchId:'batch-'+Date.now()+'-'+i,sourceTopic:aiTopic.trim()});
    setBatchDrafts([...drafts]);
   }
   setNotice(drafts.length+' AI drafts generated. Review each one and load it into the editor to save as a draft.');
  }catch(e){setError((e.message||'Batch generation failed.')+' '+drafts.length+' draft(s) were generated before the error.');}
  finally{setAiBusy(false);setBatchProgress('');}
 }
 function loadBatchDraft(d){
  setPrompt(d.prompt||'');setExplanation(d.explanation||'');setOptions(d.options||blankOptions());
  setQuestionCode('AI-'+Date.now().toString().slice(-8));
  setAiNote(d.review_note||'AI-generated draft: verify every road rule and answer before approval.');
  setNotice('Selected AI draft loaded into the editor. Verify and save it as a draft.');
  setBatchDrafts(old=>old.filter(x=>x.batchId!==d.batchId));
 }
 async function addQuestion(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  const {error}=await client.rpc('k53_admin_create_question',{
   p_content_version_id:versionId,p_category_id:categoryId,p_question_code:questionCode.trim(),
   p_prompt:prompt.trim(),p_explanation:explanation.trim(),
   p_options:options.map(o=>({...o,option_text:o.option_text.trim()}))
  });
  if(error)setError(error.message);else{setNotice('Question saved as draft. You can now attach images, review and approve it.');setQuestionCode('');setPrompt('');setExplanation('');setOptions(blankOptions());setAiTopic('');setAiInstruction('');setAiNote('');setShowQuestion(false);await load()}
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
 async function openMedia(q){
  setError('');setMediaQuestion(q);setImageFile(null);setImageFiles([]);setImageAlt('');setImageCaption('');setMediaBusy(true);
  const {data,error}=await client.from('question_media').select('id,storage_path,alt_text,caption,media_type,display_order').eq('question_id',q.id).order('display_order');
  if(error)setError(error.message);
  const rows=await Promise.all((data||[]).map(async item=>{
   const {data:signed}=await client.storage.from('k53-content').createSignedUrl(item.storage_path,3600);
   return {...item,previewUrl:signed?.signedUrl||null};
  }));
  setMedia(rows);setMediaBusy(false);
 }
 async function uploadImage(e){
  e.preventDefault();if(!mediaQuestion)return;
  const files=imageFiles.length?imageFiles:(imageFile?[imageFile]:[]);
  if(!files.length)return;
  for(const file of files){
   if(!IMAGE_TYPES.includes(file.type)){setError(file.name+': use JPG, PNG or WebP.');return}
   if(file.size>MAX_IMAGE_BYTES){setError(file.name+': image must be 10 MB or smaller.');return}
  }
  setMediaBusy(true);setError('');const added=[];
  let nextOrder=media.length?Math.max(...media.map(m=>m.display_order||0))+1:1;
  for(const file of files){
   const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
   const path='questions/'+mediaQuestion.id+'/'+crypto.randomUUID()+'.'+ext;
   const uploaded=await client.storage.from('k53-content').upload(path,file,{contentType:file.type,upsert:false});
   if(uploaded.error){setError(file.name+': '+uploaded.error.message);break}
   const fallbackAlt=file.name.replace(/\\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
   const inserted=await client.from('question_media').insert({question_id:mediaQuestion.id,storage_path:path,alt_text:imageAlt.trim()||fallbackAlt||'Question illustration',caption:imageCaption.trim()||null,media_type:'image',display_order:nextOrder++}).select('id,storage_path,alt_text,caption,media_type,display_order').single();
   if(inserted.error){await client.storage.from('k53-content').remove([path]);setError(file.name+': '+inserted.error.message);break}
   const {data:signed}=await client.storage.from('k53-content').createSignedUrl(path,3600);
   added.push({...inserted.data,previewUrl:signed?.signedUrl||null});
  }
  if(added.length){setMedia(old=>[...old,...added]);setNotice(added.length+' image(s) uploaded and attached.');await load()}
  setImageFile(null);setImageFiles([]);setImageAlt('');e.target.reset?.();setMediaBusy(false);
 }
 async function deleteMedia(item){
  if(!confirm('Remove this image from the question?'))return;
  setMediaBusy(true);setError('');
  const {error}=await client.from('question_media').delete().eq('id',item.id);
  if(error){setError(error.message);setMediaBusy(false);return}
  await client.storage.from('k53-content').remove([item.storage_path]);
  setMedia(old=>old.filter(x=>x.id!==item.id));setMediaBusy(false);await load();
 }
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">CENTRAL CONTENT</p><h1>Question bank</h1><p className="muted">Write questions yourself, use OpenAI for a first draft, and attach your own diagrams and road-sign images.</p></div><div className="button-row"><button className="secondary" onClick={()=>setShowCategory(!showCategory)}><Plus size={16}/> Category</button><button className="primary" onClick={()=>setShowQuestion(!showQuestion)}><FilePlus2 size={16}/> Add question</button></div></div>
  <div className="mini-stats"><div><b>{categories.length}</b><span>Categories</span></div><div><b>{questions.length}</b><span>Questions shown</span></div><div><b>{versions.length}</b><span>Content versions</span></div></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  {showCategory&&<form className="surface form-grid" onSubmit={addCategory}><div className="form-heading"><h2>Create category</h2><span className="tag">Content taxonomy</span></div><label>Category code<input required value={categoryCode} onChange={e=>setCategoryCode(e.target.value)} placeholder="ROAD_SIGNS"/></label><label>Category name<input required value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="Road signs"/></label><div className="form-actions"><button className="primary" disabled={busy}>Save category</button><button type="button" className="secondary" onClick={()=>setShowCategory(false)}>Cancel</button></div></form>}
  {showQuestion&&<form className="surface question-form" onSubmit={addQuestion}>
   <div className="section-heading"><div><p className="eyebrow">QUESTION AUTHORING</p><h2>New K53 question</h2></div><span className="tag amber">Saved as draft</span></div>
   <section className="ai-draft-panel"><div className="ai-panel-title"><span className="ai-icon"><Sparkles size={17}/></span><div><b>Draft with OpenAI</b><small>Generate a starting point, then verify it yourself.</small></div></div><label>Topic<input value={aiTopic} onChange={e=>setAiTopic(e.target.value)} placeholder="e.g. Meaning of a stop sign at an intersection"/></label><label>Extra instructions<textarea rows="2" value={aiInstruction} onChange={e=>setAiInstruction(e.target.value)} placeholder="e.g. Make it scenario-based and suitable for a learner preparing for a light motor vehicle test."/></label><div className="button-row"><button type="button" className="secondary" disabled={aiBusy||!categoryId} onClick={generateWithAI}>{aiBusy?'Generating…':<><Sparkles size={15}/> Generate one draft</>}</button><label className="batch-count-label">Batch size<input type="number" min="1" max="10" value={batchCount} onChange={e=>setBatchCount(e.target.value)}/></label><button type="button" className="primary" disabled={aiBusy||!categoryId} onClick={generateBatch}>{aiBusy?(batchProgress||'Generating…'):<><Sparkles size={15}/> Generate batch</>}</button></div>{batchDrafts.length>0&&<div className="batch-draft-list"><div className="options-heading"><b>Generated draft queue</b><small>{batchDrafts.length} waiting for review · each draft must be loaded, checked and saved separately</small></div>{batchDrafts.map((d,i)=><div className="batch-draft-item" key={d.batchId}><div><b>Draft {i+1}</b><p>{d.prompt}</p></div><button type="button" className="mini-approve" onClick={()=>loadBatchDraft(d)}>Load into editor</button></div>)}</div>}{aiNote&&<p className="ai-review-note"><ShieldCheck size={14}/>{aiNote}</p>}</section>
   <div className="form-grid"><label>Content version<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Choose a draft version</option>{versions.filter(v=>['draft','review'].includes(v.status)).map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label><label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Question reference<input required value={questionCode} onChange={e=>setQuestionCode(e.target.value)} placeholder="RS-001"/></label><label className="span-two">Question text<textarea required rows="3" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Enter the question exactly as it should appear to learners."/></label><label className="span-two">Explanation<textarea rows="2" value={explanation} onChange={e=>setExplanation(e.target.value)} placeholder="Explain why the correct answer is correct."/></label></div>
   <div className="options-heading"><b>Answer options</b><small>Select exactly one correct answer. The answer key is stored privately.</small></div>
   <div className="author-options">{options.map((o,i)=><div className="author-option" key={o.option_key}><span className="option-key">{o.option_key}</span><input required value={o.option_text} onChange={e=>updateOption(i,'option_text',e.target.value)} placeholder={'Option '+o.option_key}/><label className="correct-choice"><input type="radio" name="correct" checked={o.is_correct} onChange={()=>setOptions(old=>old.map((v,index)=>({...v,is_correct:index===i})))}/> Correct</label></div>)}</div>
   <div className="form-actions"><button className="primary" disabled={busy||!versionId||!categoryId}>{busy?'Saving…':'Save question as draft'}</button><button type="button" className="secondary" onClick={()=>setShowQuestion(false)}>Cancel</button></div>
  </form>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">AUTHORING QUEUE</p><h2>Questions</h2></div><span className="tag">{questions.length} records</span></div>
   {questions.length===0?<div className="empty-state"><div className="empty-icon"><Library size={22}/></div><h3>Question bank is empty</h3><p>Create categories and a draft content version, then begin authoring.</p></div>:<div className="table-wrap"><table><thead><tr><th>Reference / question</th><th>Category</th><th>Version</th><th>Status</th><th>Media</th><th>Review</th></tr></thead><tbody>{questions.map(q=><tr key={q.id}><td><b>{q.question_code}</b><div className="question-preview">{q.prompt}</div></td><td>{q.content_categories?.name||'—'}</td><td>{q.content_versions?.title||'—'}</td><td><span className={'tag '+(q.status==='approved'?'green':'')}>{q.status}</span></td><td><button className="mini-approve" onClick={()=>openMedia(q)}><ImagePlus size={13}/> Images ({q.question_media?.length||0})</button></td><td>{q.status==='draft'||q.status==='review'?<div className="button-row"><button className="mini-approve" disabled={busy} onClick={()=>reviewQuestion(q.id,true)}>Approve</button><button className="mini-reject" disabled={busy} onClick={()=>reviewQuestion(q.id,false)}>Reject</button></div>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">RELEASE CONTROL</p><h2>Content versions</h2></div><span className="tag">{versions.length}</span></div>
   {versions.map(v=><div className="list-row" key={v.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{v.title}</b><small className="mono">{v.version_code}</small></span><span className="tag">{v.status}</span>{['draft','review'].includes(v.status)&&<button className="mini-approve" disabled={busy} onClick={()=>publishVersion(v.id)}>Publish</button>}</div>)}
   {versions.length===0&&<div className="empty-state"><BookOpen size={22}/><h3>No content versions yet</h3><p>Create a draft version from the Content Versions section.</p></div>}
  </section>
  {mediaQuestion&&<div className="media-modal-backdrop" onClick={()=>setMediaQuestion(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">QUESTION MEDIA</p><h2>Images for {mediaQuestion.question_code}</h2><p className="muted">{mediaQuestion.prompt}</p></div><button className="icon-button" onClick={()=>setMediaQuestion(null)}><X size={18}/></button></div>
   <form className="media-upload-form" onSubmit={uploadImage}><label className="upload-drop"><UploadCloud size={22}/><b>{imageFiles.length?imageFiles.length+' image(s) selected':imageFile?imageFile.name:'Choose image(s) from your computer'}</b><small>JPG, PNG or WebP · Maximum 10 MB each · select multiple files</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{const files=Array.from(e.target.files||[]);setImageFiles(files);setImageFile(files[0]||null)}}/></label><label>Alternative text (optional; defaults to each filename)<input value={imageAlt} onChange={e=>setImageAlt(e.target.value)} placeholder="Describe the road sign or diagram for accessibility"/></label><label>Caption (optional)<input value={imageCaption} onChange={e=>setImageCaption(e.target.value)} placeholder="e.g. Stop sign at a controlled intersection"/></label><button className="primary" disabled={mediaBusy||(!imageFile&&!imageFiles.length)}>{mediaBusy?'Uploading…':'Upload and attach image(s)'}</button></form>
   <div className="attached-media"><h3>Attached images</h3>{mediaBusy&&media.length===0?<p className="muted">Loading images…</p>:media.length===0?<p className="muted">No images attached yet.</p>:media.map(item=><div className="attached-media-row" key={item.id}>{item.previewUrl?<img src={item.previewUrl} alt={item.alt_text||''}/>:<div className="media-no-preview"><ImagePlus size={20}/></div>}<div><b>{item.caption||item.alt_text||'Question image'}</b><small>{item.alt_text}</small></div><button className="mini-reject" onClick={()=>deleteMedia(item)} disabled={mediaBusy}><Trash2 size={14}/> Remove</button></div>)}</div>
  </section></div>}
 </div>;
}
