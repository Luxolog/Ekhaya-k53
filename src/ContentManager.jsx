import React,{useEffect,useState} from 'react';
import TestPaperImport from './TestPaperImport';
import {processPendingOptionMediaCleanup} from './k53OptionMediaCleanup';
import {BookOpen,FilePlus2,ImagePlus,Library,Plus,ShieldCheck,Sparkles,Trash2,UploadCloud,X} from 'lucide-react';

const blankOptions=()=>[{option_key:'A',option_text:'',is_correct:false},{option_key:'B',option_text:'',is_correct:false},{option_key:'C',option_text:'',is_correct:false}];
const IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
const MAX_IMAGE_BYTES=10*1024*1024;

export default function ContentManager({client}) {
 const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState([]);
 const [showCategory,setShowCategory]=useState(false),[showQuestion,setShowQuestion]=useState(false);
 const [categoryCode,setCategoryCode]=useState(''),[categoryName,setCategoryName]=useState('');
 const [versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState('');
 const [questionCode,setQuestionCode]=useState(''),[prompt,setPrompt]=useState(''),[explanation,setExplanation]=useState('');
 const [hasImage,setHasImage]=useState(false);
 const [options,setOptions]=useState(blankOptions),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [aiTopic,setAiTopic]=useState(''),[aiInstruction,setAiInstruction]=useState(''),[aiBusy,setAiBusy]=useState(false),[aiNote,setAiNote]=useState('');
 const [batchCount,setBatchCount]=useState(5),[batchDrafts,setBatchDrafts]=useState([]),[batchProgress,setBatchProgress]=useState('');
 const [showImport,setShowImport]=useState(false),[showTestImport,setShowTestImport]=useState(false),[importRows,setImportRows]=useState([]),[importFileName,setImportFileName]=useState(''),[importBusy,setImportBusy]=useState(false),[importReport,setImportReport]=useState('');
 const [mediaQuestion,setMediaQuestion]=useState(null),[media,setMedia]=useState([]),[mediaOptions,setMediaOptions]=useState([]),[mediaOptionId,setMediaOptionId]=useState(''),[mediaBusy,setMediaBusy]=useState(false),[pendingMediaCleanup,setPendingMediaCleanup]=useState([]);
 const [imageFile,setImageFile]=useState(null),[imageFiles,setImageFiles]=useState([]),[imageAlt,setImageAlt]=useState(''),[imageCaption,setImageCaption]=useState(''),[imageWidth,setImageWidth]=useState(100),[imageHeight,setImageHeight]=useState('');
 const [searchText,setSearchText]=useState(''),[statusFilter,setStatusFilter]=useState('all'),[categoryFilter,setCategoryFilter]=useState('all'),[selectedQuestions,setSelectedQuestions]=useState([]),[editingQuestion,setEditingQuestion]=useState(null);
 const [importHistory,setImportHistory]=useState([]),[categoryStats,setCategoryStats]=useState([]);
 const [manuals,setManuals]=useState([]),[manualTitle,setManualTitle]=useState('Ekhaya K53 Study Manual'),[manualCode,setManualCode]=useState('EKHAYA-K53-CORE'),[manualDescription,setManualDescription]=useState('Central study notes aligned to Essential Knowledge, Rules of the Road, Road Signs & Markings, Vehicle Controls and test preparation.'),[manualRights,setManualRights]=useState('original'),[manualStatus,setManualStatus]=useState('draft'),[manualVersion,setManualVersion]=useState('1'),[chapterManual,setChapterManual]=useState(''),[chapterCode,setChapterCode]=useState(''),[chapterTitle,setChapterTitle]=useState(''),[chapterSummary,setChapterSummary]=useState(''),[chapterTopic,setChapterTopic]=useState(''),[chapterBody,setChapterBody]=useState(''),[chapterOrder,setChapterOrder]=useState('0'),[manualBusy,setManualBusy]=useState(false),[manualChapters,setManualChapters]=useState([]);
 const [hasMoreQuestions,setHasMoreQuestions]=useState(false),[questionsLoadingMore,setQuestionsLoadingMore]=useState(false);
 const [previewOpen,setPreviewOpen]=useState(false),[duplicateMatches,setDuplicateMatches]=useState([]),[duplicateBusy,setDuplicateBusy]=useState(false);

 async function fetchQuestionRows(from,to){
  const base=await client.from('questions').select('id,content_version_id,category_id,question_code,prompt,status,explanation,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to);
  if(base.error)return {data:null,error:base.error};
  const rows=base.data||[];if(!rows.length)return {data:[],error:null};
  const ids=rows.map(q=>q.id),categoryIds=[...new Set(rows.map(q=>q.category_id).filter(Boolean))],versionIds=[...new Set(rows.map(q=>q.content_version_id).filter(Boolean))];
  const [optionsResult,mediaResult,categoriesResult,versionsResult]=await Promise.all([
   client.from('question_options').select('id,question_id,option_key,option_text,display_order').in('question_id',ids).order('display_order'),
   client.from('question_media').select('id,question_id,storage_path,alt_text,caption,media_type,display_order,option_id').in('question_id',ids).order('display_order'),
   categoryIds.length?client.from('content_categories').select('id,name').in('id',categoryIds):Promise.resolve({data:[],error:null}),
   versionIds.length?client.from('content_versions').select('id,title').in('id',versionIds):Promise.resolve({data:[],error:null})
  ]);
  const relatedError=optionsResult.error||mediaResult.error||categoriesResult.error||versionsResult.error;
  if(relatedError)return {data:null,error:relatedError};
  const optionsByQuestion={},mediaByQuestion={};
  (optionsResult.data||[]).forEach(o=>{(optionsByQuestion[o.question_id]||(optionsByQuestion[o.question_id]=[])).push(o)});
  (mediaResult.data||[]).forEach(m=>{(mediaByQuestion[m.question_id]||(mediaByQuestion[m.question_id]=[])).push(m)});
  const categoryById=Object.fromEntries((categoriesResult.data||[]).map(c=>[c.id,c]));
  const versionById=Object.fromEntries((versionsResult.data||[]).map(v=>[v.id,v]));
  return {data:rows.map(q=>({...q,content_categories:categoryById[q.category_id]||null,content_versions:versionById[q.content_version_id]||null,question_options:optionsByQuestion[q.id]||[],question_media:mediaByQuestion[q.id]||[]})),error:null};
 }
 async function load(){
  setError('');
  const [c,v,q,h]=await Promise.all([
   client.from('content_categories').select('id,code,name,is_active').order('name'),
   client.from('content_versions').select('id,version_code,title,status').order('created_at',{ascending:false}),
   fetchQuestionRows(0,99),
   client.from('k53_question_import_batches').select('id,file_name,total_rows,valid_rows,imported_rows,failed_rows,failures,created_at').order('created_at',{ascending:false}).limit(20)
  ]);
  if(c.error||v.error||q.error)setError(c.error?.message||v.error?.message||q.error?.message);
  setCategories(c.data||[]);setVersions(v.data||[]);setQuestions(q.data||[]);setHasMoreQuestions((q.data||[]).length===100);setImportHistory(h.data||[]);
  // Avoid firing four count queries for every category at once. Surface count errors
  // explicitly: failed counts must not masquerade as a real zero-question bank.
  const stats=[];const statuses=['draft','review','approved','rejected'];
  for(const cat of (c.data||[])){const counts=[];for(const status of statuses){const result=await client.from('questions').select('id',{count:'exact',head:true}).eq('category_id',cat.id).eq('status',status);counts.push(result);}const countError=counts.find(item=>item.error);if(countError){setError('Question Bank counts unavailable for '+cat.name+': '+countError.error.message);stats.push({id:cat.id,name:cat.name,draft:null,review:null,approved:null,rejected:null,total:null,countError:countError.error.message});continue;}stats.push({id:cat.id,name:cat.name,draft:counts[0].count??0,review:counts[1].count??0,approved:counts[2].count??0,rejected:counts[3].count??0,total:counts.reduce((sum,item)=>sum+(item.count??0),0)});}setCategoryStats(stats);
  if(!versionId&&v.data?.length)setVersionId(v.data.find(x=>x.status==='draft'||x.status==='review')?.id||'');
  const {data:manualRows,error:manualError}=await client.from('study_manuals').select('id,code,title,description,status,version,rights_status,audience_codes').order('created_at',{ascending:false});if(manualError)setError(manualError.message);setManuals(manualRows||[]);if(!chapterManual&&manualRows?.length)setChapterManual(manualRows[0].id);
  if(!categoryId&&c.data?.length)setCategoryId(c.data[0].id);
 }
 useEffect(()=>{load()},[]);
 useEffect(()=>{if(!chapterManual){setManualChapters([]);return;}client.from('study_manual_chapters').select('id,chapter_code,title,summary,topic_code,display_order,status').eq('manual_id',chapterManual).order('display_order').then(({data,error})=>{if(error)setError(error.message);setManualChapters(data||[])});},[chapterManual]);

 async function saveManual(e){
  e.preventDefault();setManualBusy(true);setError('');setNotice('');
  const payload={code:manualCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),title:manualTitle.trim(),description:manualDescription.trim()||null,rights_status:manualRights,status:manualStatus,version:Number(manualVersion),audience_codes:['1','2','3'],updated_at:new Date().toISOString(),published_at:manualStatus==='published'?new Date().toISOString():null};
  try{const {error}=await client.from('study_manuals').upsert(payload,{onConflict:'code'});if(error)throw error;setNotice('Manual metadata saved.');await load()}catch(e){setError(e.message||'Manual could not be be saved')}finally{setManualBusy(false)}
 }
 async function saveChapter(e){
  e.preventDefault();setManualBusy(true);setError('');setNotice('');
  try{const {error}=await client.from('study_manual_chapters').upsert({manual_id:chapterManual,chapter_code:chapterCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),title:chapterTitle.trim(),summary:chapterSummary.trim()||null,topic_code:chapterTopic.trim()||null,body_markdown:chapterBody,display_order:Number(chapterOrder),status:'draft',updated_at:new Date().toISOString()},{onConflict:'manual_id,chapter_code'});if(error)throw error;setNotice('Chapter saved as draft.');setChapterCode('');setChapterTitle('');setChapterSummary('');setChapterTopic('');setChapterBody('');await load()}catch(e){setError(e.message||'Chapter could not be saved')}finally{setManualBusy(false)}
 }
 async function changeChapterStatus(ch,status){setManualBusy(true);setError('');try{const {error}=await client.from('study_manual_chapters').update({status,updated_at:new Date().toISOString()}).eq('id',ch.id);if(error)throw error;setNotice('Chapter status updated.');const {data}=await client.from('study_manual_chapters').select('id,chapter_code,title,summary,topic_code,display_order,status').eq('manual_id',chapterManual).order('display_order');setManualChapters(data||[])}catch(e){setError(e.message||'Status change failed')}finally{setManualBusy(false)}}

 async function loadMoreQuestions(){
  if(!hasMoreQuestions||questionsLoadingMore)return;
  setQuestionsLoadingMore(true);
  const start=questions.length;
  const {data,error}=await fetchQuestionRows(start,start+99);
  if(error)setError(error.message);
  else{setQuestions(old=>[...old,...(data||[])]);setHasMoreQuestions((data||[]).length===100);}
  setQuestionsLoadingMore(false);
 }
 function parseCsv(text){
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){const ch=text[i],next=text[i+1];
   if(ch==='"'&&quoted&&next==='"'){field+='"';i++}
   else if(ch==='"'){quoted=!quoted}
   else if(ch===','&&!quoted){row.push(field);field=''}
   else if((ch==='\
'||ch==='\\r')&&!quoted){if(ch==='\\r'&&next==='\
')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field=''}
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
 async function checkQuestionDuplicates(questionPrompt=prompt,code=questionCode,excludeId=editingQuestion?.id||null){
  if(!questionPrompt.trim()&&!code.trim())return [];
  setDuplicateBusy(true);
  try{
   const result=await Promise.race([
    client.rpc('k53_admin_find_question_duplicates',{p_prompt:questionPrompt.trim(),p_question_code:code.trim(),p_exclude_question_id:excludeId}),
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('Duplicate check timed out after 15 seconds. Supabase did not respond; retry or inspect database/RPC logs.')),15000))
   ]);
   if(result.error)throw result.error;
   setDuplicateMatches(result.data||[]);
   return result.data||[];
  }catch(e){setError(e?.message||'Question duplicate check failed.');throw e;}
  finally{setDuplicateBusy(false);}
 }
 async function addQuestion(e){
  e.preventDefault();if(busy)return;setBusy(true);setError('');setNotice('');
  try{
   const duplicates=await checkQuestionDuplicates();
   if(duplicates.length){setError('Possible duplicate found. Review the matches before saving.');return;}
   const payload={p_content_version_id:versionId,p_category_id:categoryId,p_question_code:questionCode.trim(),p_prompt:prompt.trim(),p_explanation:explanation.trim(),p_options:options.map(o=>({...o,option_text:o.option_text.trim()}))};
   const result=await Promise.race([
    client.rpc('k53_admin_create_question',payload),
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('Question save timed out after 20 seconds. Check Supabase logs and Question Bank before retrying to avoid duplicate creation.')),20000))
   ]);
   if(result.error)throw result.error;
   const createdQuestionId=result.data;
   const savedCode=questionCode.trim(),savedPrompt=prompt.trim(),savedHasImage=hasImage;
   setNotice(savedHasImage?'Question saved as draft. Add its illustration below.':'Question saved as draft.');
   setQuestionCode('');setPrompt('');setExplanation('');setOptions(blankOptions());setHasImage(false);setAiTopic('');setAiInstruction('');setAiNote('');setShowQuestion(false);
   await load();
   if(savedHasImage&&createdQuestionId)await openMedia({id:createdQuestionId,question_code:savedCode,prompt:savedPrompt,question_media:[]});
  }catch(e){setError(e?.message||'Question could not be saved.');}
  finally{setBusy(false);}
 }
 async function startEditQuestion(q){
  const rows=(q.question_options||[]).slice().sort((a,b)=>a.option_key.localeCompare(b.option_key));
  if(rows.length<2||rows.length>6){setError('This question does not have 2–6 editable options.');return}
  setEditingQuestion(q);setShowQuestion(true);setQuestionCode(q.question_code||'');setPrompt(q.prompt||'');setExplanation(q.explanation||'');setHasImage((q.question_media||[]).length>0);
  setOptions(rows.map(o=>({option_key:o.option_key,option_text:o.option_text,is_correct:false})));
  const {data,error}=await client.rpc('k53_admin_get_question_answer_key',{p_question_id:q.id});
  if(error&&!error.message?.includes('No verified correct answer'))setError(error.message);
  setOptions(old=>old.map(o=>({...o,is_correct:o.option_key===data})));
 }
 async function saveEditedQuestion(e){
  e.preventDefault();if(!editingQuestion)return;setBusy(true);setError('');setNotice('');
  const duplicates=await checkQuestionDuplicates(prompt,questionCode,editingQuestion.id);
  if(duplicates.length){setBusy(false);setError('Possible duplicate found. Review the matches before saving changes.');return;}
  const desiredOptions=options.map(o=>({...o,option_text:o.option_text.trim()}));
  const {error}=await client.rpc('k53_admin_update_question',{p_question_id:editingQuestion.id,p_question_code:questionCode.trim(),p_prompt:prompt.trim(),p_explanation:explanation.trim(),p_options:desiredOptions});
  if(error)setError(error.message);else{
   const cleanup=await processPendingOptionMediaCleanup(client,editingQuestion.id);
   if(cleanup.failed.length){
    const pending=await client.rpc('k53_admin_list_pending_option_media_cleanup',{p_question_id:editingQuestion.id});
    setPendingMediaCleanup(pending.data||[]);
    setError('Question updated, but '+cleanup.failed.length+' removed-option image(s) could not be deleted from Storage. The server-side cleanup queue retains them for retry from the Images panel.');
   } else if(cleanup.deleted.length)setNotice('Question updated. '+cleanup.deleted.length+' removed-option image(s) deleted from Storage.');
   else setNotice('Question updated and returned to draft for a fresh review.');
   setEditingQuestion(null);setShowQuestion(false);await load();
  }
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
   const {data:signed}=await client.storage.from('k53-content').createSignedUrl(item.storage_path,3600);
   return {...item,previewUrl:signed?.signedUrl||null};
  }));
  setMedia(rows);setMediaBusy(false);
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
   const inserted=await client.from('question_media').insert({question_id:mediaQuestion.id,storage_path:path,alt_text:imageAlt.trim()||fallbackAlt||'Question illustration',caption:imageCaption.trim()||null,media_type:'image',display_order:nextOrder++,option_id:mediaOptionId||null,display_width:Number(imageWidth)||100,display_height:imageHeight?Number(imageHeight):null}).select('id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height').single();
   if(inserted.error){await client.storage.from('k53-content').remove([path]);setError(file.name+': '+inserted.error.message);break}
   const {data:signed}=await client.storage.from('k53-content').createSignedUrl(path,3600);
   added.push({...inserted.data,previewUrl:signed?.signedUrl||null});
  }
  if(added.length){setMedia(old=>[...old,...added]);setNotice(added.length+' image(s) uploaded and attached.');await load()}
  setImageFile(null);setImageFiles([]);setImageAlt('');setImageWidth(100);setImageHeight('');e.target.reset?.();setMediaBusy(false);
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
  <div className="page-title"><div><p className="eyebrow">CENTRAL CONTENT</p><h1>Question bank</h1><p className="muted">Write questions yourself, use OpenAI for a first draft, and attach your own diagrams and road-sign images.</p></div><div className="button-row"><button className="secondary" onClick={()=>setShowCategory(!showCategory)}><Plus size={16}/> Category</button><button className="secondary" onClick={()=>setShowTestImport(!showTestImport)}><UploadCloud size={16}/> Upload document / Test</button><button className="primary" onClick={()=>setShowQuestion(!showQuestion)}><FilePlus2 size={16}/> Add question</button></div></div>
  <div className="mini-stats"><div><b>{categories.length}</b><span>Categories</span></div><div><b>{questions.length}</b><span>Questions shown</span></div><div><b>{versions.length}</b><span>Content versions</span></div></div>
  {error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}
  
  {showTestImport&&<TestPaperImport client={client} categories={categories} versions={versions} onImported={load} onClose={()=>setShowTestImport(false)}/>}
  {showImport&&<section className="surface csv-import-panel"><div className="section-heading"><div><p className="eyebrow">BULK QUESTION INTAKE</p><h2>Import question bank CSV</h2><p className="muted">Upload a CSV, validate every row and import approved-format content as drafts only.</p></div><button className="secondary" onClick={()=>{setShowImport(false);setImportRows([]);setImportReport('')}}>Close</button></div>
   <div className="csv-format-note"><b>Required columns</b><code>question_code,prompt,option_a,option_b</code><small>Use option_c through option_f only when the source has them. correct_option is optional (A–F); quote CSV fields containing commas or line breaks.</small></div>
   <p className="muted">Required columns: question_code, prompt, option_a, option_b. Add option_c through option_f only when present. Optional columns: explanation, correct_option, source_reference, source_page. Leave correct_option blank when the source does not clearly identify the answer; the question will remain a draft without an answer key.</p>
   <label className="csv-file-picker">Choose CSV file<input type="file" accept=".csv,text/csv" onChange={e=>{const file=e.target.files?.[0];if(file)readImportFile(file)}}/></label>
   {importFileName&&<p className="muted">File: {importFileName}</p>}
   <div className="csv-preview-summary"><span>{importRows.length} rows detected</span><span>{importRows.filter(r=>!r._errors.length).length} valid</span><span>{importRows.filter(r=>r._errors.length).length} with errors</span></div>
   {importRows.length>0&&<div className="table-wrap csv-preview-table"><table><thead><tr><th>CSV row</th><th>Reference</th><th>Question</th><th>Answer key</th><th>Validation</th></tr></thead><tbody>{importRows.slice(0,100).map(r=><tr key={r._row}><td>{r._row}</td><td>{r.question_code||'—'}</td><td>{r.prompt||'—'}</td><td>{r._needsAnswerReview?<span className="tag amber">Not supplied</span>:r._correct_option_key}</td><td>{r._errors.length?<span className="tag amber">{r._errors.join('; ')}</span>:r._needsAnswerReview?<span className="tag amber">Answer review required</span>:<span className="tag green">Valid</span>}</td></tr>)}</tbody></table></div>}
   {importRows.length>100&&<small>Showing first 100 of {importRows.length} rows. All valid rows will be checked before import.</small>}
   {importReport&&<div className="notice success">{importReport}</div>}{importRows.some(r=>r._errors.length)>0&&<button type="button" className="secondary" onClick={downloadFailedRows}>Download failed rows CSV ({importRows.filter(r=>r._errors.length).length})</button>}
   <button className="primary" disabled={importBusy||!importRows.some(r=>!r._errors.length)||!versionId||!categoryId} onClick={importQuestions}>{importBusy?'Importing…':'Import valid rows as drafts'}</button>
  </section>}
  {showCategory&&<form className="surface form-grid" onSubmit={addCategory}><div className="form-heading"><h2>Create category</h2><span className="tag">Content taxonomy</span></div><label>Category code<input required value={categoryCode} onChange={e=>setCategoryCode(e.target.value)} placeholder="ROAD_SIGNS"/></label><label>Category name<input required value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="Road signs"/></label><div className="form-actions"><button className="primary" disabled={busy}>Save category</button><button type="button" className="secondary" onClick={()=>setShowCategory(false)}>Cancel</button></div></form>}
  {(showQuestion||editingQuestion)&&<form className="surface question-form" onSubmit={editingQuestion?saveEditedQuestion:addQuestion}>
   <div className="section-heading"><div><p className="eyebrow">QUESTION AUTHORING</p><h2>{editingQuestion?'Edit K53 question':'New K53 question'}</h2></div><span className="tag amber">{editingQuestion?'Will return to draft':'Saved as draft'}</span></div>
   <section className="ai-draft-panel"><div className="ai-panel-title"><span className="ai-icon"><Sparkles size={17}/></span><div><b>Draft with OpenAI</b><small>Generate a starting point, then verify it yourself.</small></div></div><label>Topic<input value={aiTopic} onChange={e=>setAiTopic(e.target.value)} placeholder="e.g. Meaning of a stop sign at an intersection"/></label><label>Extra instructions<textarea rows="2" value={aiInstruction} onChange={e=>setAiInstruction(e.target.value)} placeholder="e.g. Make it scenario-based and suitable for a learner preparing for a light motor vehicle test."/></label><div className="button-row"><button type="button" className="secondary" disabled={aiBusy||!categoryId} onClick={generateWithAI}>{aiBusy?'Generating…':<><Sparkles size={15}/> Generate one draft</>}</button><label className="batch-count-label">Batch size<input type="number" min="1" max="10" value={batchCount} onChange={e=>setBatchCount(e.target.value)}/></label><button type="button" className="primary" disabled={aiBusy||!categoryId} onClick={generateBatch}>{aiBusy?(batchProgress||'Generating…'):<><Sparkles size={15}/> Generate batch</>}</button></div>{batchDrafts.length>0&&<div className="batch-draft-list"><div className="options-heading"><b>Generated draft queue</b><small>{batchDrafts.length} waiting for review · each draft must be loaded, checked and saved separately</small></div>{batchDrafts.map((d,i)=><div className="batch-draft-item" key={d.batchId}><div><b>Draft {i+1}</b><p>{d.prompt}</p></div><button type="button" className="mini-approve" onClick={()=>loadBatchDraft(d)}>Load into editor</button></div>)}</div>}{aiNote&&<p className="ai-review-note"><ShieldCheck size={14}/>{aiNote}</p>}</section>
   <div className="form-grid">{!editingQuestion&&<><label>Content version<select required value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Choose a draft version</option>{versions.filter(v=>['draft','review'].includes(v.status)).map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label><label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></>}<label>Question reference<input required value={questionCode} onChange={e=>setQuestionCode(e.target.value)} placeholder="RS-001"/></label><label className="span-two">Question text<textarea required rows="3" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Enter the question exactly as it should appear to learners."/></label><label className="span-two">Explanation<textarea rows="2" value={explanation} onChange={e=>setExplanation(e.target.value)} placeholder="Explain why the correct answer is correct."/></label></div>
   <div className="form-grid"><label className="correct-choice"><input type="checkbox" checked={hasImage} onChange={e=>setHasImage(e.target.checked)}/> This question has an image</label></div>
   {hasImage&&<div className="notice">{editingQuestion?'This question is marked as image-based. Add or manage its illustration here.':'Image required for this question. Save the question first; the image attachment panel will open immediately so you can choose the picture from your computer.'}{editingQuestion&&<button type="button" className="mini-approve" onClick={()=>openMedia(editingQuestion)}><ImagePlus size={14}/> Add / manage image</button>}</div>}
   <div className="options-heading"><b>Answer options</b><small>Enter each answer and tick the checkbox beside the one correct answer. Only one can be selected.</small></div>
   <div className="author-options">{options.map((o,i)=><div className="author-option" key={o.option_key}><span className="option-key">{o.option_key}</span><input required value={o.option_text} onChange={e=>updateOption(i,'option_text',e.target.value)} placeholder={'Option '+o.option_key}/><label className="correct-choice"><input type="checkbox" checked={o.is_correct} onChange={()=>setOptions(old=>old.map((v,index)=>({...v,is_correct:index===i})))}/> Correct</label><button type="button" className="mini-reject" disabled={options.length<=2} onClick={()=>removeOption(i)}><Trash2 size={13}/> Remove</button></div>)}</div>
   <div className="button-row"><button type="button" className="secondary" disabled={options.length>=6} onClick={addOption}><Plus size={14}/> Add option</button>{!options.some(o=>o.is_correct)&&<small className="muted">Select the verified correct answer before saving.</small>}</div>
   <div className="button-row"><button type="button" className="secondary" onClick={()=>checkQuestionDuplicates()} disabled={duplicateBusy}>{duplicateBusy?'Checking…':'Check duplicates'}</button><button type="button" className="secondary" onClick={()=>setPreviewOpen(v=>!v)}>{previewOpen?'Hide learner preview':'Preview as learner'}</button></div>
   {duplicateMatches.length>0&&<div className="notice error"><b>Potential duplicates found</b>{duplicateMatches.map(m=><p key={m.question_id}>{m.question_code} · {m.status} · {m.match_reason}: {m.prompt}</p>)}</div>}
   {previewOpen&&<div className="surface learner-question-preview"><p className="eyebrow">LEARNER PREVIEW</p><h3>{prompt||'Your question will appear here'}</h3><div className="learner-preview-options">{options.map(o=><div key={o.option_key}><b>{o.option_key}</b><span>{o.option_text||'Answer option'}</span></div>)}</div><p className="muted">Explanation is hidden during the question and shown only during review.</p><details><summary>Admin review details</summary><p>{explanation||'No explanation entered.'}</p><p>Correct answer: {options.find(o=>o.is_correct)?.option_key||'Not selected'}</p></details></div>}
   <div className="form-actions"><button className="primary" disabled={busy||(!editingQuestion&&(!versionId||!categoryId))||options.length<2||options.length>6||options.filter(o=>o.is_correct).length!==1}>{busy?'Saving…':editingQuestion?'Save changes as draft':'Save question as draft'}</button><button type="button" className="secondary" onClick={()=>{setShowQuestion(false);setEditingQuestion(null)}}>Cancel</button></div>
  </form>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">AUTHORING QUEUE</p><h2>Questions</h2></div><span className="tag">{questions.length} records</span></div>
   <div className="question-filters"><input value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Search reference or question text…"/><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{['draft','review','approved','rejected'].map(x=><option key={x} value={x}>{x}</option>)}</select><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
   {selectedQuestions.length>0&&<div className="button-row"><span>{selectedQuestions.length} selected</span><button type="button" className="mini-approve" disabled={busy} onClick={()=>reviewSelectedQuestions(true)}>Approve selected</button><button type="button" className="mini-reject" disabled={busy} onClick={()=>reviewSelectedQuestions(false)}>Reject selected</button><button type="button" className="secondary" onClick={()=>setSelectedQuestions([])}>Clear</button></div>}
   {questions.length===0?<div className="empty-state"><div className="empty-icon"><Library size={22}/></div><h3>Question bank is empty</h3><p>Create categories and a draft content version, then begin authoring.</p></div>:<div className="table-wrap"><table><thead><tr><th>Reference / question</th><th>Category</th><th>Version</th><th>Status</th><th>Media</th><th>Review</th></tr></thead><tbody>{questions.filter(q=>(statusFilter==='all'||q.status===statusFilter)&&(categoryFilter==='all'||q.category_id===categoryFilter)&&((q.question_code||'').toLowerCase().includes(searchText.toLowerCase())||(q.prompt||'').toLowerCase().includes(searchText.toLowerCase()))).map(q=><tr key={q.id}><td>{['draft','review'].includes(q.status)&&<input type="checkbox" checked={selectedQuestions.includes(q.id)} onChange={e=>setSelectedQuestions(old=>e.target.checked?[...old,q.id]:old.filter(id=>id!==q.id))}/>} <b>{q.question_code}</b><div className="question-preview">{q.prompt}</div></td><td>{q.content_categories?.name||'—'}</td><td>{q.content_versions?.title||'—'}</td><td><span className={'tag '+(q.status==='approved'?'green':'')}>{q.status}</span></td><td><button className="mini-approve" onClick={()=>openMedia(q)}><ImagePlus size={13}/> Images ({q.question_media?.length||0})</button></td><td>{['draft','review','rejected','approved'].includes(q.status)&&<button type="button" className="mini-approve" onClick={()=>startEditQuestion(q)}>Edit</button>}{q.status==='draft'||q.status==='review'?<div className="button-row"><button className="mini-approve" disabled={busy} onClick={()=>reviewQuestion(q.id,true)}>Approve</button><button className="mini-reject" disabled={busy} onClick={()=>reviewQuestion(q.id,false)}>Reject</button></div>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>}
  </section>
  {hasMoreQuestions&&<div className="button-row"><button type="button" className="secondary" disabled={questionsLoadingMore} onClick={loadMoreQuestions}>{questionsLoadingMore?'Loading…':'Load 100 more questions'}</button><small className="muted">Showing {questions.length} questions so far.</small></div>}
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">CONTENT COVERAGE</p><h2>Question-bank completeness</h2><p className="muted">Counts across all question records by category.</p></div></div>
   {categoryStats.length===0?<p className="muted">No categories yet.</p>:<div className="table-wrap"><table><thead><tr><th>Category</th><th>Total</th><th>Draft</th><th>Review</th><th>Approved</th><th>Rejected</th><th>Approved coverage</th></tr></thead><tbody>{categoryStats.map(c=><tr key={c.id}><td><b>{c.name}</b></td><td>{c.total}</td><td>{c.draft}</td><td>{c.review}</td><td>{c.approved}</td><td>{c.rejected}</td><td>{c.total?Math.round(c.approved/c.total*100):0}%</td></tr>)}</tbody></table></div>}
  </section>

  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">CENTRAL STUDY LIBRARY</p><h2>Manuals & chapter authoring</h2><p className="muted">Manage shared study content centrally. Only original or licensed material can be published. Schools assign published manuals; they cannot edit the master.</p></div><span className="tag">Shared library</span></div>
   <form className="form-grid" onSubmit={saveManual}><label>Manual code<input required value={manualCode} onChange={e=>setManualCode(e.target.value)}/></label><label>Title<input required value={manualTitle} onChange={e=>setManualTitle(e.target.value)}/></label><label className="full-width">Description<textarea rows={2} value={manualDescription} onChange={e=>setManualDescription(e.target.value)}/></label><label>Rights status<select value={manualRights} onChange={e=>setManualRights(e.target.value)}><option value="original">Original Ekhaya content</option><option value="licensed">Licensed / permission cleared</option><option value="permission_pending">Permission pending</option><option value="reference_only">Reference only — cannot publish</option></select></label><label>Manual status<select value={manualStatus} onChange={e=>setManualStatus(e.target.value)}><option value="draft">Draft</option><option value="review">Review</option><option value="published">Published</option><option value="archived">Archived</option></select></label><label>Version<input type="number" min="1" step="1" value={manualVersion} onChange={e=>setManualVersion(e.target.value)}/></label><div className="form-actions"><button className="primary" disabled={manualBusy||manualRights==='permission_pending'||(manualRights==='reference_only'&&manualStatus==='published')}>{manualBusy?'Saving…':'Save manual metadata'}</button></div></form>
   <div className="list-row"><span><b>Existing manuals</b><small>{manuals.length} records</small></span><select value={chapterManual} onChange={e=>setChapterManual(e.target.value)}><option value="">Choose manual</option>{manuals.map(m=><option key={m.id} value={m.id}>{m.title} · {m.status}</option>)}</select></div>
   <form className="form-grid" onSubmit={saveChapter}><label>Chapter code<input required value={chapterCode} onChange={e=>setChapterCode(e.target.value)} placeholder="RULES-OF-ROAD"/></label><label>Chapter title<input required value={chapterTitle} onChange={e=>setChapterTitle(e.target.value)}/></label><label>Topic code<input value={chapterTopic} onChange={e=>setChapterTopic(e.target.value)} placeholder="RULES_OF_ROAD"/></label><label>Display order<input type="number" value={chapterOrder} onChange={e=>setChapterOrder(e.target.value)}/></label><label className="full-width">Summary<input value={chapterSummary} onChange={e=>setChapterSummary(e.target.value)}/></label><label className="full-width">Study chapter notes<textarea required rows={8} value={chapterBody} onChange={e=>setChapterBody(e.target.value)} placeholder="Write original study material or add verified, permission-cleared content."/></label><div className="form-actions"><button className="primary" disabled={manualBusy||!chapterManual}>{manualBusy?'Saving…':'Save chapter as draft'}</button></div></form>
   {manualChapters.length===0?<p className="muted">Select a manual to view its chapters.</p>:<div className="table-wrap"><table><thead><tr><th>Order</th><th>Chapter</th><th>Status</th><th>Review action</th></tr></thead><tbody>{manualChapters.map(ch=><tr key={ch.id}><td>{ch.display_order}</td><td><b>{ch.title}</b><small style={{display:'block'}}>{ch.chapter_code}</small></td><td><span className="tag">{ch.status}</span></td><td>{ch.status==='draft'&&<button className="mini-approve" disabled={manualBusy} onClick={()=>changeChapterStatus(ch,'review')}>Send to review</button>}{ch.status==='review'&&<button className="mini-approve" disabled={manualBusy} onClick={()=>changeChapterStatus(ch,'published')}>Publish chapter</button>}{ch.status==='published'&&<button className="mini-reject" disabled={manualBusy} onClick={()=>changeChapterStatus(ch,'archived')}>Archive</button>}</td></tr>)}</tbody></table></div>}
  </section>

  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">IMPORT AUDIT</p><h2>Recent CSV imports</h2></div><span className="tag">{importHistory.length} shown</span></div>
   {importHistory.length===0?<p className="muted">No import history recorded yet.</p>:<div className="table-wrap"><table><thead><tr><th>File</th><th>Date</th><th>Total</th><th>Imported</th><th>Failed</th><th>Failure report</th></tr></thead><tbody>{importHistory.map(batch=><tr key={batch.id}><td>{batch.file_name}</td><td>{new Date(batch.created_at).toLocaleString()}</td><td>{batch.total_rows}</td><td>{batch.imported_rows}</td><td>{batch.failed_rows}</td><td>{batch.failed_rows>0?<button type="button" className="mini-approve" onClick={()=>downloadHistoryFailures(batch)}>Download CSV</button>:'—'}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="surface table-surface"><div className="section-heading"><div><p className="eyebrow">RELEASE CONTROL</p><h2>Content versions</h2></div><span className="tag">{versions.length}</span></div>
   {versions.map(v=><div className="list-row" key={v.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{v.title}</b><small className="mono">{v.version_code}</small></span><span className="tag">{v.status}</span>{['draft','review'].includes(v.status)&&<><button type="button" className="mini-approve" onClick={()=>{setStatusFilter('review');setNotice('Review queue filtered below. Open each question to verify it, then approve or reject.');document.querySelector('.table-surface')?.scrollIntoView({behavior:'smooth',block:'start'})}}>Review</button><button className="mini-approve" disabled={busy} onClick={()=>publishVersion(v.id)}>Publish</button></>}</div>)}
   {versions.length===0&&<div className="empty-state"><BookOpen size={22}/><h3>No content versions yet</h3><p>Create a draft version from the Content Versions section.</p></div>}
  </section>
  {mediaQuestion&&<div className="media-modal-backdrop" onClick={()=>setMediaQuestion(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">QUESTION MEDIA</p><h2>Images for {mediaQuestion.question_code}</h2><p className="muted">{mediaQuestion.prompt}</p></div><button className="icon-button" onClick={()=>setMediaQuestion(null)}><X size={18}/></button></div>
   <form className="media-upload-form" onSubmit={uploadImage}><label className="upload-drop"><UploadCloud size={22}/><b>{imageFiles.length?imageFiles.length+' image(s) selected':imageFile?imageFile.name:'Choose image(s) from your computer'}</b><small>JPG, PNG or WebP · Maximum 10 MB each · select multiple files</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{const files=Array.from(e.target.files||[]);setImageFiles(files);setImageFile(files[0]||null)}}/></label><label>Attach image to<select value={mediaOptionId} onChange={e=>setMediaOptionId(e.target.value)}><option value="">Whole question</option>{mediaOptions.map(option=><option key={option.id} value={option.id}>Option {option.option_key} — {option.option_text}</option>)}</select></label><label>Alternative text (optional; defaults to each filename)<input value={imageAlt} onChange={e=>setImageAlt(e.target.value)} placeholder="Describe the road sign or diagram for accessibility"/></label><label>Caption (optional)<input value={imageCaption} onChange={e=>setImageCaption(e.target.value)} placeholder="e.g. Stop sign at a controlled intersection"/></label><div className="form-grid"><label>Display width (%)<input type="number" min="10" max="100" step="5" value={imageWidth} onChange={e=>setImageWidth(Math.max(10,Math.min(100,Number(e.target.value)||100)))}/><small>Responsive width within learner view</small></label><label>Display height (px, optional)<input type="number" min="80" max="1200" step="10" value={imageHeight} onChange={e=>setImageHeight(e.target.value)}/><small>Leave blank to preserve natural image ratio</small></label></div><button className="primary" disabled={mediaBusy||(!imageFile&&!imageFiles.length)}>{mediaBusy?'Uploading…':'Upload and attach image(s)'}</button></form>
   {pendingMediaCleanup.length>0&&<div className="notice error"><b>{pendingMediaCleanup.length} removed-option image(s) awaiting Storage cleanup.</b><p>These objects are detached from the question. The server retains their paths until Storage confirms deletion.</p><button type="button" className="secondary" disabled={mediaBusy} onClick={retryRemovedOptionMediaCleanup}>Retry Storage cleanup</button></div>}
   <div className="attached-media"><h3>Attached images</h3>{mediaBusy&&media.length===0?<p className="muted">Loading images…</p>:media.length===0?<p className="muted">No images attached yet.</p>:media.map(item=><div className="attached-media-row" key={item.id}>{item.previewUrl?<img src={item.previewUrl} alt={item.alt_text||''} style={{width:(item.display_width||100)+'%',maxWidth:'100%',height:item.display_height?item.display_height+'px':'auto',objectFit:'contain'}}/>:<div className="media-no-preview"><ImagePlus size={20}/></div>}<div><b>{item.caption||item.alt_text||'Question image'}</b><small>{item.option_id?'Option '+(mediaOptions.find(o=>o.id===item.option_id)?.option_key||'?')+' · ':''}{item.alt_text}</small></div><button className="mini-reject" onClick={()=>deleteMedia(item)} disabled={mediaBusy}><Trash2 size={14}/> Remove</button></div>)}</div>
  </section></div>}
 </div>;
}
