import React,{useEffect,useState} from 'react';
import {BookOpen,Eye,School,RefreshCw} from 'lucide-react';

/** Ekhaya-owned study manual catalogue and school-level access control. */
export default function StudyManualLibrary({client,user}){
 const [manuals,setManuals]=useState([]),[schools,setSchools]=useState([]),[assignments,setAssignments]=useState([]);
 const [manualId,setManualId]=useState(''),[schoolId,setSchoolId]=useState(''),[preview,setPreview]=useState(null),[previewChapters,setPreviewChapters]=useState([]),[previewBusy,setPreviewBusy]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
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
 async function openPreview(manual){
  if(preview?.id===manual.id){setPreview(null);setPreviewChapters([]);return}
  setPreviewBusy(true);setError('');
  try{
   const {data:chapters,error:chapterError}=await client.from('study_manual_chapters').select('id,chapter_code,title,summary,body_markdown,topic_code,display_order,status').eq('manual_id',manual.id).eq('status','published').order('display_order').limit(100);
   if(chapterError)throw chapterError;
   const ids=(chapters||[]).map(c=>c.id);
   let assets=[];
   if(ids.length){
    const {data,error:assetError}=await client.from('study_manual_assets').select('id,chapter_id,asset_kind,title,storage_path,external_url,alt_text,caption,display_order,source_reference,rights_status').in('chapter_id',ids).order('display_order').limit(300);
    if(assetError)throw assetError;assets=await Promise.all(assetData(data||[]).map(async asset=>{if(!asset.storage_path)return asset;const {data:signed,error:signedError}=await client.storage.from('k53-content').createSignedUrl(asset.storage_path,3600);if(signedError)throw signedError;return {...asset,preview_url:signed?.signedUrl||''};}));
   }
   setPreview(manual);setPreviewChapters((chapters||[]).map(c=>({...c,assets:assets.filter(a=>a.chapter_id===c.id)})));
  }catch(e){setError('Manual content preview failed: '+(e.message||'Unknown error'))}
  finally{setPreviewBusy(false)}
 }
 function assetData(rows){return rows}
 const chosen=manuals.find(m=>m.id===manualId);
 return <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">CONTENT PREVIEW · STUDY MANUALS</p><h2>Preview and assign study manuals</h2><p className="muted">Study manuals are independent of tests. Choose a manual such as Road Signs, preview its catalogue details, then grant a school access.</p></div><button className="secondary" type="button" disabled={busy} onClick={load}><RefreshCw size={14}/> Refresh</button></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  {manuals.length===0?<p className="muted">No study manuals are in the central catalogue yet.</p>:<div className="form-grid"><label>Study manual<select value={manualId} onChange={e=>{setManualId(e.target.value);setPreview(null)}}>{manuals.map(m=><option key={m.id} value={m.id}>{m.title} · {m.status}</option>)}</select></label><label>Driving school<select value={schoolId} onChange={e=>setSchoolId(e.target.value)}><option value="">Choose active school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>}
  {chosen&&<article className="learner-question-preview"><div className="button-row"><h3><BookOpen size={18}/> {chosen.title}</h3><span className="tag">{chosen.status}</span></div><p>{chosen.description||'Study manual available in the central Ekhaya library.'}</p><p><b>Manual code:</b> {chosen.code} · <b>Version:</b> {chosen.version}</p><p><b>Audience:</b> {(chosen.audience_codes||[]).join(', ')||'All learners'}</p><p><b>Source:</b> {chosen.source_reference||'Central Ekhaya content'}</p><p><b>Rights status:</b> {chosen.rights_status||'Review pending'}</p><button type="button" className="secondary" onClick={()=>openPreview(chosen)} disabled={previewBusy}><Eye size={14}/> {previewBusy?'Loading preview…':preview?.id===chosen.id?'Hide manual content':'Preview manual content'}</button>{preview?.id===chosen.id&&<div className="manual-content-preview">{previewChapters.length===0?<div className="notice">No published chapters have been added to this manual yet. Catalogue information is available above; publish chapter content to enable full learner preview.</div>:previewChapters.map((chapter,i)=><article className="learner-question-preview" key={chapter.id}><h3>{i+1}. {chapter.title}</h3>{chapter.chapter_code&&<small>{chapter.chapter_code}{chapter.topic_code?' · '+chapter.topic_code:''}</small>}{chapter.summary&&<p>{chapter.summary}</p>}<div style={{whiteSpace:'pre-wrap',lineHeight:1.7}}>{chapter.body_markdown}</div>{chapter.assets.map(asset=><figure key={asset.id}>{asset.storage_path&&<img src={asset.preview_url} alt={asset.alt_text||asset.title||'Study manual image'} style={{maxWidth:'100%',maxHeight:360}}/>}{asset.external_url&&<a href={asset.external_url} target="_blank" rel="noreferrer">{asset.title||asset.caption||'Open study resource'}</a>}{asset.caption&&<figcaption>{asset.caption}</figcaption>}</figure>)}</article>)}</div>}<div className="button-row"><button type="button" className="primary" disabled={busy||!schoolId||chosen.status!=='published'} onClick={()=>assign(chosen,true)}><School size={14}/> Assign to school</button><button type="button" className="secondary" disabled={busy||!schoolId} onClick={()=>assign(chosen,false)}>Unassign</button><span className="tag">{assignments.some(a=>a.manual_id===chosen.id&&a.school_id===schoolId&&a.enabled)?'Assigned':'Not assigned'}</span></div></article>}
 </section>;
}
