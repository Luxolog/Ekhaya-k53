import React,{useEffect,useState} from 'react';
import {BookOpen,ImagePlus,Save,Eye,UploadCloud,Trash2,RotateCcw,Plus,Edit3,CheckCircle2} from 'lucide-react';

const BUCKET='k53-learning-materials';
const TYPES=['image/jpeg','image/png','image/webp'];
const MAX=8*1024*1024;
const CATEGORIES=['Road signs','Traffic signals','Road markings','Rules of the road','Vehicle controls','Hazard perception','Safe driving'];

const empty=()=>({id:null,title:'',slug:'',category:'Road signs',summary:'',lesson_body:'',learning_objectives:[],image_storage_path:null,image_alt_text:'',image_caption:'',image_explanation:'',image_fit:'contain',image_position:'50% 50%',status:'draft'});

export default function VisualLearningManager({client}){
 const [rows,setRows]=useState([]),[draft,setDraft]=useState(empty()),[selected,setSelected]=useState(null),[file,setFile]=useState(null),[previewUrl,setPreviewUrl]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[preview,setPreview]=useState(false);
 async function load(){setLoading(true);const {data,error}=await client.from('k53_learning_materials').select('*').order('updated_at',{ascending:false});if(error)setError(error.message);else setRows(data||[]);setLoading(false)}
 useEffect(()=>{load()},[]);
 useEffect(()=>{if(file){const u=URL.createObjectURL(file);setPreviewUrl(u);return()=>URL.revokeObjectURL(u)}setPreviewUrl('')},[file]);
 function edit(row){setDraft({...row,learning_objectives:row.learning_objectives||[]});setSelected(row.id);setFile(null);setPendingDeletePath(null);setPreview(false);setError('');setNotice('')}
 function newLesson(){setDraft(empty());setSelected('new');setFile(null);setPendingDeletePath(null);setPreview(false);setError('');setNotice('')}
 function field(k,v){setDraft(d=>({...d,[k]:v}))}
 function slugify(v){return v.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
 async function save(publish=false){
  setBusy(true);setError('');setNotice('');
  try{
   if(!draft.title.trim())throw new Error('Enter a lesson title.');
   const slug=slugify(draft.slug||draft.title);if(!slug)throw new Error('Add a valid lesson title or slug.');
   let imagePath=draft.image_storage_path;\n   const oldImagePath=draft.image_storage_path;\n   let uploadedPath=null;
   if(file){
    if(!TYPES.includes(file.type)||file.size>MAX)throw new Error('Choose a JPEG, PNG or WebP image up to 8 MB.');\n    const ext=file.type==='image/jpeg'?'jpg':file.type.split('/')[1];
    const path='central/'+slug+'/'+crypto.randomUUID()+'.'+ext;
    const {error:uploadError}=await client.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError)throw uploadError;
    imagePath=path;uploadedPath=path;
   }
   const payload={school_id:null,title:draft.title.trim(),slug,category_id:null,summary:draft.summary.trim(),lesson_body:draft.lesson_body,learning_objectives:draft.learning_objectives,image_storage_path:imagePath,image_alt_text:draft.image_alt_text.trim(),image_caption:draft.image_caption.trim(),image_explanation:draft.image_explanation.trim(),image_fit:draft.image_fit,image_position:draft.image_position,status:publish?'published':'draft',published_at:publish?new Date().toISOString():draft.published_at||null};
   let result;
   if(draft.id){result=await client.from('k53_learning_materials').update(payload).eq('id',draft.id).select().single()}
   else result=await client.from('k53_learning_materials').insert({...payload,created_by:(await client.auth.getUser()).data.user.id}).select().single();
   if(result.error)throw result.error;
   setDraft({...result.data,learning_objectives:result.data.learning_objectives||[]});setSelected(result.data.id);setFile(null);setPendingDeletePath(null);setNotice(publish?'Lesson published to learners.':'Draft saved successfully.');\n   const obsoletePath=pendingDeletePath||(file&&oldImagePath&&imagePath!==oldImagePath?oldImagePath:null);\n   if(obsoletePath){const {error:cleanupError}=await client.storage.from(BUCKET).remove([obsoletePath]);if(cleanupError)setNotice('Lesson saved, but the old image could not be deleted from storage: '+cleanupError.message)}\n   await load();
  }catch(e){if(uploadedPath){const {error:cleanupError}=await client.storage.from(BUCKET).remove([uploadedPath]);if(cleanupError)setNotice('Save failed and the new uploaded image could not be cleaned up: '+cleanupError.message)}setError(e.message||'Could not save learning material.')}
  finally{setBusy(false)}
 }
 async function removeImage(){
  if(!draft.image_storage_path&&!file){setFile(null);return}
  if(!window.confirm('Remove the image from this lesson? The lesson text will be kept.'))return;
  if(draft.image_storage_path)setPendingDeletePath(draft.image_storage_path);
  field('image_storage_path',null);field('image_alt_text','');field('image_caption','');field('image_explanation','');setFile(null);setSavedUrl('');setNotice('Image removed from this draft. Save the lesson to persist the change; the stored file will be deleted after the record saves.');
 }
 async function imageUrl(path){if(!path)return '';const {data,error}=await client.storage.from(BUCKET).createSignedUrl(path,3600);if(error){setError(error.message);return ''}return data.signedUrl}
 const [savedUrl,setSavedUrl]=useState('');\n const [pendingDeletePath,setPendingDeletePath]=useState(null);
 useEffect(()=>{let alive=true;(async()=>{const u=await imageUrl(draft.image_storage_path);if(alive)setSavedUrl(u)})();return()=>{alive=false}},[draft.image_storage_path]);
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">EKHAYA CENTRAL CONTENT</p><h1>Visual study materials</h1><p className="muted">Create visual lessons with images, explanations and learner-friendly study notes. Ekhaya manages and publishes the official central library.</p></div><button className="primary" onClick={newLesson}><Plus size={17}/> New lesson</button></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  <div className="content-grid">
   <section className="surface"><div className="section-heading"><h2>Lesson library</h2><span className="tag">{rows.length} lessons</span></div>{loading?<p className="muted">Loading lessons…</p>:rows.length===0?<p className="muted">No lessons created yet. Start with road signs, traffic signals or road markings.</p>:rows.map(r=><button key={r.id} className="list-row" style={{width:'100%',textAlign:'left',background:r.id===selected?'#edf8f4':'transparent',border:0,cursor:'pointer'}} onClick={()=>edit(r)}><div className="category-icon"><BookOpen size={17}/></div><span><b>{r.title}</b><small>{r.category||'K53 study'} · {r.status}</small></span><span className="tag">{r.status}</span></button>)}</section>
   {selected?<section className="surface"><div className="section-heading"><div><h2>{draft.id?'Edit lesson':'Create lesson'}</h2><p className="muted">Edit text and image independently. Replacing or removing media will not erase lesson text.</p></div><button className="secondary small-button" onClick={()=>setPreview(!preview)}><Eye size={15}/>{preview?'Edit lesson':'Learner preview'}</button></div>
    {preview?<article className="lesson-preview"><span className="tag green">Learner preview · {draft.status}</span><h2>{draft.title||'Lesson title'}</h2><p>{draft.summary}</p>{(file||savedUrl)&&<figure><img src={previewUrl||savedUrl} alt={draft.image_alt_text} style={{width:'100%',maxHeight:420,objectFit:draft.image_fit,objectPosition:draft.image_position}}/><figcaption>{draft.image_caption}</figcaption><p>{draft.image_explanation}</p></figure>}<div style={{whiteSpace:'pre-wrap'}}>{draft.lesson_body}</div>{draft.learning_objectives?.length>0&&<ul>{draft.learning_objectives.map((x,i)=><li key={i}>{x}</li>)}</ul>}</article>
    :<form className="form-grid" onSubmit={e=>{e.preventDefault();save(false)}}>
     <label>Lesson title<input required maxLength={180} value={draft.title} onChange={e=>field('title',e.target.value)} placeholder="e.g. Regulatory road signs"/></label>
     <label>URL slug<input value={draft.slug||''} onChange={e=>field('slug',e.target.value)} placeholder={slugify(draft.title)}/></label>
     <label>Topic category<select value={draft.category||'Road signs'} onChange={e=>field('category',e.target.value)}>{CATEGORIES.map(x=><option key={x}>{x}</option>)}</select></label>
     <label>Short introduction<textarea rows={2} value={draft.summary} onChange={e=>field('summary',e.target.value)} placeholder="What learners will understand in this lesson"/></label>
     <label>Lesson explanation<textarea rows={7} value={draft.lesson_body} onChange={e=>field('lesson_body',e.target.value)} placeholder="Explain the rules and examples clearly. Use line breaks to structure the lesson."/></label>
     <label>Learning objectives (one per line)<textarea rows={3} value={(draft.learning_objectives||[]).join('\n')} onChange={e=>field('learning_objectives',e.target.value.split('\n').map(x=>x.trim()).filter(Boolean))} placeholder="Recognise the sign\nExplain what the driver must do"/></label>
     <div className="image-editor"><div className="section-heading"><div><h3><ImagePlus size={17}/> Lesson image</h3><p className="muted">JPEG, PNG or WebP · maximum 8 MB</p></div></div>
      {(file||savedUrl)?<div className="image-stage"><img src={previewUrl||savedUrl} alt={draft.image_alt_text||'Lesson image preview'} style={{objectFit:draft.image_fit,objectPosition:draft.image_position}}/></div>:<div className="image-empty"><ImagePlus size={30}/><p>Add an image or diagram to illustrate the lesson.</p></div>}
      <div className="form-actions"><label className="secondary upload-control"><UploadCloud size={16}/>{draft.image_storage_path||file?'Replace image':'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;if(!TYPES.includes(f.type)){setFile(null);setError('Choose a JPEG, PNG or WebP image.');return}if(f.size>MAX){setFile(null);setError('Image must be 8 MB or smaller.');return}setFile(f);setError('');setNotice('Image selected. Save the lesson to upload and keep the change.')}}/></label><button type="button" className="secondary" onClick={removeImage}><Trash2 size={16}/> Remove image</button></div>
      <label>Image caption<input value={draft.image_caption||''} onChange={e=>field('image_caption',e.target.value)} placeholder="Short caption shown beneath the picture"/></label>
      <label>Image alt text<input value={draft.image_alt_text||''} onChange={e=>field('image_alt_text',e.target.value)} placeholder="Describe what the image shows for accessibility"/></label>
      <label>What this image teaches<textarea rows={3} value={draft.image_explanation||''} onChange={e=>field('image_explanation',e.target.value)} placeholder="Explain the sign, signal or marking and the correct driver response"/></label>
      <div className="form-grid"><label>Image fit<select value={draft.image_fit||'contain'} onChange={e=>field('image_fit',e.target.value)}><option value="contain">Show whole image</option><option value="cover">Fill frame / crop edges</option><option value="none">Original size</option></select></label><label>Image position<select value={draft.image_position||'50% 50%'} onChange={e=>field('image_position',e.target.value)}><option>50% 50%</option><option>50% 0%</option><option>50% 100%</option><option>0% 50%</option><option>100% 50%</option></select></label></div>
     <p className="muted">Image fit and position are editable. Preview changes before saving or publishing.</p>
     </div>
     <div className="form-actions"><button className="primary" disabled={busy}><Save size={16}/>{busy?'Saving…':'Save draft'}</button><button type="button" className="primary" disabled={busy} onClick={()=>save(true)}><CheckCircle2 size={16}/>{busy?'Working…':'Publish lesson'}</button></div>
    </form>}
   </section>:<section className="surface"><h2>Build your first lesson</h2><p className="muted">Select an existing lesson or create a new one. You can upload, replace, reposition or remove its image while preserving all lesson text.</p></section>}
  </div>
 </div>;
}
