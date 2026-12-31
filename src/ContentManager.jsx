import React,{useEffect,useState} from 'react';
import {processPendingOptionMediaCleanup} from './k53OptionMediaCleanup';
import TestLibrary from './TestLibrary';
import StudyManualLibrary from './StudyManualLibrary';
import {BookOpen,FilePlus2,ImagePlus,Library,Plus,ShieldCheck,Sparkles,Trash2,UploadCloud,X} from 'lucide-react';

const blankOptions=()=>[{option_key:'A',option_text:'',is_correct:false},{option_key:'B',option_text:'',is_correct:false},{option_key:'C',option_text:'',is_correct:false}];
const IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
const MAX_IMAGE_BYTES=10*1024*1024;

export default function ContentManager({client}) {
 const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState([]);
 const [showCategory,setShowCategory]=useState(false),[showQuestion,setShowQuestion]=useState(false);
 const [categoryCode,setCategoryCode]=useState(''),[categoryName,setCategoryName]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState('');
 const [questionCode,setQuestionCode]=useState(''),[prompt,setPrompt]=useState(''),[questionType,setQuestionType]=useState('single_choice');
 const [hasImage,setHasImage]=useState(false),[inlineImage,setInlineImage]=useState(null),[inlineImagePreview,setInlineImagePreview]=useState('');
 const [options,setOptions]=useState(blankOptions),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [aiTopic,setAiTopic]=useState(''),[aiInstruction,setAiInstruction]=useState(''),[aiBusy,setAiBusy]=useState(false),[aiNote,setAiNote]=useState('');
 const [batchCount,setBatchCount]=useState(5),[batchDrafts,setBatchDrafts]=useState([]),[batchProgress,setBatchProgress]=useState('');
 const [showImport,setShowImport]=useState(false),[showTestImport,setShowTestImport]=useState(true),[importRows,setImportRows]=useState([]),[importFileName,setImportFileName]=useState(''),[importBusy,setImportBusy]=useState(false),[importReport,setImportReport]=useState('');
 const [mediaQuestion,setMediaQuestion]=useState(null),[media,setMedia]=useState([]),[mediaOptions,setMediaOptions]=useState([]),[mediaOptionId,setMediaOptionId]=useState(''),[mediaBusy,setMediaBusy]=useState(false),[pendingMediaCleanup,setPendingMediaCleanup]=useState([]);
 const [versionPreview,setVersionPreview]=useState(null),[versionPreviewQuestions,setVersionPreviewQuestions]=useState([]),[versionPreviewBusy,setVersionPreviewBusy]=useState(false),[versionPreviewHasMore,setVersionPreviewHasMore]=useState(false);
 const [imageFile,setImageFile]=useState(null),[imageFiles,setImageFiles]=useState([]),[imageAlt,setImageAlt]=useState(''),[imageCaption,setImageCaption]=useState(''),[imageWidth,setImageWidth]=useState(100),[imageHeight,setImageHeight]=useState('');
 const [searchText,setSearchText]=useState(''),[statusFilter,setStatusFilter]=useState('all'),[categoryFilter,setCategoryFilter]=useState('all'),[selectedQuestions,setSelectedQuestions]=useState([]),[editingQuestion,setEditingQuestion]=useState(null);
 const [importHistory,setImportHistory]=useState([]),[categoryStats,setCategoryStats]=useState([]);
 const [hasMoreQuestions,setHasMoreQuestions]=useState(false),[questionsLoadingMore,setQuestionsLoadingMore]=useState(false);
 const [previewOpen,setPreviewOpen]=useState(false),[duplicateMatches,setDuplicateMatches]=useState([]),[duplicateBusy,setDuplicateBusy]=useState(false);
 const [savedQuestionPreview,setSavedQuestionPreview]=useState(null),[savedQuestionPreviewBusy,setSavedQuestionPreviewBusy]=useState(false);
 const [activeBankTab,setActiveBankTab]=useState('library');

 async function load(){
  setError('');
  const [c,v,q,h]=await Promise.all([
   client.from('content_categories').select('id,code,name,is_active').order('name'),
   client.from('content_versions').select('id,version_code,title,status').order('created_at',{ascending:false}).limit(50),
   client.rpc('k53_admin_get_question_bank_page',{p_offset:0,p_page_size:10}),
   client.from('k53_question_import_batches').select('id,file_name,total_rows,valid_rows,imported_rows,failed_rows,failures,created_at').order('created_at',{ascending:false}).limit(10)
  ]);
  if(c.error||v.error||q.error||h.error)setError(c.error?.message||v.error?.message||q.error?.message||h.error?.message);
  if(q.error)setError(q.error.message);setCategories(c.data||[]);setVersions(v.data||[]);setQuestions((q.data||[]).map(x=>({...x,question_options:x.question_options||[],question_media:x.question_media||[]})));setHasMoreQuestions((q.data||[]).length===10);setImportHistory(h.data||[]);
  setCategoryStats([]);
  if(!versionId&&v.data?.length)setVersionId(v.data.find(x=>x.status==='draft'||x.status==='review')?.id||'');
  if(!categoryId&&c.data?.length)setCategoryId(c.data[0].id);
 }
 async function loadMoreQuestions(){
  if(!hasMoreQuestions||questionsLoadingMore)return;
  setQuestionsLoadingMore(true);setError('');
  try{
   const start=questions.length;
   const {data:base,error:baseError}=await client.rpc('k53_admin_get_question_bank_page',{p_offset:start,p_page_size:10});
   if(baseError)throw baseError;
   setQuestions(old=>[...old,...(base||[]).map(q=>({...q,question_options:q.question_options||[],question_media:q.question_media||[]}))]);
   setHasMoreQuestions((base||[]).length===10);
  }catch(e){setError('Could not load more questions: '+(e?.message||'Unknown database error'));}finally{setQuestionsLoadingMore(false);}
 }
 function parseCsv(text){
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){const ch=text[i],next=text[i+1];
   if(ch==='\"'&&quoted&&next==='\"'){field+='\"';i++}
   else if(ch==='\"'){quoted=!quoted}
   else if(ch===','&&!quoted){row.push(field);field=''}
   else if((ch===String.fromCharCode(10)||ch===String.fromCharCode(13))&&!quoted){if(ch===String.fromCharCode(13)&&next===String.fromCharCode(10))i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field=''}
   else field+=ch;
  }
  row.push(field);if(row.some(v=>v.trim()))rows.push(row);
  if(!rows.length)return [];
  const headers=rows.shift().map(h=>h.trim().toLowerCase().replace(/^\\uFEFF/,''));
  return rows.map((cells,index)=>{const obj={};headers.forEach((h,i)=>obj[h]=(cells[i]||'').trim());return {...obj,_row:index+2}});
 }
 function validateImportRows(rows){
  const seen=new Set();
  return rows.map(r=>{const key=(r.correct_option||r.correct_answer||'').toUpperCase().replace('OPTION ','').trim();
   const optionLetters=['a','b','c','d','e','f'];
   const present=optionLetters.filter(k=>String(r['option_'+k]||r[k]||'').trim()!=='');
   const options=present.map(k=>({option_key:k.toUpperCase(),option_text:r['option_'+k]||r[k]||'',is_correct:key===k.toUpperCase()}));
   const errors=[];const normalizedCode=(r.question_code||'').toUpperCase();
   if(normalizedCode&&seen.has(normalizedCode))errors.push('Duplicate question_code in this CSV');
   if(normalizedCode)seen.add(normalizedCode);
   if(!r.question_code)errors.push('Missing question_code');
   if(!r.prompt)errors.push('Missing prompt');
   const expected=['A','B','C','D','E','F'].slice(0,options.length).join(',');
   if(options.length<2||options.length>6||options.map(o=>o.option_key).join(',')!==expected)errors.push('Provide 2–6 consecutive options starting at A (option_a, option_b, etc.)');
   if(key&&!['A','B','C','D','E','F'].includes(key))errors.push('correct_option must be A–F when supplied');
   if(key&&!present.includes(key.toLowerCase()))errors.push('correct_option must match a supplied option');
   return {...r,_options:options,_correct_option_key:key||null,_needsAnswerReview:!key,_errors:errors};
  });
 }
 async function readImportFile(file){
  setImportFileName(file.name);setImportReport('');setError('');
  try{const rows=parseCsv(await file.text());if(!rows.length)throw new Error('CSV is empty or has no data rows.');if(rows.length>200)throw new Error('Maximum 200 question rows per import. Split larger files into smaller CSVs.');
   const required=['question_code','prompt','option_a','option_b'];
   const headers=Object.keys(rows[0]);const missing=required.filter(h=>!headers.includes(h));
   if(missing.length)throw new Error('Missing CSV columns: '+missing.join(', '));
   setImportRows(validateImportRows(rows));
  }catch(e){setImportRows([]);setError(e.message||'Could not read CSV.')}
 }
 async function importQuestions(){
  const valid=importRows.filter(r=>!r._errors.length);
  if(!valid.length){setError('There are no valid rows to import.');return}
  if(!versionId||!categoryId){setError('Choose a content version and category first.');return}
  setImportBusy(true);setError('');let success=0,failed=[];
  let savedWithoutAnswerKey=0;
  for(const r of valid){
   const duplicateCheck=await client.rpc('k53_admin_find_question_duplicates',{p_prompt:r.prompt,p_question_code:r.question_code,p_exclude_question_id:null});
   if(duplicateCheck.error){failed.push(r._row+': Duplicate check failed: '+duplicateCheck.error.message);continue;}
   if((duplicateCheck.data||[]).length){failed.push(r._row+': Duplicate of existing question '+duplicateCheck.data[0].question_code);continue;}
   const sourceReference=r.source_reference?.trim()||(r.source_page?.trim()?'CSV source: '+importFileName+'; page '+r.source_page:'CSV source: '+importFileName);
   const {error}=await client.rpc('k53_admin_create_imported_question_draft',{
    p_content_version_id:versionId,p_category_id:categoryId,p_question_code:r.question_code,p_prompt:r.prompt,
    p_explanation:r.explanation?.trim()||null,p_source_reference:sourceReference,p_options:r._options,
    p_correct_option_key:r._correct_option_key
   });
   if(error)failed.push(r._row+': '+error.message);else{success++;if(r._needsAnswerReview)savedWithoutAnswerKey++;}
  }
  const failedRows=failed.map(message=>{const rowNumber=Number(message.split(':')[0]);const source=valid.find(r=>r._row===rowNumber);return source?{...source,_errors:[message.slice(message.indexOf(':')+1).trim()]}:null}).filter(Boolean);
  const retained=[...importRows.filter(r=>r._errors.length),...failedRows];setImportRows(retained);
  const failureDetails=retained.map(r=>({row:r._row,question_code:r.question_code||'',errors:r._errors}));
  const historyResult=await client.rpc('k53_admin_record_question_import',{p_file_name:importFileName||'unknown.csv',p_total_rows:importRows.length,p_valid_rows:valid.length,p_imported_rows:success,p_failed_rows:retained.length,p_failures:failureDetails});
  setImportReport(success+' question(s) imported as drafts.'+(savedWithoutAnswerKey?' '+savedWithoutAnswerKey+' draft(s) have no answer key and must be verified before approval.':'')+(retained.length?' '+retained.length+' row(s) need correction.':'')+(historyResult.error?' Import history save failed: '+historyResult.error.message:''));
  setImportBusy(false);await load();
 }
 async function downloadFailedRows(){
  const failed=importRows.filter(r=>r._errors.length);if(!failed.length)return;
  const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const lines=['question_code,prompt,explanation,option_a,option_b,option_c,option_d,option_e,option_f,correct_option,source_reference,source_page,validation_errors,source_row',...failed.map(r=>[r.question_code,r.prompt,r.explanation,r.option_a||r.a,r.option_b||r.b,r.option_c||r.c,r.option_d||r.d,r.option_e||r.e,r.option_f||r.f,r.correct_option||r.correct_answer,r.source_reference,r.source_page,r._errors.join('; '),r._row].map(quote).join(','))];
  const blob=new Blob([lines.join(String.fromCharCode(13,10))],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='k53-question-import-failed-rows.csv';link.click();URL.revokeObjectURL(url);
 }
 async function downloadHistoryFailures(batch){
  const rows=Array.isArray(batch.failures)?batch.failures:[];if(!rows.length)return;
  const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
  const lines=['source_row,question_code,validation_errors',...rows.map(r=>[r.row,r.question_code,(r.errors||[]).join('; ')].map(quote).join(','))];
  const blob=new Blob([lines.join(String.fromCharCode(13,10))],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='k53-import-failures-'+batch.id+'.csv';link.click();URL.revokeObjectURL(url);
 }
 async function addCategory(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  const {error}=await client.from('content_categories').insert({code:categoryCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),name:categoryName.trim()});
  if(error)setError(error.message);else{setCategoryCode('');setCategoryName('');setShowCategory(false);setNotice('Category created.');await load()}
  setBusy(false);
 }
 function updateOption(i,key,value){setOptions(old=>old.map((o,index)=>index===i?{...o,[key]:value}:key==='is_correct'?{...o,is_correct:false}:o))}
 function addOption(){setOptions(old=>old.length>=6?old:[...old,{option_key:String.fromCharCode(65+old.length),option_text:'',is_correct:false}])}
 function removeOption(i){setOptions(old=>{if(old.length<=2)return old;const removedCorrect=old[i]?.is_correct;return old.filter((_,index)=>index!==i).map((o,index)=>({...o,option_key:String.fromCharCode(65+index),is_correct:removedCorrect?false:o.is_correct}))})}
 async function generateWithAI(){
  if(!aiTopic.trim()){setError('Enter a topic for Elevate to draft.');return}
  setAiBusy(true);setError('');setAiNote('');
  try{
   const {data,error}=await client.functions.invoke('k53-ai-draft-question-staging',{body:{topic:aiTopic.trim(),instruction:aiInstruction.trim(),category:categories.find(c=>c.id===categoryId)?.name||'K53'}})
   if(error)throw error;
   if(!data?.draft)throw new Error(data?.error||'Gemini did not return a question draft.');
   const d=data.draft;
   setPrompt(d.prompt||'');setOptions(d.options||blankOptions());
   setQuestionCode('AI-'+Date.now().toString().slice(-8));setAiNote(d.review_note||'AI-generated draft: verify every road rule and answer before approval.');
   setNotice('Gemini draft loaded into the editor. Review and edit it before saving.');
  }catch(e){setError(e.message||'Unable to generate a draft.')}
  finally{setAiBusy(false)}
 }
 async function generateBatch(){
  if(!aiTopic.trim()){setError('Enter a topic before generating a batch.');return}
  if(!categoryId){setError('Choose a category first.');return}
  setAiBusy(true);setError('');setNotice('');setBatchDrafts([]);
  const drafts=[];const total=Math.min(100,Math.max(1,Number(batchCount)||1));
  try{
   for(let i=0;i<total;i++){
    setBatchProgress('Generating draft '+(i+1)+' of '+total+'…');
    const {data,error}=await client.functions.invoke('k53-ai-draft-question-staging',{body:{topic:aiTopic.trim(),instruction:aiInstruction.trim()+' Create a distinct question. Avoid repeating earlier questions in this batch. This is item '+(i+1)+' of '+total+'.',category:categories.find(c=>c.id===categoryId)?.name||'K53'}});
    if(error)throw error;
    if(!data?.draft)throw new Error(data?.error||'Gemini did not return draft '+(i+1)+'.');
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
 function withQuestionBankTimeout(promise,label,ms=20000){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' timed out after 20 seconds. Check your connection and backend logs; your form data is still here.')),ms);})]).finally(()=>clearTimeout(timer));
}
async function checkQuestionDuplicates(questionPrompt=prompt,code=questionCode,excludeId=editingQuestion?.id||null){
  if(!questionPrompt.trim()&&!code.trim())return [];
  setDuplicateBusy(true);
  try{
   const {data,error}=await withQuestionBankTimeout(
    client.rpc('k53_admin_find_question_duplicates',{p_prompt:questionPrompt.trim(),p_question_code:code.trim(),p_exclude_question_id:excludeId}),
    'Duplicate check'
   );
   if(error)throw new Error('Duplicate check failed: '+error.message);
   setDuplicateMatches(data||[]);
   return data||[];
  }finally{setDuplicateBusy(false)}
}
 async function chooseInlineQuestionImage(file){
  if(!file){setInlineImage(null);setInlineImagePreview('');return}
  if(!IMAGE_TYPES.includes(file.type)||file.size>MAX_IMAGE_BYTES){setError('Question image must be JPG, PNG or WebP, up to 10 MB.');return}
  const sig=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const valid=file.type==='image/jpeg'?sig[0]===255&&sig[1]===216&&sig[2]===255:file.type==='image/png'?sig[0]===137&&sig[1]===80&&sig[2]===78&&sig[3]===71:sig[0]===82&&sig[1]===73&&sig[2]===70&&sig[3]===70&&sig[8]===87&&sig[9]===69&&sig[10]===66&&sig[11]===80;
  if(!valid){setError('Image file signature does not match its type.');return}
  setInlineImage(file);setHasImage(true);setInlineImagePreview(await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Image preview failed'));reader.readAsDataURL(file)}));setError('');
 }
 async function saveInlineQuestionImage(questionId){
  if(!inlineImage||!questionId)return;
  const ext=inlineImage.type==='image/jpeg'?'jpg':inlineImage.type==='image/png'?'png':'webp';
  const path='questions/'+questionId+'/author-'+crypto.randomUUID()+'.'+ext;
  const {error:up}=await client.storage.from('k53-content').upload(path,inlineImage,{contentType:inlineImage.type,upsert:false});
  if(up)throw new Error('Question saved but image upload failed: '+up.message);
  const {error:meta}=await client.from('question_media').insert({question_id:questionId,storage_path:path,alt_text:inlineImage.name,caption:imageCaption.trim()||null,media_type:'image',display_order:0,option_id:null,display_width:100,display_height:null});
  if(meta)throw new Error('Question saved but image attachment record failed: '+meta.message);
  const {data:check,error:verify}=await client.from('question_media').select('id,storage_path').eq('question_id',questionId).eq('storage_path',path).maybeSingle();
  if(verify||!check)throw new Error('Question saved but image attachment verification failed.');
 }
 async function addQuestion(e){
  e.preventDefault();
  if(busy)return;
  setBusy(true);
  setError('');
  setNotice('');

  try{
   if(!versionId)throw new Error('Choose a draft or review content version.');
   if(!categoryId)throw new Error('Choose an active category.');
   const code=questionCode.trim();
   const text=prompt.trim();
   if(!code)throw new Error('Enter a question reference/code.');
   if(!text)throw new Error('Enter the question text.');
   if(options.length<2||options.length>6)throw new Error('A question needs 2–6 answer options.');
   if(options.some(option=>!option.option_text.trim()))throw new Error('Fill in every answer option before saving.');
   if(options.filter(option=>option.is_correct).length!==1)throw new Error('Select exactly one correct answer.');

   const duplicates=await checkQuestionDuplicates(text,code,null);
   if(duplicates.length)throw new Error('Possible duplicate found. Review the matches before saving.');

   // Match the deployed Supabase RPC signature exactly:
   // k53_admin_create_question(uuid, uuid, text, text, text, jsonb)
   const payload={
    p_content_version_id:versionId,
    p_category_id:categoryId,
    p_question_code:code,
    p_prompt:text,
    p_explanation:null,
    p_options:options.map(option=>({...option,option_text:option.option_text.trim()}))
   };
   const result=await withQuestionBankTimeout(
    client.rpc('k53_admin_create_question',payload),
    'Save question'
   );
   if(result.error)throw new Error('Save failed: '+result.error.message);
   const createdQuestionId=result.data;
   if(!createdQuestionId)throw new Error('Save returned no question ID. Your form data is still here; check the question list before retrying.');

   if(inlineImage){
    try{
     await saveInlineQuestionImage(createdQuestionId);
    }catch(imageError){
     setNotice('Question and answers were saved as a draft, but the image upload failed. Reopen Images to retry.');
     setError(imageError?.message||'Image upload failed.');
     await load();
     return;
    }
   }

   setNotice('Saved successfully as draft. Question '+code+' is now in the question bank.');
   setQuestionCode('');
   setPrompt('');
   setQuestionType('single_choice');
   setOptions(blankOptions());
   setHasImage(false);
   setInlineImage(null);
   setInlineImagePreview('');
   setAiTopic('');
   setAiInstruction('');
   setAiNote('');
   setShowQuestion(false);
   try{
    await load();
   }catch(refreshError){
    setError('Question saved, but the list refresh failed: '+(refreshError?.message||'unknown error')+'. Refresh to view it.');
   }
  }catch(err){
   setError(err?.message||'Question could not be saved. Your entered data has been kept.');
  }finally{
   setBusy(false);
  }
 }
 async function startEditQuestion(q){
  const rows=(q.question_options||[]).slice().sort((a,b)=>a.option_key.localeCompare(b.option_key));
  if(rows.length<2||rows.length>6){setError('This question does not have 2–6 editable options.');return}
  setEditingQuestion(q);setInlineImage(null);setInlineImagePreview('');setShowQuestion(true);setQuestionCode(q.question_code||'');setPrompt(q.prompt||'');setHasImage((q.question_media||[]).length>0);
  setOptions(rows.map(o=>({option_key:o.option_key,option_text:o.option_text,is_correct:false})));
  const {data,error}=await client.rpc('k53_admin_get_question_answer_key',{p_question_id:q.id});
  if(error&&!error.message?.includes('No verified correct answer'))setError(error.message);
  setOptions(old=>old.map(o=>({...o,is_correct:o.option_key===data})));
 }
 async function saveEditedQuestion(e){
  e.preventDefault();if(!editingQuestion)return;setBusy(true);setError('');setNotice('');
  try{
  if(!questionCode.trim()||!prompt.trim())throw new Error('Enter a question code and question text.');
  if(options.length<2||options.length>6||options.some(o=>!o.option_text.trim())||options.filter(o=>o.is_correct).length!==1)throw new Error('Complete 2–6 options and select exactly one correct answer.');
  const duplicates=await checkQuestionDuplicates(prompt,questionCode,editingQuestion.id);
  if(duplicates.length)throw new Error('Possible duplicate found. Review the matches before saving changes.');
  const desiredOptions=options.map(o=>({...o,option_text:o.option_text.trim()}));
  const {error}=await client.rpc('k53_admin_update_question',{p_question_id:editingQuestion.id,p_question_code:questionCode.trim(),p_prompt:prompt.trim(),p_explanation:'',p_options:desiredOptions});
  if(error)throw error;
  {
   try{if(inlineImage)await saveInlineQuestionImage(editingQuestion.id)}catch(mediaError){setError(mediaError.message||'Question updated but image attachment failed.');setBusy(false);return}
   const cleanup=await processPendingOptionMediaCleanup(client,editingQuestion.id);
   if(cleanup.failed.length){
    const pending=await client.rpc('k53_admin_list_pending_option_media_cleanup',{p_question_id:editingQuestion.id});
    setPendingMediaCleanup(pending.data||[]);
    setError('Question updated, but '+cleanup.failed.length+' removed-option image(s) could not be deleted from Storage. The server-side cleanup queue retains them for retry from the Images panel.');
   } else if(cleanup.deleted.length)setNotice('Question updated. '+cleanup.deleted.length+' removed-option image(s) deleted from Storage.');
   else setNotice('Question updated and returned to draft for a fresh review.');
   setEditingQuestion(null);setShowQuestion(false);await load();
  }
  }catch(e){setError(e?.message||'Question update failed.');}
  setBusy(false);
 }
 async function reviewSelectedQuestions(approved){
  const targets=questions.filter(q=>selectedQuestions.includes(q.id)&&['draft','review'].includes(q.status));
  if(!targets.length)return;setBusy(true);setError('');setNotice('');let done=0,failed=[];
  for(const q of targets){try{const {error}=await client.rpc('k53_admin_review_question',{p_question_id:q.id,p_approved:approved});if(error)failed.push(q.question_code+': '+error.message);else done++}catch(e){failed.push(q.question_code+': '+(e?.message||'Unexpected review error'));}}
  setSelectedQuestions([]);setNotice(done+' question(s) '+(approved?'approved':'rejected')+'.');if(failed.length)setError(failed.slice(0,3).join(' | '));try{await load()}catch(e){setError((failed.slice(0,3).join(' | ')+(failed.length?' · ':'')+'Refresh failed: '+(e?.message||'Unexpected error')).trim())}setBusy(false);
 }
 async function reviewQuestion(id,approved){
  setBusy(true);setError('');setNotice('');
  try{
   const {error}=await client.rpc('k53_admin_review_question',{p_question_id:id,p_approved:approved});
   if(error)setError(error.message);
   else{setNotice(approved?'Question approved.':'Question rejected.');await load()}
  }catch(e){setError(e?.message||'Unexpected question review error.')}
  finally{setBusy(false)}
 }
 async function previewSavedQuestion(q){
  setSavedQuestionPreview({...q,question_options:[],question_media:[]});setSavedQuestionPreviewBusy(true);setError('');
  try{
   const [o,m]=await Promise.all([client.from('question_options').select('id,option_key,option_text,display_order').eq('question_id',q.id).order('display_order'),client.from('question_media').select('id,storage_path,alt_text,caption,option_id,display_width,display_height').eq('question_id',q.id).order('display_order')]);
   if(o.error||m.error)throw o.error||m.error;
   const media=await Promise.all((m.data||[]).map(async x=>{const r=await client.storage.from('k53-content').createSignedUrl(x.storage_path,3600);return {...x,previewUrl:r.data?.signedUrl||'',previewError:r.error?.message||''}}));
   setSavedQuestionPreview({...q,question_options:o.data||[],question_media:media});
  }catch(e){setSavedQuestionPreview({...q,previewError:e.message||'Could not load question details.'})}finally{setSavedQuestionPreviewBusy(false)}
 }
 async function previewVersion(v){
  setVersionPreview(v);setVersionPreviewQuestions([]);setVersionPreviewHasMore(false);setVersionPreviewBusy(true);setError('');setNotice('');
  try{
   // Use the protected admin RPC instead of direct table reads that can stall
   // under the nested question-bank RLS policies.
   const rows=[];let offset=0;
   while(offset<5000){
    const page=await client.rpc('k53_admin_get_question_bank_page',{p_offset:offset,p_page_size:50});
    if(page.error)throw page.error;
    const items=Array.isArray(page.data)?page.data:[];
    rows.push(...items.filter(q=>q.content_version_id===v.id));
    if(items.length<50)break;
    offset+=50;
   }
   const versionRows=rows.sort((a,b)=>(a.question_code||'').localeCompare(b.question_code||''));
   setVersionPreviewHasMore(false);
   setVersionPreviewQuestions(versionRows.map(q=>({...q,content_categories:q.content_categories||{name:'Uncategorized'},question_options:q.question_options||[],question_media:q.question_media||[]})));
  }catch(e){setError('Could not preview this version: '+(e?.message||'Database error'));setVersionPreviewQuestions([]);}
  finally{setVersionPreviewBusy(false);}
 }
 async function loadMoreVersionPreview(){
  if(!versionPreview||!versionPreviewHasMore||versionPreviewBusy)return;
  setVersionPreviewBusy(true);setError('');
  try{
   const start=versionPreviewQuestions.length;
   const {data:base,error:baseError}=await client.from('questions').select('id,question_code,prompt,status,explanation,category_id').eq('content_version_id',versionPreview.id).order('question_code').range(start,start+49);
   if(baseError)throw baseError;
   const ids=(base||[]).map(q=>q.id);const categoryIds=[...new Set(base.map(q=>q.category_id).filter(Boolean))];
   if(!ids.length){setVersionPreviewHasMore(false);return;}
   const [optionsResult,categoriesResult,mediaResult]=await Promise.all([
    client.from('question_options').select('id,question_id,option_key,option_text,display_order').in('question_id',ids).order('display_order'),
    categoryIds.length?client.from('content_categories').select('id,name').in('id',categoryIds):Promise.resolve({data:[],error:null}),
    client.from('question_media').select('id,question_id,storage_path,alt_text,caption,media_type,display_order').in('question_id',ids).order('display_order')
   ]);
   if(optionsResult.error||categoriesResult.error||mediaResult.error)throw optionsResult.error||categoriesResult.error||mediaResult.error;
   const grouped=(rows,key)=>{const map={};for(const row of rows||[])(map[row[key]]||(map[row[key]]=[])).push(row);return map;};
   const optionMap=grouped(optionsResult.data,'question_id'),mediaMap=grouped(mediaResult.data,'question_id'),categoryMap=new Map((categoriesResult.data||[]).map(c=>[c.id,c.name]));
   setVersionPreviewQuestions(old=>[...old,...base.map(q=>({...q,content_categories:{name:categoryMap.get(q.category_id)||'Uncategorized'},question_options:optionMap[q.id]||[],question_media:mediaMap[q.id]||[]}))]);
   setVersionPreviewHasMore(base.length===50);
  }catch(e){setError('Could not load more preview questions: '+(e?.message||'Database error'));}
  finally{setVersionPreviewBusy(false);}
 }
 async function deleteVersion(v){
  if(!['draft','review'].includes(v.status)){setError('Only draft or review versions can be deleted.');return}
  const confirmation=prompt('SECURITY CONFIRMATION: This permanently deletes content version “'+v.title+'” and its imported questions. Type Delete exactly to continue.');if(confirmation!=='Delete'){setNotice('Delete cancelled. Confirmation phrase did not match.');return}
  setBusy(true);setError('');setNotice('');
  const {error}=await client.from('content_versions').delete().eq('id',v.id).in('status',['draft','review']);
  if(error)setError('Delete failed: '+error.message+' The database may protect versions with linked questions; inspect the error before trying again.');
  else{setNotice('Content version deleted.');setVersionPreview(null);await load()}
  setBusy(false);
 }
 async function publishVersion(id){
  if(!confirm('Publish this content version? Confirm that all questions, answer keys and media have been reviewed.'))return;
  setBusy(true);setError('');setNotice('');
  try{
   const {error}=await client.rpc('k53_admin_publish_content_version',{p_version_id:id});
   if(error)setError(error.message);
   else{setNotice('Content version published.');await load()}
  }catch(e){setError(e?.message||'Unexpected content publishing error.')}
  finally{setBusy(false)}
 }
 async function openMedia(q){
  setError('');setMediaQuestion(q);setImageFile(null);setImageFiles([]);setImageAlt('');setImageCaption('');setImageWidth(100);setImageHeight('');setMediaBusy(true);
  const pending=await client.rpc('k53_admin_list_pending_option_media_cleanup',{p_question_id:q.id});
  if(pending.error)setError(pending.error.message);else setPendingMediaCleanup(pending.data||[]);
  const [{data,error},{data:optionRows,error:optionError}]=await Promise.all([
   client.from('question_media').select('id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height').eq('question_id',q.id).order('display_order'),
   client.from('question_options').select('id,option_key,option_text').eq('question_id',q.id).order('display_order')
  ]);
  if(error||optionError)setError(error?.message||optionError?.message);
  setMediaOptions(optionRows||[]);setMediaOptionId('');
  const rows=await Promise.all((data||[]).map(async item=>{
   try{
    const {data:signed,error:signedError}=await client.storage.from('k53-content').createSignedUrl(item.storage_path,3600);
    if(signedError)throw signedError;
    if(!signed?.signedUrl)throw new Error('Storage did not return an image preview URL.');
    return {...item,previewUrl:signed.signedUrl,previewError:''};
   }catch(previewError){
    return {...item,previewUrl:'',previewError:previewError?.message||'Unable to generate signed image URL.'};
   }
  }));
  setMedia(rows);
  const previewFailures=rows.filter(row=>!row.previewUrl);
  if(previewFailures.length)setError(previewFailures.length+' attached image(s) could not be previewed. Storage permission/path error: '+previewFailures[0].previewError);
  setMediaBusy(false);
 }
 async function retryRemovedOptionMediaCleanup(){
  if(!mediaQuestion)return;
  setMediaBusy(true);setError('');
  const result=await processPendingOptionMediaCleanup(client,mediaQuestion.id);
  const pending=await client.rpc('k53_admin_list_pending_option_media_cleanup',{p_question_id:mediaQuestion.id});
  setPendingMediaCleanup(pending.data||[]);
  if(result.failed.length)setError(result.failed.length+' Storage object(s) still could not be deleted. Retry after checking Storage permissions or connectivity.');
  else if(result.deleted.length)setNotice(result.deleted.length+' pending Storage object(s) deleted successfully.');
  setMediaBusy(false);
 }
 async function uploadImage(e){
  e.preventDefault();if(!mediaQuestion)return;
  const files=imageFiles.length?imageFiles:(imageFile?[imageFile]:[]);
  if(!files.length){setError('Choose an image file first.');return}
  for(const file of files){
   if(!IMAGE_TYPES.includes(file.type)){setError(file.name+': use JPG, PNG or WebP.');return}
   if(file.size>MAX_IMAGE_BYTES){setError(file.name+': image must be 10 MB or smaller.');return}
  }
  setMediaBusy(true);setError('');setNotice('');const added=[];let failedFile='';
  let nextOrder=media.length?Math.max(...media.map(m=>m.display_order||0))+1:1;
  try{
   for(const file of files){
    failedFile=file.name;
    const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
    const path='questions/'+mediaQuestion.id+'/'+crypto.randomUUID()+'.'+ext;
    const uploaded=await client.storage.from('k53-content').upload(path,file,{contentType:file.type,upsert:false});
    if(uploaded.error)throw new Error(uploaded.error.message);
    const fallbackAlt=file.name.replace(/\\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
    const inserted=await client.from('question_media').insert({question_id:mediaQuestion.id,storage_path:path,alt_text:imageAlt.trim()||fallbackAlt||'Question illustration',caption:imageCaption.trim()||null,media_type:'image',display_order:nextOrder++,option_id:mediaOptionId||null,display_width:Number(imageWidth)||100,display_height:imageHeight?Number(imageHeight):null}).select('id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height').single();
    if(inserted.error){const cleanup=await client.storage.from('k53-content').remove([path]);throw new Error(inserted.error.message+(cleanup.error?' (Uploaded file cleanup also failed: '+cleanup.error.message+')':''));}
    const {data:signed,error:signedError}=await client.storage.from('k53-content').createSignedUrl(path,3600);
    if(signedError)throw new Error('Image was attached but preview link failed: '+signedError.message);
    added.push({...inserted.data,previewUrl:signed?.signedUrl||null});
   }
   if(added.length){setMedia(old=>[...old,...added]);setNotice(added.length+' image(s) uploaded and attached.');}
   setImageFile(null);setImageFiles([]);setImageAlt('');setImageWidth(100);setImageHeight('');e.target.reset?.();
   try{await load()}catch(refreshError){setError('Image attached, but question list refresh failed: '+(refreshError?.message||'unknown error')+'. Reopen the question to verify it.');}
  }catch(err){setError(failedFile+': image attachment failed — '+(err?.message||'unknown error'));}
  finally{setMediaBusy(false)}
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
  <div className="page-title"><div><p className="eyebrow">CENTRAL CONTENT</p><h1>Question Bank</h1><p className="muted">Create, import and manage K53 questions, tests and study content.</p></div><div className="button-row"><button className="primary" onClick={()=>{setShowQuestion(true);setEditingQuestion(null);setActiveBankTab("library")}}><Plus size={16}/> New Question</button></div></div><nav className="kb-tabs"><button className={activeBankTab==="generate"?"active":""} onClick={()=>setActiveBankTab("generate")}><Sparkles size={16}/> Generate Test (Gemini)</button><button className={activeBankTab==="library"?"active":""} onClick={()=>setActiveBankTab("library")}><Library size={16}/> Question Library</button><button className={activeBankTab==="tests"?"active":""} onClick={()=>setActiveBankTab("tests")}><ShieldCheck size={16}/> Saved Tests & School Assignment</button><button className={activeBankTab==="manuals"?"active":""} onClick={()=>setActiveBankTab("manuals")}><BookOpen size={16}/> Study Manuals & School Assignment</button><button className={activeBankTab==="images"?"active":""} onClick={()=>setActiveBankTab("images")}><ImagePlus size={16}/> Images &amp; Diagrams</button><button className={activeBankTab==="categories"?"active":""} onClick={()=>setActiveBankTab("categories")}><BookOpen size={16}/> Categories</button></nav>  <div className="mini-stats"><div><b>{categories.length}</b><span>Categories</span></div><div><b>{questions.length}</b><span>Questions shown</span></div><div><b>{versions.length}</b><span>Content versions</span></div></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  {importHistory.length>0&&<section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">IMPORT AUDIT</p><h2>Recent CSV imports</h2><p className="muted">Import totals and saved row-level failure details. Failed rows can be exported for correction and re-import.</p></div><span className="tag">{importHistory.length} batches</span></div><div className="table-wrap"><table><thead><tr><th>Source file</th><th>Imported</th><th>Failed</th><th>Created</th><th>Actions</th></tr></thead><tbody>{importHistory.map(batch=><tr key={batch.id}><td><b>{batch.file_name}</b><small>{batch.total_rows} rows · {batch.valid_rows} valid</small></td><td>{batch.imported_rows}</td><td>{batch.failed_rows}</td><td>{batch.created_at?new Date(batch.created_at).toLocaleString():'—'}</td><td>{batch.failed_rows>0?<button type="button" className="secondary" onClick={()=>downloadHistoryFailures(batch)}>Failure report</button>:<span className="muted">No failed rows</span>}</td></tr>)}</tbody></table></div></section>}
  {activeBankTab==="tests"&&<TestLibrary client={client}/>}
  {activeBankTab==="manuals"&&<StudyManualLibrary client={client}/>}
  {activeBankTab!=="tests"&&activeBankTab!=="manuals"&&<>
  <section className="surface"><div className="section-heading"><div><p className="eyebrow">VERSION MANAGEMENT</p><h2>Content versions</h2><p className="muted">Preview imported questions or remove unwanted draft/review versions.</p></div></div><div className="table-wrap"><table><thead><tr><th>Version</th><th>Title</th><th>Status</th><th>Actions</th></tr></thead><tbody>{versions.map(v=><tr key={v.id}><td>{v.version_code}</td><td>{v.title}</td><td><span className="tag">{v.status}</span></td><td><div className="button-row"><button type="button" className="mini-approve" disabled={busy} onClick={()=>previewVersion(v)}>Preview</button>{['draft','review'].includes(v.status)&&<><button type="button" className="mini-approve" disabled={busy} onClick={()=>publishVersion(v.id)}><ShieldCheck size={13}/> Publish</button><button type="button" className="mini-reject" disabled={busy} onClick={()=>deleteVersion(v)}><Trash2 size={13}/> Delete</button></>}</div></td></tr>)}</tbody></table></div></section>
  
  {savedQuestionPreview&&<div className="media-modal-backdrop" onClick={()=>setSavedQuestionPreview(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">SAVED QUESTION PREVIEW</p><h2>{savedQuestionPreview.question_code}</h2><p className="muted">{savedQuestionPreview.status} · {savedQuestionPreview.content_categories?.name||"Uncategorized"}</p></div><button type="button" className="icon-button" onClick={()=>setSavedQuestionPreview(null)}><X size={18}/></button></div>
   {savedQuestionPreviewBusy?<p>Loading question…</p>:savedQuestionPreview.previewError?<div className="notice error">{savedQuestionPreview.previewError}</div>:<article className="learner-question-preview"><p>{savedQuestionPreview.prompt}</p>
   {savedQuestionPreview.question_media?.filter(x=>!x.option_id).map(x=><figure key={x.id}>{x.previewUrl?<img src={x.previewUrl} alt={x.alt_text||"Question image"} style={{maxWidth:"100%",width:(x.display_width||100)+"%"}}/>:<p>Image unavailable: {x.previewError}</p>}{x.caption&&<figcaption>{x.caption}</figcaption>}</figure>)}
   {(savedQuestionPreview.question_options||[]).map(x=><div key={x.id}><b>{x.option_key}.</b> {x.option_text}</div>)}</article>}<p className="muted">Learner preview does not reveal the correct answer.</p></section></div>}
  {versionPreview&&<div className="media-modal-backdrop" onClick={()=>setVersionPreview(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">CONTENT VERSION PREVIEW</p><h2>{versionPreview.title}</h2><p className="muted">{versionPreview.version_code} · {versionPreview.status} · {versionPreviewQuestions.length} questions</p></div><button className="icon-button" onClick={()=>setVersionPreview(null)}><X size={18}/></button></div>{versionPreviewBusy?<p>Loading preview…</p>:versionPreviewQuestions.length===0?<p className="muted">This version contains no questions.</p>:versionPreviewQuestions.map(q=><article className="learner-question-preview" key={q.id}><b>{q.question_code} · {q.status} · {q.content_categories?.name||'Uncategorized'}</b><p>{q.prompt}</p>{(q.question_options||[]).sort((a,b)=>a.option_key.localeCompare(b.option_key)).map(o=><div key={o.option_key}><b>{o.option_key}.</b> {o.option_text}</div>)}{q.explanation&&<details><summary>Explanation</summary><p>{q.explanation}</p></details>}</article>)}{versionPreviewHasMore&&<button type="button" className="secondary" disabled={versionPreviewBusy} onClick={loadMoreVersionPreview}>{versionPreviewBusy?'Loading…':'Load 50 more questions'}</button>}</section></div>}
  {showCategory&&<form className="surface form-grid" onSubmit={addCategory}><div className="form-heading"><h2>Create category</h2><span className="tag">Content taxonomy</span></div><label>Category code<input required value={categoryCode} onChange={e=>setCategoryCode(e.target.value)} placeholder="ROAD_SIGNS"/></label><label>Category name<input required value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="Road signs"/></label><div className="form-actions"><button className="primary" disabled={busy}>Save category</button><button type="button" className="secondary" onClick={()=>setShowCategory(false)}>Cancel</button></div></form>}
  {(showQuestion||editingQuestion)&&<form className="surface question-form" onSubmit={editingQuestion?saveEditedQuestion:addQuestion}>
   <div className="section-heading"><div><p className="eyebrow">QUESTION AUTHORING</p><h2>{editingQuestion?'Edit K53 question':'New K53 question'}</h2></div><span className="tag amber">{editingQuestion?'Will return to draft':'Saved as draft'}</span></div>
   <p className="muted">Manual question entry only. For document-based test generation, use the Ekhaya Elevate Test Paper Import panel above.</p>
   <div className="form-grid">{!editingQuestion&&<><label>Content version<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Choose a draft version</option>{versions.filter(v=>['draft','review'].includes(v.status)).map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label><label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></>}<label>Question reference<input required value={questionCode} onChange={e=>setQuestionCode(e.target.value)} placeholder="RS-001"/></label><label>Question format<select value={questionType} onChange={e=>setQuestionType(e.target.value)}><option value="single_choice">Multiple choice — one correct answer</option><option value="statement_combination">Statements / correct combination</option></select></label><label className="span-two">Question text<textarea required rows="4" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={questionType==='statement_combination'?'Add statements (i), (ii), (iii), then ask the learner to choose the correct combination.':'Enter the question wording.'}/><small>{questionType==='statement_combination'?'Put the statements and instruction in this field. Use the answer options below for combinations such as “(i) only”, “All are correct” or “(i) and (ii) only”.':'Keep the question direct; use answer options below.'}</small></label></div>
   <div className="form-grid"><label className="correct-choice"><input type="checkbox" checked={hasImage} onChange={e=>setHasImage(e.target.checked)}/> This question has an image</label></div>
   {<div className="inline-question-image"><label className="csv-file-picker"><ImagePlus size={16}/> Add road sign / vehicle control / diagram<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>chooseInlineQuestionImage(e.target.files?.[0])}/><small>Optional · JPG, PNG or WebP · up to 10 MB · attached when you save this question</small></label>{inlineImagePreview&&<div><img src={inlineImagePreview} alt="Selected question diagram preview" style={{maxWidth:'100%',maxHeight:300,objectFit:'contain',display:'block',margin:'12px 0'}}/><p>{inlineImage?.name}</p><button type="button" className="secondary" onClick={()=>chooseInlineQuestionImage(null)}>Remove selected image</button></div>}{editingQuestion&&<button type="button" className="secondary" onClick={()=>openMedia(editingQuestion)}><ImagePlus size={14}/> Manage existing images</button>}</div>}
   <div className="options-heading"><b>Answer options</b><small>Enter each answer and tick the checkbox beside the one correct answer. Only one can be selected.</small></div>
   <div className="author-options">{options.map((o,i)=><div className="author-option" key={o.option_key}><span className="option-key">{o.option_key}</span><input required value={o.option_text} onChange={e=>updateOption(i,'option_text',e.target.value)} placeholder={'Option '+o.option_key}/><label className="correct-choice"><input type="checkbox" checked={o.is_correct} onChange={()=>setOptions(old=>old.map((v,index)=>({...v,is_correct:index===i})))}/> Correct</label><button type="button" className="mini-reject" disabled={options.length<=2} onClick={()=>removeOption(i)}><Trash2 size={13}/> Remove</button></div>)}</div>
   <div className="button-row"><button type="button" className="secondary" disabled={options.length>=6} onClick={addOption}><Plus size={14}/> Add option</button>{!options.some(o=>o.is_correct)&&<small className="muted">Select the verified correct answer before saving.</small>}</div>
   <div className="button-row"><button type="button" className="secondary" onClick={()=>checkQuestionDuplicates()} disabled={duplicateBusy}>{duplicateBusy?'Checking…':'Check duplicates'}</button><button type="button" className="secondary" onClick={()=>setPreviewOpen(v=>!v)}>{previewOpen?'Hide learner preview':'Preview as learner'}</button></div>
   {duplicateMatches.length>0&&<div className="notice error"><b>Potential duplicates found</b>{duplicateMatches.map(m=><p key={m.question_id}>{m.question_code} · {m.status} · {m.match_reason}: {m.prompt}</p>)}</div>}
   {previewOpen&&<div className="surface learner-question-preview"><p className="eyebrow">LEARNER PREVIEW</p><h3>{prompt||'Your question will appear here'}</h3><div className="learner-preview-options">{options.map(o=><div key={o.option_key}><b>{o.option_key}</b><span>{o.option_text||'Answer option'}</span></div>)}</div><p className="muted">Learner view: question, optional image and answer choices only.</p></div>}
   <div className="form-actions"><button className="primary" disabled={busy||(!editingQuestion&&(!versionId||!categoryId))||options.length<2||options.length>6||options.filter(o=>o.is_correct).length!==1}>{busy?'Saving question…':editingQuestion?'Save question changes':'Save question'}</button><button type="button" className="secondary" onClick={()=>{setShowQuestion(false);setEditingQuestion(null)}}>Cancel</button></div>
  </form>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">QUESTION LIBRARY</p><h2>Questions</h2></div><span className="tag">{questions.length} records</span></div>
   <div className="question-filters"><input value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Search reference or question text…"/><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{['draft','review','approved','rejected'].map(x=><option key={x} value={x}>{x}</option>)}</select><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
   {selectedQuestions.length>0&&<div className="button-row"><span>{selectedQuestions.length} selected</span><button type="button" className="mini-approve" disabled={busy} onClick={()=>reviewSelectedQuestions(true)}>Approve selected</button><button type="button" className="mini-reject" disabled={busy} onClick={()=>reviewSelectedQuestions(false)}>Reject selected</button><button type="button" className="secondary" onClick={()=>setSelectedQuestions([])}>Clear</button></div>}
   {questions.length===0?<div className="empty-state"><div className="empty-icon"><Library size={22}/></div><h3>Question bank is empty</h3><p>Create categories and a draft content version, then begin authoring.</p></div>:<div className="table-wrap"><table><thead><tr><th>Reference / question</th><th>Category</th><th>Version</th><th>Status</th><th>Media</th><th>Preview / Review</th></tr></thead><tbody>{questions.filter(q=>(statusFilter==='all'||q.status===statusFilter)&&(categoryFilter==='all'||q.category_id===categoryFilter)&&((q.question_code||'').toLowerCase().includes(searchText.toLowerCase())||(q.prompt||'').toLowerCase().includes(searchText.toLowerCase()))).map(q=><tr key={q.id}><td>{['draft','review'].includes(q.status)&&<input type="checkbox" checked={selectedQuestions.includes(q.id)} onChange={e=>setSelectedQuestions(old=>e.target.checked?[...old,q.id]:old.filter(id=>id!==q.id))}/>} <b>{q.question_code}</b><div className="question-preview">{q.prompt}</div></td><td>{q.content_categories?.name||'—'}</td><td>{q.content_versions?.title||'—'}</td><td><span className={'tag '+(q.status==='approved'?'green':'')}>{q.status}</span></td><td><button className="mini-approve" onClick={()=>{setActiveBankTab("images");openMedia(q)}}><ImagePlus size={13}/> Images ({q.question_media?.length||0})</button></td><td>{<button type="button" className="mini-approve" onClick={()=>previewSavedQuestion(q)}>Preview</button>}{['draft','review','rejected'].includes(q.status)&&<button type="button" className="mini-approve" onClick={()=>startEditQuestion(q)}>Edit</button>}{q.status==='draft'||q.status==='review'?<div className="button-row"><button className="mini-approve" disabled={busy} onClick={()=>reviewQuestion(q.id,true)}>Approve</button><button className="mini-reject" disabled={busy} onClick={()=>reviewQuestion(q.id,false)}>Reject</button></div>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>}
  </section>
  {activeBankTab==="library"&&hasMoreQuestions&&<div className="button-row"><button type="button" className="secondary" disabled={questionsLoadingMore} onClick={loadMoreQuestions}>{questionsLoadingMore?'Loading…':'Load 50 more questions'}</button><small className="muted">Showing {questions.length} questions so far.</small></div>}
  {(mediaQuestion||activeBankTab==="images")&&<div className="media-modal-backdrop" onClick={()=>setMediaQuestion(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">QUESTION MEDIA</p><h2>{mediaQuestion?("Images for "+mediaQuestion.question_code):"Images & Diagrams"}</h2><p className="muted">{mediaQuestion?.prompt||"Choose a question from the library to attach road signs, vehicle-control diagrams and other visual aids."}</p></div><button className="icon-button" onClick={()=>setMediaQuestion(null)}><X size={18}/></button></div>
  {mediaQuestion&&<form className="media-upload-form" onSubmit={uploadImage}><label className="upload-drop"><UploadCloud size={22}/><b>{imageFiles.length?imageFiles.length+' image(s) selected':imageFile?imageFile.name:'Choose image(s) from your computer'}</b><small>JPG, PNG or WebP · Maximum 10 MB each · select multiple files</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{const files=Array.from(e.target.files||[]);setImageFiles(files);setImageFile(files[0]||null)}}/></label><label>Attach image to<select value={mediaOptionId} onChange={e=>setMediaOptionId(e.target.value)}><option value="">Whole question</option>{mediaOptions.map(option=><option key={option.id} value={option.id}>Option {option.option_key} — {option.option_text}</option>)}</select></label><label>Alternative text (optional; defaults to each filename)<input value={imageAlt} onChange={e=>setImageAlt(e.target.value)} placeholder="Describe the road sign or diagram for accessibility"/></label><label>Caption (optional)<input value={imageCaption} onChange={e=>setImageCaption(e.target.value)} placeholder="e.g. Stop sign at a controlled intersection"/></label><div className="form-grid"><label>Display width (%)<input type="number" min="10" max="100" step="5" value={imageWidth} onChange={e=>setImageWidth(Math.max(10,Math.min(100,Number(e.target.value)||100)))}/><small>Responsive width within learner view</small></label><label>Display height (px, optional)<input type="number" min="80" max="1200" step="10" value={imageHeight} onChange={e=>setImageHeight(e.target.value)}/><small>Leave blank to preserve natural image ratio</small></label></div><button className="primary" disabled={mediaBusy||(!imageFile&&!imageFiles.length)}>{mediaBusy?'Uploading…':'Upload and attach image(s)'}</button></form>}
   {pendingMediaCleanup.length>0&&<div className="notice error"><b>{pendingMediaCleanup.length} removed-option image(s) awaiting Storage cleanup.</b><p>These objects are detached from the question. The server retains their paths until Storage confirms deletion.</p><button type="button" className="secondary" disabled={mediaBusy} onClick={retryRemovedOptionMediaCleanup}>Retry Storage cleanup</button></div>}
   <div className="attached-media"><h3>Attached images</h3>{!mediaQuestion?<p className="muted">Open a question from Question Library and choose Images to manage its diagrams.</p>:mediaBusy&&media.length===0?<p className="muted">Loading images…</p>:media.length===0?<p className="muted">No images attached yet.</p>:media.map(item=><div className="attached-media-row" key={item.id}>{item.previewUrl?<img src={item.previewUrl} alt={item.alt_text||''} style={{width:(item.display_width||100)+'%',maxWidth:'100%',height:item.display_height?item.display_height+'px':'auto',objectFit:'contain'}} onError={()=>setMedia(old=>old.map(row=>row.id===item.id?{...row,previewUrl:'',previewError:'Browser failed to load the signed image URL. Check Storage bucket access and image file.'}:row))}/>:<div className="media-no-preview"><ImagePlus size={20}/><small>{item.previewError||'Preview unavailable — image file or storage access failed.'}</small></div>}<div><b>{item.caption||item.alt_text||'Question image'}</b><small>{item.option_id?'Option '+(mediaOptions.find(o=>o.id===item.option_id)?.option_key||'?')+' · ':''}{item.alt_text}</small></div><button className="mini-reject" onClick={()=>deleteMedia(item)} disabled={mediaBusy}><Trash2 size={14}/> Remove</button></div>)}</div>
  </section></div>}
 </>}
 </div>;
}
