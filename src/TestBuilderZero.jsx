import React,{useEffect,useState} from 'react';
import {Eye,Plus,CheckCircle2,ImagePlus,RefreshCw,Pencil} from 'lucide-react';

async function optimizeQuestionImage(file){if(!file)return null;const img=await createImageBitmap(file);const scale=Math.min(1,1600/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close?.();const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.88));if(!blob)throw Error('Could not convert image to WebP.');return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp'});}

const blankOptions=()=>[
 {option_key:'A',option_text:'',is_correct:false},
 {option_key:'B',option_text:'',is_correct:false},
 {option_key:'C',option_text:'',is_correct:false},
 {option_key:'D',option_text:'',is_correct:false}
];

export default function TestBuilderZero({client}){
 const [tests,setTests]=useState([]),[bank,setBank]=useState([]),[selectedTest,setSelectedTest]=useState('');
 const [testName,setTestName]=useState(''),[prompt,setPrompt]=useState(''),[options,setOptions]=useState(blankOptions),[image,setImage]=useState(null),[imagePreview,setImagePreview]=useState('');
 const [editingId,setEditingId]=useState(null),[preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const unfinished=tests.filter(t=>t.status==='draft'),completed=tests.filter(t=>t.status==='completed');
 async function reload(){setError('');try{const r=await client.rpc('k53_builder_list');if(r.error)throw r.error;setTests(r.data?.tests||[]);setBank(r.data?.questions||[]);setSelectedTest(old=>old&&r.data?.tests?.some(t=>t.id===old&&t.status==='draft')?old:(r.data?.tests||[]).find(t=>t.status==='draft')?.id||'');}catch(e){setError('Could not load the new builder bank. Apply its staging database migration first. '+(e.message||''));}}
 useEffect(()=>{reload();},[]);
 async function createTest(){if(!testName.trim()){setError('Enter a test name.');return;}setBusy(true);setError('');try{const r=await client.rpc('k53_builder_create_test',{p_title:testName.trim()});if(r.error)throw r.error;setTestName('');await reload();setSelectedTest(r.data);setNotice('Unfinished test created. Select it below while adding questions.');}catch(e){setError(e.message||'Could not create test.');}finally{setBusy(false);}}
 function editQuestion(q){setEditingId(q.id);setPrompt(q.prompt);setOptions(q.options.map(o=>({option_key:o.option_key,option_text:o.option_text,is_correct:o.is_correct})));setImage(null);setImagePreview('');setNotice('Editing saved question. Save changes below.');window.scrollTo({top:0,behavior:'smooth'});}
 async function addQuestion(){if(!selectedTest){setError('Create or select an unfinished test first.');return;}if(!prompt.trim()){setError('Enter question text.');return;}if(options.length<2||options.length>6||options.some(o=>!o.option_text.trim())){setError('Add 2–6 answer options and complete each one.');return;}if(options.filter(o=>o.is_correct).length!==1){setError('Select exactly one correct answer before saving.');return;}setBusy(true);setError('');try{
  let imagePath=null;if(image){if(!['image/jpeg','image/png','image/webp'].includes(image.type))throw Error('Use JPG, PNG or WEBP images.');const optimizedImage=await optimizeQuestionImage(image);imagePath='builder-questions/'+crypto.randomUUID()+'/'+optimizedImage.name.replace(/[^a-zA-Z0-9._-]/g,'_');const up=await client.storage.from('k53-content').upload(imagePath,optimizedImage,{contentType:'image/webp',upsert:false});if(up.error)throw up.error;}
  const payload={p_prompt:prompt.trim(),p_options:options.map((o,i)=>({...o,option_key:String.fromCharCode(65+i)})),p_image_path:imagePath};const r=editingId?await client.rpc('k53_builder_update_question',{p_question_id:editingId,...payload}):await client.rpc('k53_builder_add_question',{p_test_id:selectedTest,...payload});if(r.error)throw r.error;
  setPrompt('');setOptions(blankOptions());setImage(null);setImagePreview('');setEditingId(null);setNotice(editingId?'Saved question updated.':'Question saved to Question Bank and linked to the selected test.');await reload();
 }catch(e){setError(e.message||'Question save failed.');}finally{setBusy(false);}}
 async function completeTest(id){if(!confirm('Mark this test complete? It will leave the unfinished-test dropdown.'))return;setBusy(true);setError('');try{const r=await client.rpc('k53_builder_complete_test',{p_test_id:id});if(r.error)throw r.error;setNotice('Test marked complete.');await reload();}catch(e){setError(e.message||'Could not complete test.');}finally{setBusy(false);}}
 async function showPreview(id){
  setBusy(true);setError('');setNotice('');
  const test=tests.find(t=>t.id===id)||{title:'Test preview'};
  setPreview({test,questions:[],loading:true});
  try{
   const r=await client.rpc('k53_builder_preview',{p_test_id:id});
   if(r.error)throw r.error;
   const data=r.data;
   if(!data?.test||!Array.isArray(data.questions))throw Error('Preview returned an invalid test response.');
   // Render the test immediately. Image signing/loading happens independently so a
   // slow image service cannot hold the entire preview hostage.
   setPreview({...data,loading:false,questions:data.questions.map(q=>({...q,image_url:'',image_error:q.image_path?'Loading image…':''}))});
   setBusy(false);
   setNotice('Preview opened. Images load separately.');
   // Fetch the image through the authenticated Supabase Storage client and
   // display a local Blob URL. This avoids signed-URL generation / redirect
   // failures in browser preview while keeping private bucket access protected.
   await Promise.all(data.questions.filter(q=>q.image_path).map(async q=>{
    try{
     const result=await Promise.race([
      client.storage.from('k53-content').download(q.image_path),
      new Promise((_,reject)=>setTimeout(()=>reject(new Error('Storage image download timed out after 15 seconds.')),15000))
     ]);
     if(result.error)throw result.error;
     if(!result.data)throw Error('Storage returned an empty image file.');
     // Convert the downloaded file to a data URL. This avoids Blob URL lifecycle,
     // browser storage-origin and preview-modal image decoding issues.
     const imageUrl=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Image could not be encoded for preview.'));
      reader.onerror=()=>reject(new Error('Browser could not read the downloaded image.'));
      reader.readAsDataURL(result.data);
     });
     setPreview(current=>current&&current.test?.id===data.test.id?{...current,questions:current.questions.map(item=>item.id===q.id?{...item,image_url:imageUrl,image_error:''}:item)}:current);
    }catch(e){
     setPreview(current=>current&&current.test?.id===data.test.id?{...current,questions:current.questions.map(item=>item.id===q.id?{...item,image_url:'',image_error:e.message||'Image could not be downloaded from Storage'}:item)}:current);
    }
   }));
  }catch(e){
   setPreview(null);setError('Could not open test preview: '+(e.message||'Preview failed.'));
   window.scrollTo({top:0,behavior:'smooth'});
  }finally{setBusy(false);}
 }
 return <main className="page-content">
  <div className="page-title"><div><p className="eyebrow">SIMPLE MANUAL WORKFLOW</p><h1>Test Builder</h1><p className="muted">Create a test, add questions one at a time, and mark it complete when ready. Question Bank is connected to these saved questions.</p></div><button className="secondary" onClick={reload} disabled={busy}><RefreshCw size={15}/> Reload</button></div>
  {error&&<div className="notice error" role="alert">{error}</div>}{notice&&<div className="notice success" role="status">{notice}</div>}
  <section className="surface builder-panel"><h2>1. Create a test</h2><div className="form-grid"><label>Test name<input value={testName} onChange={e=>setTestName(e.target.value)} placeholder="e.g. Road Signs Practice 1"/></label><button className="primary" disabled={busy||!testName.trim()} onClick={createTest}><Plus size={16}/> Create unfinished test</button></div>
   <label style={{marginTop:16}}>Select unfinished test to add questions<select value={selectedTest} onChange={e=>setSelectedTest(e.target.value)}><option value="">Choose unfinished test</option>{unfinished.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
   {unfinished.length===0&&<p className="muted">No unfinished tests yet. Create one above.</p>}
  </section>
  <section className="surface builder-panel"><h2>2. {editingId?'Edit saved question':'Add a question'}</h2><p className="muted">Each saved question immediately appears in the Question Bank and is linked to the selected unfinished test.</p><label>Question text<textarea rows="3" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Type the question here"/></label>
   <div className="form-grid">{options.map((o,i)=><label key={i}><span style={{display:'flex',alignItems:'center',gap:8}}><input type="radio" name="builder-correct-answer" checked={o.is_correct} onChange={()=>setOptions(old=>old.map((x,j)=>({...x,is_correct:j===i})))} style={{width:18,height:18}}/>Option {String.fromCharCode(65+i)} <span className="muted">{o.is_correct?'— Correct answer':''}</span></span><input value={o.option_text} onChange={e=>setOptions(old=>old.map((x,j)=>j===i?{...x,option_text:e.target.value}:x))} placeholder="Answer choice"/></label>)}</div>
   <div className="button-row"><button className="secondary" disabled={options.length>=6} onClick={()=>setOptions(old=>[...old,{option_key:String.fromCharCode(65+old.length),option_text:'',is_correct:false}])}><Plus size={15}/> Add option</button><button className="secondary" disabled={options.length<=2} onClick={()=>setOptions(old=>old.slice(0,-1))}>Remove last option</button></div>
   <label><ImagePlus size={16}/> Optional question image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0]||null;setImage(f);setImagePreview(f?URL.createObjectURL(f):'');}}/></label>{imagePreview&&<img src={imagePreview} alt="Image preview" style={{maxWidth:'100%',maxHeight:220}}/>}
   <div className="button-row"><button className="primary" disabled={busy||(!editingId&&!selectedTest)||!prompt.trim()} onClick={addQuestion}>{editingId?'Save changes':'Save question to bank & test'}</button>{editingId&&<button className="secondary" disabled={busy} onClick={()=>{setEditingId(null);setPrompt('');setOptions(blankOptions());setImage(null);setImagePreview('');}}>Cancel edit</button>}</div>
  </section>
  <section className="surface builder-panel"><div className="section-heading"><div><h2>3. Question Bank</h2><p className="muted">New workflow bank only. No legacy/imported questions are loaded here.</p></div><span className="tag">{bank.length} saved</span></div>
   {bank.length===0?<div className="empty-state"><h3>Question Bank is empty</h3><p>Questions you add above will appear here and show which test they belong to.</p></div>:bank.map(q=><article className="builder-review-question" key={q.id}><div className="section-heading" style={{alignItems:'flex-start',gap:12}}><b style={{flex:1}}>{q.prompt}</b><button className="primary" style={{flexShrink:0}} disabled={busy} onClick={()=>editQuestion(q)}><Pencil size={15}/> Edit question</button></div>{q.image_path&&<p className="muted">Image attached</p>}<div>{q.options.map(o=><p key={o.id}>{o.option_key}. {o.option_text}{o.is_correct?' ✓ Correct answer':''}</p>)}</div><small>Linked test(s): {(q.tests||[]).map(t=>t.title+' ['+t.status+']').join(', ')||'—'}</small></article>)}
  </section>
  <section className="surface builder-panel"><h2>4. Test status & preview</h2><h3>Unfinished tests</h3>{unfinished.length===0?<p>No unfinished tests.</p>:unfinished.map(t=><div className="button-row" key={t.id}><b>{t.title}</b><span>{bank.filter(q=>(q.tests||[]).some(x=>x.id===t.id)).length} questions</span><button className="secondary" disabled={busy} onClick={()=>showPreview(t.id)}><Eye size={15}/> Preview</button><button className="primary" disabled={busy} onClick={()=>completeTest(t.id)}><CheckCircle2 size={15}/> Mark complete</button></div>)}<h3>Completed tests</h3>{completed.length===0?<p>No completed tests yet.</p>:completed.map(t=><div className="button-row" key={t.id}><b>{t.title}</b><span>{t.learner_test_template_id?'Published to learner library':'Completed'}</span><button className="secondary" disabled={busy} onClick={()=>showPreview(t.id)}><Eye size={15}/> Preview</button><button className="primary" disabled={busy||!!t.learner_test_template_id||bank.filter(q=>(q.tests||[]).some(x=>x.id===t.id)).length<65||bank.filter(q=>(q.tests||[]).some(x=>x.id===t.id)).length>70} onClick={async()=>{setBusy(true);setError('');try{const r=await client.rpc('k53_builder_publish_to_learners',{p_test_id:t.id});if(r.error)throw r.error;setNotice('Test published to the learner practice library. Question images are registered for learner display.');await reload();}catch(e){setError(e.message||'Could not publish this test to learners.');}finally{setBusy(false);}}}>{t.learner_test_template_id?'Published':'Publish to learners'}</button></div>)}</section>
  {preview&&<div className="test-builder-preview-backdrop" role="dialog" aria-modal="true"><section className="surface test-builder-preview"><div className="section-heading"><div><p className="eyebrow">TEST PREVIEW</p><h2>{preview.test.title}</h2><p>{preview.questions.length} questions</p>{preview.loading&&<p>Loading test questions…</p>}</div><button className="secondary" onClick={()=>setPreview(null)}>Close</button></div>{preview.questions.map((q,i)=><article className="builder-review-question" key={q.id}><b>Question {i+1}</b><p>{q.prompt}</p>{q.image_url?<img src={q.image_url} alt="Question illustration" style={{display:'block',maxWidth:'100%',maxHeight:320,objectFit:'contain'}} onLoad={e=>{e.currentTarget.style.display='block';}} onError={e=>{e.currentTarget.style.display='none';setPreview(current=>current&&current.test?.id===preview.test.id?{...current,questions:current.questions.map(item=>item.id===q.id?{...item,image_error:'The downloaded image could not be be displayed by this browser.'}:item)}:current);}}/>:q.image_path&&<p className={q.image_error&&q.image_error!=='Loading image…'?'notice error':'muted'}>{q.image_error==='Loading image…'?'Loading question image…':q.image_error||'Question image is attached but not available in preview.'}</p>}{q.options.map(o=><p key={o.id}>{o.option_key}. {o.option_text}{o.is_correct?' ✓ Correct answer':''}</p>)}</article>)}</section></div>}
  <style>{'.builder-panel{padding:24px;margin:16px 0}.builder-review-question{padding:16px;border:1px solid var(--border,#ddd);border-radius:10px;margin:14px 0}.test-builder-preview-backdrop{position:fixed;inset:0;z-index:9999;background:#0b1220bb;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:24px}.test-builder-preview{width:min(100%,1000px);padding:24px;margin:auto}'}</style>
 </main>;
}
