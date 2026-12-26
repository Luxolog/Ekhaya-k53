import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
import { ImagePlus, UploadCloud, X } from 'lucide-react';

export default function TestPaperImport({ client, categories, versions, onImported, onClose, schoolId = null }) {
  const [file, setFile] = useState(null);
  const [versionId, setVersionId] = useState(versions.find(v => v.status === 'draft')?.id || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [rows, setRows] = useState([]);
  const [title, setTitle] = useState('');
  const [importBatchCode, setImportBatchCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [sourceBody, setSourceBody] = useState(null);
  const [extractionWarnings, setExtractionWarnings] = useState([]);
  const [questionImages, setQuestionImages] = useState({});
  const [questionImageDetails, setQuestionImageDetails] = useState({});
  const [questionImagePreview, setQuestionImagePreview] = useState({});
  const [aiPrompt, setAiPrompt] = useState('Extract every question faithfully, preserve wording and options, flag unclear text, and do not guess correct answers.');

  // Props can arrive after the Question Bank's asynchronous category/version load.
  // Keep the import workflow's defaults synchronized so users aren't blocked by stale empty state.
  useEffect(() => {
    const availableDrafts = versions.filter(v => v.status === 'draft');
    if (!availableDrafts.some(v => v.id === versionId)) setVersionId(availableDrafts[0]?.id || '');
  }, [versions, versionId]);
  useEffect(() => {
    if (!categories.some(c => c.id === categoryId && c.is_active !== false)) setCategoryId(categories.find(c => c.is_active !== false)?.id || '');
  }, [categories, categoryId]);

  async function extract(selected) {
    setFile(selected || null); setRows([]); setImportBatchCode(''); setError(''); setMessage(''); setExtractionWarnings([]); setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({}); setSourceBody(null);
    if (!selected) return;
    const isPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    const isDocx = selected.name.toLowerCase().endsWith('.docx');
    if (!isPdf && !isDocx) { setError('Upload a PDF or DOCX file. Legacy .DOC files must be saved as PDF or DOCX first.'); return; }
    if (selected.size > 15 * 1024 * 1024) { setError('Maximum document size is 15 MB.'); return; }
    // Source extraction is independent of bank placement; allow upload first, then validate
    // the draft version/category when generation or persistence actually needs them.
    setBusy(true);
    try {
      const signature = new Uint8Array(await selected.slice(0, 4).arrayBuffer());
      if (isPdf && !(signature[0] === 0x25 && signature[1] === 0x50 && signature[2] === 0x44 && signature[3] === 0x46)) throw new Error('This file does not have a valid PDF signature. Please export the original document as PDF and retry.');
      if (isDocx && !(signature[0] === 0x50 && signature[1] === 0x4b && signature[2] === 0x03 && signature[3] === 0x04)) throw new Error('This file does not appear to be a valid DOCX package. Please save it as .docx and retry.');
      let body;
      if (isPdf) {
        const pdf = await pdfjsLib.getDocument({ data: await selected.arrayBuffer() }).promise;
        const pages = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map(item => item.str || '').join(' ').replace(/\\s+/g, ' ').trim();
          if (pageText) pages.push(`[PAGE ${pageNumber}] ${pageText}`);
        }
        const text = pages.join('\\n').trim();
        if (text.length < 80) throw new Error('This PDF appears to be scanned or image-only. Local text extraction found too little text. Please use a text-based PDF or add OCR separately; no paid API is called.');
        if (text.length > 90000) throw new Error('PDF extracted text exceeds the 90,000-character limit. Split the paper and upload it in parts.');
        body = { file_name: selected.name, mime_type: 'text/plain', source_text: text, category: categories.find(c => c.id === categoryId)?.name || 'K53' };
      } else {
        const arrayBuffer = await selected.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        const text = String(result.value || '').trim();
        setExtractionWarnings((result.messages || []).filter(m => m.type === 'warning').map(m => String(m.message || 'DOCX formatting could not be fully extracted.')).slice(0, 10));
        if (text.length < 80) throw new Error('Could not extract enough text from this DOCX. Check that it contains readable text.');
        if (text.length > 90000) throw new Error('DOCX text exceeds the 90,000-character limit. Split the paper and upload it in parts.');
        body = { file_name: selected.name, mime_type: 'text/plain', source_text: text, category: categories.find(c => c.id === categoryId)?.name || 'K53', regeneration_prompt: aiPrompt.trim() };
      }
      setSourceBody(body);
      setError('');
      setMessage('Source document is ready. Enter your generation instructions, then click Generate questions.');
    } catch (e) { setError(e.message || 'Unable to extract this PDF.'); }
    finally { setBusy(false); }
  }


  async function ensureImportPrerequisites() {
    let nextCategoryId = categoryId;
    let nextVersionId = versionId;
    if (!nextCategoryId || !categories.some(item => item.id === nextCategoryId && item.is_active !== false)) {
      const existing = categories.find(item => item.is_active !== false);
      if (existing) nextCategoryId = existing.id;
      else {
        // The categories prop can be stale or filtered while the database already
        // contains this default. Look up by unique code before attempting insert.
        const { data: existingDefault, error: lookupError } = await client
          .from('content_categories')
          .select('id,code,name,is_active')
          .eq('code', 'K53_GENERAL')
          .maybeSingle();
        if (lookupError) throw new Error('Could not look up the default K53 category: ' + lookupError.message);
        if (existingDefault && existingDefault.is_active !== false) {
          nextCategoryId = existingDefault.id;
        } else {
          const { data, error } = await client.from('content_categories').insert({
            code: 'K53_GENERAL', name: 'K53 General', description: 'Automatically created for imported K53 test papers.'
          }).select('id,code,name,is_active').single();
          if (error) {
            // Recover from a concurrent creation: the unique code may have been
            // inserted between our lookup and insert.
            const { data: racedDefault } = await client.from('content_categories')
              .select('id,code,name,is_active').eq('code', 'K53_GENERAL').maybeSingle();
            if (racedDefault && racedDefault.is_active !== false) nextCategoryId = racedDefault.id;
            else throw new Error('Could not create the default K53 category: ' + error.message);
          } else nextCategoryId = data.id;
        }
      }
    }
    if (!nextVersionId || !versions.some(item => item.id === nextVersionId && item.status === 'draft')) {
      const existing = versions.find(item => item.status === 'draft');
      if (existing) nextVersionId = existing.id;
      else {
        const base = (file?.name || 'Imported K53 Test').replace(/\\.(pdf|docx)$/i, '').trim() || 'Imported K53 Test';
        const code = 'IMP-' + Date.now().toString(36).toUpperCase();
        const { data, error } = await client.from('content_versions').insert({
          version_code: code, title: base + ' — Import Draft', status: 'draft', notes: 'Created automatically during document import.'
        }).select('id,version_code,title,status').single();
        if (error) throw new Error('Could not create a draft content version: ' + error.message);
        nextVersionId = data.id;
      }
    }
    setCategoryId(nextCategoryId); setVersionId(nextVersionId);
    return { categoryId: nextCategoryId, versionId: nextVersionId };
  }

  function parseSourceQuestions(text) {
    // pdf.js and Mammoth flatten document layout. Normalize whitespace, then
    // split on explicit numbered question markers and A–F option markers.
    const cleanText = String(text || '').replace(/\r/g, '').replace(/\[PAGE \d+\]/g, ' ').replace(/\s+/g, ' ').trim();
    const questionStart = /(?:^|\s)(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.)]\s+/gi;
    const starts = [];
    let match;
    while ((match = questionStart.exec(cleanText)) !== null) {
      const number = Number(match[1]);
      const markerStart = match.index + match[0].length - match[0].trimStart().length;
      const promptStart = match.index + match[0].length;
      if (number >= 1 && number <= 200) starts.push({ number, start: markerStart, promptStart });
    }
    const questions = [];
    for (let i = 0; i < starts.length; i++) {
      const current = starts[i];
      const segmentEnd = i + 1 < starts.length ? starts[i + 1].start : cleanText.length;
      const segment = cleanText.slice(current.promptStart, segmentEnd).trim();
      const optionPattern = /(?:^|\s)([A-F])\s*[).:\-]\s+/gi;
      const optionStarts = [];
      let optionMatch;
      while ((optionMatch = optionPattern.exec(segment)) !== null) {
        optionStarts.push({
          key: optionMatch[1].toUpperCase(),
          start: optionMatch.index + optionMatch[0].length - optionMatch[0].trimStart().length,
          textStart: optionMatch.index + optionMatch[0].length
        });
      }
      if (optionStarts.length < 2) continue;
      const prompt = segment.slice(0, optionStarts[0].start).replace(/\s+/g, ' ').trim();
      const options = optionStarts.map((option, optionIndex) => ({
        option_key: option.key,
        option_text: segment.slice(option.textStart, optionIndex + 1 < optionStarts.length ? optionStarts[optionIndex + 1].start : segment.length)
          .replace(/\s+/g, ' ').trim()
          .replace(/\s+(?:SELECT|CHOOSE)\s+THE\s+CORRECT\s+COMBINATION\s*$/i, '')
      })).filter(option => option.option_text);
      const uniqueKeys = new Set(options.map(option => option.option_key));
      if (prompt && options.length >= 2 && uniqueKeys.size === options.length) {
        questions.push({
          question_number: String(current.number), prompt, options,
          correct_option_key: '', explanation: '', source_page: null,
          answer_key_confidence: 'not_found',
          review_flags: ['Extracted from source text; compare wording/options against original.', 'No answer key found—verify independently.']
        });
      }
    }
    return questions.slice(0, 200).map((question, index) => ({ ...question, id: 'local-' + index, selected: true }));
  }

  async function generateQuestions() {
    if (!sourceBody?.source_text) { setError('Upload a readable PDF or DOCX source first.'); return; }
    let prerequisites;
    try { prerequisites = await ensureImportPrerequisites(); } catch (e) { setMessage(''); setError(e.message || 'Could not prepare draft import.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const { data, error: invokeError } = await client.functions.invoke('k53-ai-generate-test-staging', {
        body: {
          mode: 'document_test',
          topic: title || file?.name || 'K53 source test',
          document_title: file?.name || 'K53 source test',
          instruction: aiPrompt.trim(),
          category: categories.find(c => c.id === prerequisites.categoryId)?.name || 'K53',
          source_text: sourceBody.source_text,
          question_count: 72
        }
      });
      if (invokeError) throw invokeError;
      if (!Array.isArray(data?.questions) || !data.questions.length) throw new Error(data?.error || 'Gemini did not return a question set from the source document.');
      setTitle(data.document_title || file?.name || 'K53 source test');
      if (!importBatchCode) setImportBatchCode('GEM-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase());
      const seenNumbers = new Set();
      const reviewedQuestions = data.questions.map((q, i) => {
        const number = String(q.question_number || i + 1).trim();
        const flags = [...(q.review_flags || []), 'Verify question wording and correct answer against the uploaded source before approval.'];
        if (!String(q.prompt || '').trim()) flags.push('Question text is empty; correct it before saving.');
        if (!Array.isArray(q.options) || q.options.length < 2) flags.push('Fewer than two answer options; review source.');
        if (seenNumbers.has(number)) flags.push('Duplicate question number detected.');
        seenNumbers.add(number);
        return { ...q, question_number: number, review_flags: [...new Set(flags)], id: 'gemini-' + i, selected: true, correct_option_key: q.correct_option_key || '', options: q.options || [] };
      });
      setRows(reviewedQuestions); setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({});
      setMessage('Gemini generated ' + reviewedQuestions.length + ' question(s) using the uploaded source. ' + (data.warning || 'Review and edit each question; correct answers are marked red. Save only after owner verification.'));
    } catch (e) {
      let detail = e?.message || 'Gemini document test generation failed.';
      const status = e?.context?.status || e?.status;
      if (e?.context && typeof e.context.clone === 'function') {
        try {
          const response = e.context.clone();
          const payload = await response.json();
          detail = payload?.error || payload?.message || payload?.detail || detail;
          if (payload?.detail && payload?.error) detail += ' — ' + payload.detail;
        } catch {
          try { const response = e.context.clone(); const text = await response.text(); if (text) detail = text.slice(0, 1000); } catch {}
        }
      }
      setError((status ? 'Generation failed (HTTP ' + status + '): ' : 'Generation failed: ') + detail);
    }
    finally { setBusy(false); }
  }

  function change(id, key, value) { setRows(old => old.map(q => q.id === id ? { ...q, [key]: value } : q)); }
  function changeOption(id, key, value) {
    setRows(old => old.map(q => q.id === id ? { ...q, options: q.options.map(o => o.option_key === key ? { ...o, option_text: value } : o) } : q));
  }

  async function selectQuestionImage(id, selected) {
    if (!selected) return;
    if (!['image/jpeg','image/png','image/webp'].includes(selected.type)) { setError('Question images must be JPG, PNG or WebP.'); return; }
    if (selected.size > 10 * 1024 * 1024) { setError('Question images must be 10 MB or smaller.'); return; }
    // Do not trust the browser-provided MIME type alone; reject mislabeled files before upload.
    const signature = new Uint8Array(await selected.slice(0, 12).arrayBuffer());
    const validSignature = selected.type === 'image/jpeg'
      ? signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
      : selected.type === 'image/png'
        ? signature[0] === 0x89 && signature[1] === 0x50 && signature[2] === 0x4e && signature[3] === 0x47 && signature[4] === 0x0d && signature[5] === 0x0a && signature[6] === 0x1a && signature[7] === 0x0a
        : signature[0] === 0x52 && signature[1] === 0x49 && signature[2] === 0x46 && signature[3] === 0x46 && signature[8] === 0x57 && signature[9] === 0x45 && signature[10] === 0x42 && signature[11] === 0x50;
    if (!validSignature) { setError('The image content does not match its JPG, PNG or WebP file type.'); return; }
    setQuestionImages(old => ({ ...old, [id]: selected }));
    setQuestionImageDetails(old => ({ ...old, [id]: { ...(old[id] || {}), alt_text: selected.name, caption: old[id]?.caption || '' } }));
    const preview = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => reject(new Error('Could not preview selected image.')); reader.readAsDataURL(selected); });
    setQuestionImagePreview(old => ({ ...old, [id]: preview }));
    setError('');
  }

  async function save() {
    const selected = rows.filter(q => q.selected);
    let prerequisites; try { prerequisites = await ensureImportPrerequisites(); } catch (e) { setError(e.message || 'Could not prepare draft import.'); return; }
    if (!selected.length) { setError('Select at least one question.'); return; }
    setSaving(true); setError(''); let saved = 0; const failures = [];
    try{for (const q of selected) {
      const code = (importBatchCode + '-' + String(q.question_number || saved + 1).replace(/[^A-Za-z0-9-]/g, '')).slice(0, 40);
      const optionKeys = q.options.map(o => o.option_key);
      const expectedKeys = ['A','B','C','D'].slice(0, optionKeys.length);
      if (!q.prompt?.trim() || q.options.length < 2 || q.options.length > 6 || optionKeys.join(',') !== ['A','B','C','D','E','F'].slice(0, optionKeys.length).join(',') || q.options.some(o => !o.option_text?.trim())) {
        failures.push('Question ' + q.question_number + ': requires complete question text and 2–6 consecutive non-empty options (A–F). Review the source and correct the question before saving.'); continue;
      }
      if (!schoolId) {
        const duplicate = await client.rpc('k53_admin_find_question_duplicates', { p_prompt: q.prompt.trim(), p_question_code: code, p_exclude_question_id: null });
        if (duplicate.error) { failures.push('Question ' + q.question_number + ': duplicate check failed.'); continue; }
        if ((duplicate.data || []).length) { failures.push('Question ' + q.question_number + ': possible duplicate of ' + duplicate.data[0].question_code + '.'); continue; }
      }
      const options = q.options.map(o => ({ option_key: o.option_key, option_text: o.option_text.trim() }));
      const sourceReference = 'Source document: ' + file.name + '; page ' + (q.source_page || 'not identified') + '; answer-key confidence: ' + (q.answer_key_confidence || 'not supplied') + '; review flags: ' + (q.review_flags || []).join(' | ');
      const { data: createdQuestion, error: createError } = schoolId
        ? await client.rpc('k53_school_create_imported_question_draft', {
            p_school_id: schoolId, p_content_version_id: prerequisites.versionId, p_category_id: prerequisites.categoryId,
            p_question_code: code, p_prompt: q.prompt.trim(), p_explanation: q.explanation?.trim() || null,
            p_source_reference: sourceReference, p_options: options
          })
        : await client.rpc('k53_admin_create_imported_question_draft', {
            p_content_version_id: versionId, p_category_id: categoryId, p_question_code: code,
            p_prompt: q.prompt.trim(), p_explanation: q.explanation?.trim() || null,
            p_source_reference: sourceReference, p_options: options, p_correct_option_key: q.correct_option_key || null
          });
      if (createError) { failures.push('Question ' + q.question_number + ': ' + createError.message); continue; }
      const questionId = typeof createdQuestion === 'string' ? createdQuestion : createdQuestion?.question_id || createdQuestion?.id || createdQuestion?.[0]?.question_id || createdQuestion?.[0]?.id;
      const image = questionImages[q.id];
      if (image) {
        if (!questionId) { failures.push('Question ' + q.question_number + ': saved draft but image could not be attached because RPC did not return a question ID.'); saved++; continue; }
        const extension = image.type === 'image/jpeg' ? 'jpg' : image.type === 'image/png' ? 'png' : 'webp';
        const objectPath = 'questions/' + questionId + '/import-' + crypto.randomUUID() + '.' + extension;
        const { error: uploadError } = await client.storage.from('k53-content').upload(objectPath, image, { contentType: image.type, upsert: false });
        if (uploadError) { failures.push('Question ' + q.question_number + ': draft saved, but image upload failed: ' + uploadError.message); saved++; continue; }
        const details = questionImageDetails[q.id] || {};
        const { error: mediaError } = await client.from('question_media').insert({ question_id: questionId, storage_path: objectPath, alt_text: (details.alt_text || image.name).trim(), caption: (details.caption || '').trim() || null, media_type: 'image', display_order: 0, option_id: null, display_width: 100, display_height: null });
        if (mediaError) { failures.push('Question ' + q.question_number + ': draft saved, but image metadata failed to save: ' + mediaError.message); saved++; continue; }
        const { data: persistedMedia, error: verifyError } = await client.from('question_media').select('id,question_id,storage_path,alt_text,caption').eq('question_id', questionId).eq('storage_path', objectPath).maybeSingle();
        if (verifyError || !persistedMedia || persistedMedia.question_id !== questionId || persistedMedia.storage_path !== objectPath) { failures.push('Question ' + q.question_number + ': image uploaded but persisted attachment verification failed.'); saved++; continue; }
        const { data: storedImage, error: storageVerifyError } = await client.storage.from('k53-content').download(objectPath);
        if (storageVerifyError || !storedImage || storedImage.size === 0) { failures.push('Question ' + q.question_number + ': image metadata persisted, but stored image verification failed.'); saved++; continue; }
      }
      saved++;

    }
    if (saved) await onImported?.();
    setMessage(saved + ' question(s) saved as drafts.' + (failures.length ? ' ' + failures.length + ' need attention.' : ''));
    if (failures.length) setError(failures.slice(0, 8).join(' | '));
    if (saved === selected.length) setRows([]);
    }catch(e){setError(e?.message||'Question import could not be saved. Refresh and retry; already saved drafts will remain in the bank.')}finally{setSaving(false)}
  }

  return <section className="kb-builder">
    <header className="kb-page-head"><div className="kb-title-icon">▤</div><div><h2>Question Bank</h2><p>Create, import and manage K53 questions and tests.</p></div><div className="kb-gemini-status"><span className="gemini-spark">✦</span><div><b>Google Gemini</b><small>Connected · source-based generation</small></div><span className="kb-status-dot"/></div></header>
    <nav className="kb-tabs"><button className="active" type="button"><UploadCloud size={17}/> Generate from Document</button><button type="button" onClick={onClose}><ImagePlus size={17}/> Create Question (Manual)</button><button type="button" onClick={()=>document.querySelector('.table-surface')?.scrollIntoView({behavior:'smooth'})}>▱ Manage Questions</button><button type="button" onClick={()=>document.querySelectorAll('.table-surface')[2]?.scrollIntoView({behavior:'smooth'})}>▣ Tests &amp; Versions</button><button type="button" onClick={()=>document.querySelector('.table-surface')?.scrollIntoView({behavior:'smooth'})}><ImagePlus size={17}/> Image Library</button></nav>
    <div className="kb-builder-grid"><div className="kb-main-card">
      <div className="kb-card-head"><div className="kb-spark-icon">✧</div><div><h3>Generate Test with Google Gemini</h3><p>Upload a K53 source document and let Gemini prepare a test draft for review.</p></div><span className="kb-gemini-word">✦ Gemini</span></div>
      <div className="kb-steps"><div><b>1</b><span><strong>Upload Document</strong><small>PDF or Word source</small></span></div><i>→</i><div><b>2</b><span><strong>Generate Test</strong><small>Gemini drafts questions</small></span></div><i>→</i><div><b>3</b><span><strong>Review &amp; Save</strong><small>Verify, edit, save draft</small></span></div></div>
      <div className="kb-form-grid"><div><h4>1. Upload your source document</h4><label className="kb-dropzone"><UploadCloud size={34}/><strong>{file?file.name:'Drag & drop your PDF or Word file here'}</strong><span>or</span><b className="kb-browse">Browse file<input type="file" accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>extract(e.target.files?.[0])}/></b><small>PDF or DOCX · Max 15 MB · Text-based documents</small></label>{busy&&<div className="notice">Reading source document…</div>}</div>
      <div><h4>2. Test details</h4><label>Test title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Rules of the Road — Test 1"/></label><label>Category<select value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(x=>x.is_active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Question count<select value="72" disabled><option value="72">72 · Full K53 Test</option></select></label><label>Content version<select value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">{versions.some(v=>v.status==='draft')?'Choose draft version':'Auto-create draft version if needed'}</option>{versions.filter(v=>v.status==='draft').map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label></div></div>
      <details className="kb-instructions"><summary>✎ Generation instructions <small>(optional)</small></summary><textarea rows="3" value={aiPrompt} onChange={e=>setAiPrompt(e.target.value)} placeholder="Generate Test 1 from the uploaded source. Preserve meaning, flag uncertainty, and show correct answers for owner review."/></details>
      {file&&sourceBody&&<div className="kb-file-ready"><span>✓</span><div><b>{file.name}</b><small>Document text extracted and ready for Gemini</small></div><button type="button" onClick={()=>{setFile(null);setSourceBody(null);setRows([])}}>Remove</button></div>}
      <div className="kb-actions"><button className="kb-generate" type="button" disabled={busy||!sourceBody||!aiPrompt.trim()} onClick={generateQuestions}><span>✧</span>{busy?'Generating with Gemini…':rows.length?'Regenerate Test 1 with Gemini':'Generate Test with Gemini'}</button><button className="secondary" type="button" onClick={()=>{setFile(null);setSourceBody(null);setRows([]);setTitle('');setError('');setMessage('')}}>Reset</button></div>
      {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}{extractionWarnings.length>0&&<div className="notice error"><b>Document extraction warnings</b>{extractionWarnings.map((w,i)=><p key={i}>{w}</p>)}</div>}
    </div><aside className="kb-side"><section><header>▤ <b>Document</b><span>{sourceBody?'✓':'○'}</span></header>{file?<div className="kb-doc-chip"><b>PDF / DOC</b><span>{file.name}</span><small>{(file.size/1024/1024).toFixed(1)} MB</small></div>:<p className="kb-side-empty">No source uploaded yet. Add your test paper to begin.</p>}</section>
      <section className="kb-how"><header>✧ <b>How it works</b></header><ol><li>Upload your K53 document (PDF or Word).</li><li>Set test title, category and question count.</li><li>Click “Generate Test with Gemini”.</li><li>Review questions and correct answers highlighted in red.</li><li>Edit, add road signs/diagrams, then save as drafts for approval.</li></ol></section>
      <section className="kb-quick"><header>⚡ <b>Quick actions</b></header><button type="button" onClick={()=>document.querySelector('.table-surface')?.scrollIntoView({behavior:'smooth'})}>▧ Manage Road Signs &amp; Diagrams <span>›</span></button><button type="button" onClick={()=>document.querySelector('.table-surface')?.scrollIntoView({behavior:'smooth'})}>▤ View Saved Questions <span>›</span></button></section>
    </aside></div>
    {rows.length > 0 && <><div className="section-heading"><h3>{title}</h3><span className="tag">{rows.filter(q => q.selected).length} selected / {rows.length}</span></div>
      {rows.map(q => <article className="surface" key={q.id} style={{ marginBottom: 12, padding: 16 }}>
        <div className="section-heading"><label className="correct-choice"><input type="checkbox" checked={q.selected} onChange={e => change(q.id, 'selected', e.target.checked)}/> Include</label><label style={{maxWidth:120}}>Question number<input value={q.question_number} onChange={e => change(q.id, 'question_number', e.target.value)} /></label><span className="tag amber">Answer key: unverified · Source page {q.source_page || 'not identified'}</span><button type="button" className="secondary" onClick={() => setRows(old => old.filter(item => item.id !== q.id))}>Remove question</button></div>
        <label>Question<textarea rows="3" value={q.prompt} onChange={e => change(q.id, 'prompt', e.target.value)}/></label>
        {q.image_description && <p className="muted"><ImagePlus size={14}/> Image/diagram detected: {q.image_description}</p>}<label className="csv-file-picker"><ImagePlus size={16}/> Upload image for this question<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => selectQuestionImage(q.id, e.target.files?.[0])}/><small>JPG, PNG or WebP · max 10 MB · image is attached to the saved draft question.</small></label>{questionImages[q.id] && <div className="question-image-review"><button type="button" className="secondary" onClick={()=>{setQuestionImages(old=>{const next={...old};delete next[q.id];return next});setQuestionImageDetails(old=>{const next={...old};delete next[q.id];return next});setQuestionImagePreview(old=>{const next={...old};delete next[q.id];return next})}}>Remove selected image</button><p className="muted">Selected image: {questionImages[q.id].name} · preview for Question {q.question_number}</p><img src={questionImagePreview[q.id] || ''} alt={questionImageDetails[q.id]?.alt_text || questionImages[q.id].name} style={{display:'block',maxWidth:'100%',maxHeight:320,objectFit:'contain',borderRadius:8,margin:'8px 0'}}/><label>Image alt text<input value={questionImageDetails[q.id]?.alt_text || ''} onChange={e=>setQuestionImageDetails(old=>({...old,[q.id]:{...(old[q.id]||{}),alt_text:e.target.value}}))} placeholder="Describe the road sign or driving scene for accessibility"/></label><label>Image caption<input value={questionImageDetails[q.id]?.caption || ''} onChange={e=>setQuestionImageDetails(old=>({...old,[q.id]:{...(old[q.id]||{}),caption:e.target.value}}))} placeholder="Optional explanation or scene caption"/></label></div>}
        <div className="author-options">{q.options.map(o => <div className="author-option" key={o.option_key} style={{border:q.correct_option_key===o.option_key?'2px solid #dc2626':undefined,background:q.correct_option_key===o.option_key?'#fff1f2':undefined,borderRadius:8,padding:8}}><label style={{display:'flex',alignItems:'center',gap:8,color:q.correct_option_key===o.option_key?'#b91c1c':undefined,fontWeight:q.correct_option_key===o.option_key?'700':undefined}}><input type="radio" name={'correct-'+q.id} checked={q.correct_option_key===o.option_key} onChange={()=>change(q.id,'correct_option_key',o.option_key)}/>Mark correct</label><span className="option-key">{o.option_key}</span><input value={o.option_text} onChange={e => changeOption(q.id, o.option_key, e.target.value)}/><button type="button" className="secondary" disabled={q.options.length <= 2} onClick={() => change(q.id, 'options', q.options.filter(item => item.option_key !== o.option_key).map((item, index) => ({...item, option_key: ['A','B','C','D','E','F'][index]}))) }>Remove option</button></div>)}</div><button type="button" className="secondary" disabled={q.options.length >= 6} onClick={() => change(q.id, 'options', [...q.options, { option_key: ['A','B','C','D','E','F'][q.options.length], option_text: '' }])}>Add option (max 6)</button>
        <label>Explanation<textarea rows="2" value={q.explanation || ''} onChange={e => change(q.id, 'explanation', e.target.value)} placeholder="Add an explanation if the source does not provide one."/></label>
        {q.review_flags?.length > 0 && <div className="notice error"><b>Review required</b>{q.review_flags.map((flag, i) => <div key={i}>{flag}</div>)}</div>}
      </article>)}
      <div className="form-actions"><button className="primary" disabled={saving || !rows.some(q => q.selected)} onClick={save}>{saving ? 'Saving drafts…' : 'Save final reviewed draft'}</button><button className="secondary" type="button" onClick={() => setRows(old => old.map(q => ({ ...q, selected: true })))}>Select all</button></div>
    </>}
  </section>;
}
