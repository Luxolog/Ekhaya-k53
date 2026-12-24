import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth';
import { ImagePlus, UploadCloud, X } from 'lucide-react';

export default function TestPaperImport({ client, categories, versions, onImported, onClose }) {
  const [file, setFile] = useState(null);
  const [versionId, setVersionId] = useState(versions.find(v => ['draft','review'].includes(v.status))?.id || '');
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
    if (!versionId) setVersionId(versions.find(v => ['draft','review'].includes(v.status))?.id || '');
  }, [versions, versionId]);
  useEffect(() => {
    if (!categoryId) setCategoryId(categories.find(c => c.is_active)?.id || categories[0]?.id || '');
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
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read this PDF.')); reader.readAsDataURL(selected);
        });
        body = { file_name: selected.name, mime_type: 'application/pdf', file_base64: String(dataUrl).split(',')[1] || '', category: categories.find(c => c.id === categoryId)?.name || 'K53', regeneration_prompt: aiPrompt.trim() };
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
      setMessage('Source document is ready. Enter your generation instructions, then click Generate questions.');
    } catch (e) { setError(e.message || 'Unable to extract this PDF.'); }
    finally { setBusy(false); }
  }


  async function generateQuestions() {
    if (!sourceBody) { setError('Upload a source document first.'); return; }
    if (!versionId || !categoryId) { setError('Select a draft content version and active question category above. If the lists are empty, create them in Content Versions and Question Bank, then reopen this panel.'); return; }
    if (!aiPrompt.trim()) { setError('Enter instructions for question generation.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const body = { ...sourceBody, content_version_id: versionId, category_id: categoryId, regeneration_prompt: aiPrompt.trim() };
      const { data, error: invokeError } = await client.functions.invoke('k53-ai-import-test', { body });
      if (invokeError) {
        // Supabase FunctionsHttpError keeps the Edge Function response in context.
        // Surface the server's actionable message (401/403/config/upstream/CORS)
        // instead of the unhelpful generic "failed to send a request" text.
        let detail = invokeError.message || 'Elevate request failed.';
        try {
          const response = invokeError.context;
          if (response && typeof response.json === 'function') {
            const payload = await response.clone().json();
            detail = payload?.error || payload?.message || detail;
            if (payload?.detail) detail += ' ' + payload.detail;
          }
        } catch (_) { /* retain the SDK message when the response is not JSON */ }
        throw new Error(detail);
      }
      if (!data?.questions?.length) throw new Error(data?.error || 'No questions were generated from the source.');
      setTitle(data.document_title || file?.name || 'Generated K53 questions');
      if (!importBatchCode) setImportBatchCode('IMP-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase());
      const seenNumbers = new Set();
      const reviewedQuestions = data.questions.map((q, i) => {
        const number = String(q.question_number || i + 1).trim();
        const flags = [...(q.review_flags || [])];
        if (!String(q.prompt || '').trim()) flags.push('Question text is empty; correct it before saving.');
        if (!Array.isArray(q.options) || q.options.length < 2) flags.push('Fewer than two answer options were generated; review the source.');
        if (seenNumbers.has(number)) flags.push('Duplicate question number detected in the generated document.');
        seenNumbers.add(number);
        if (String(q.image_description || '').trim()) flags.push('Source indicates a sign, diagram or illustration. Attach and visually verify the matching image before approving this question');
        return { ...q, question_number: number, review_flags: [...new Set(flags)], id: 'generated-' + i, selected: true, image_review_confirmed: false, correct: '', options: q.options || [] };
      });
      const numericQuestionNumbers = reviewedQuestions.map(q => Number(q.question_number)).filter(n => Number.isInteger(n) && n > 0);
      if (numericQuestionNumbers.length) {
        const found = new Set(numericQuestionNumbers);
        const missing = [];
        for (let n = 1; n <= Math.max(...numericQuestionNumbers); n++) if (!found.has(n)) missing.push(n);
        if (missing.length) setExtractionWarnings(old => [...old, 'Question-number gaps detected: ' + missing.slice(0, 40).join(', ') + (missing.length > 40 ? '…' : '') + '. Compare against the source paper; omitted questions are not automatically recovered.']);
      }
      setRows(reviewedQuestions); setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({});
      if (data.truncated || Number(data.total_question_count || data.questions.length) > data.questions.length) setExtractionWarnings(old => [...old, 'Generation reached the 200-question limit. Review the source and generate remaining content separately.']);
      setMessage('Elevate generated ' + data.questions.length + ' question(s) using your instructions. Review/edit the output, then save the final draft. Correct answers remain blank for independent verification.');
    } catch (e) { setError(e.message || 'Question generation failed.'); }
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
    setError('');
    try {
      const preview = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not preview selected image. Choose the image again or use another file.'));
        reader.readAsDataURL(selected);
      });
      if (!preview) throw new Error('Image preview returned no data. Choose the image again or use another file.');
      setQuestionImages(old => ({ ...old, [id]: selected }));
      setQuestionImageDetails(old => ({ ...old, [id]: { ...(old[id] || {}), alt_text: selected.name, caption: old[id]?.caption || '' } }));
      setQuestionImagePreview(old => ({ ...old, [id]: preview }));
    } catch (e) {
      setQuestionImages(old => { const next = { ...old }; delete next[id]; return next; });
      setQuestionImagePreview(old => { const next = { ...old }; delete next[id]; return next; });
      setError(e?.message || 'Unable to preview selected image. Choose another file.');
    }
  }

  async function save() {
    const selected = rows.filter(q => q.selected);
    if (!versionId || !categoryId) { setError('Select a draft content version and active question category before saving generated questions.'); return; }
    if (!selected.length) { setError('Select at least one question.'); return; }
    setSaving(true); setError(''); let saved = 0; const failures = [];
    try{for (const q of selected) {
      const code = (importBatchCode + '-' + String(q.question_number || saved + 1).replace(/[^A-Za-z0-9-]/g, '')).slice(0, 40);
      const optionKeys = q.options.map(o => o.option_key);
      if (q.image_description && !questionImages[q.id] && !q.image_review_confirmed) {
        failures.push('Question ' + q.question_number + ': sign/diagram/illustration review is required. Attach the matching image or confirm that a separate image is not needed before saving.');
        continue;
      }
      if (!q.prompt?.trim() || q.options.length < 2 || q.options.length > 6 || optionKeys.join(',') !== ['A','B','C','D','E','F'].slice(0, optionKeys.length).join(',') || q.options.some(o => !o.option_text?.trim())) {
        failures.push('Question ' + q.question_number + ': requires complete question text and 2–6 consecutive non-empty options (A–F). Review the source and correct the question before saving.'); continue;
      }
      const duplicate = await client.rpc('k53_admin_find_question_duplicates', { p_prompt: q.prompt.trim(), p_question_code: code, p_exclude_question_id: null });
      if (duplicate.error) { failures.push('Question ' + q.question_number + ': duplicate check failed.'); continue; }
      if ((duplicate.data || []).length) { failures.push('Question ' + q.question_number + ': possible duplicate of ' + duplicate.data[0].question_code + '.'); continue; }
      const options = q.options.map(o => ({ option_key: o.option_key, option_text: o.option_text.trim() }));
      const sourceReference = 'Source document: ' + file.name + '; page ' + (q.source_page || 'not identified') + '; answer-key confidence: ' + (q.answer_key_confidence || 'not supplied') + '; review flags: ' + (q.review_flags || []).join(' | ');
      const { data: createdQuestion, error: createError } = await client.rpc('k53_admin_create_imported_question_draft', {
        p_content_version_id: versionId, p_category_id: categoryId, p_question_code: code,
        p_prompt: q.prompt.trim(), p_explanation: q.explanation?.trim() || null,
        p_source_reference: sourceReference, p_options: options, p_correct_option_key: null
      });
      if (createError) { failures.push('Question ' + q.question_number + ': ' + createError.message); continue; }
      const questionId = typeof createdQuestion === 'string' ? createdQuestion : createdQuestion?.question_id || createdQuestion?.id || createdQuestion?.[0]?.question_id || createdQuestion?.[0]?.id;
      const image = questionImages[q.id];
      if (image) {
        if (!questionId) { failures.push('Question ' + q.question_number + ': saved draft but image could not be attached because RPC did not return a question ID.'); saved++; continue; }
        const extension = image.name.split('.').pop()?.toLowerCase() || 'png';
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

  return <section className="surface csv-import-panel">
    <div className="section-heading"><div><p className="eyebrow">EKHAYA ELEVATE · TEST PAPER IMPORT</p><h2>Upload a K53 test paper</h2><p className="muted">Upload a PDF or DOCX, then use Ekhaya Elevate to generate or regenerate editable questions from the source. DOCX text is extracted in your browser first. Generated answer keys are not treated as verified.</p></div><button className="secondary" type="button" onClick={onClose}><X size={15}/> Close</button></div>
    <div className="csv-format-note"><b>Import rules</b><small>PDF or DOCX · Maximum 15 MB · up to 200 questions · imported answer keys remain blank · all questions stay drafts until independently reviewed and approved.</small></div>
    <div className="form-grid">
      <label>Content version<select value={versionId} onChange={e => setVersionId(e.target.value)}><option value="">Choose draft version</option>{versions.filter(v => ['draft','review'].includes(v.status)).map(v => <option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
      <label>Question category<select value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    </div>
    <label>Elevate generation / regeneration instructions<textarea rows="4" value={aiPrompt} onChange={e=>setAiPrompt(e.target.value)} placeholder="Describe question format, difficulty, topics, quantity, and what to preserve or change from the source."/></label><label className="csv-file-picker"><UploadCloud size={18}/> Upload document / Test<input type="file" accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => extract(e.target.files?.[0])}/></label>
    {file && <p className="muted">Selected source: {file.name}. Revise the instructions and regenerate from this same source.</p>}
    <div className="form-actions"><button className="primary" type="button" disabled={busy || !sourceBody || !aiPrompt.trim()} onClick={generateQuestions}>{busy ? 'Generating…' : rows.length ? 'Regenerate questions from source' : 'Generate questions from source'}</button></div>
    {busy && <div className="notice">Reading the source document or generating questions from your instructions. Keep this panel open until the operation completes.</div>}
    {extractionWarnings.length > 0 && <div className="notice error"><b>DOCX extraction warnings</b>{extractionWarnings.map((warning, i) => <div key={i}>{warning}</div>)}Review the source document to ensure formatting or content was not lost.</div>}
    {error && <div className="notice error">{error}</div>}
    {message && <div className="notice success">{message}</div>}
    {rows.length > 0 && <><div className="section-heading"><h3>{title}</h3><span className="tag">{rows.filter(q => q.selected).length} selected / {rows.length}</span></div>
      {rows.map(q => <article className="surface" key={q.id} style={{ marginBottom: 12, padding: 16 }}>
        <div className="section-heading"><label className="correct-choice"><input type="checkbox" checked={q.selected} onChange={e => change(q.id, 'selected', e.target.checked)}/> Include</label><label style={{maxWidth:120}}>Question number<input value={q.question_number} onChange={e => change(q.id, 'question_number', e.target.value)} /></label><span className="tag amber">Answer key: unverified · Source page {q.source_page || 'not identified'}</span><button type="button" className="secondary" onClick={() => setRows(old => old.filter(item => item.id !== q.id))}>Remove question</button></div>
        <label>Question<textarea rows="3" value={q.prompt} onChange={e => change(q.id, 'prompt', e.target.value)}/></label>
        {q.image_description && <><p className="muted"><ImagePlus size={14}/> Image/diagram detected: {q.image_description}</p><label className="correct-choice"><input type="checkbox" checked={Boolean(q.image_review_confirmed)} onChange={e => change(q.id, 'image_review_confirmed', e.target.checked)}/> I checked the source visual; the matching image is attached above or this question does not need a separate image.</label></>}<label className="csv-file-picker"><ImagePlus size={16}/> Upload image for this question<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => selectQuestionImage(q.id, e.target.files?.[0])}/><small>JPG, PNG or WebP · max 10 MB · image is attached to the saved draft question.</small></label>{questionImages[q.id] && <div className="question-image-review"><p className="muted">Selected image: {questionImages[q.id].name} · preview for Question {q.question_number}</p><img src={questionImagePreview[q.id] || ''} alt={questionImageDetails[q.id]?.alt_text || questionImages[q.id].name} style={{display:'block',maxWidth:'100%',maxHeight:320,objectFit:'contain',borderRadius:8,margin:'8px 0'}}/><label>Image alt text<input value={questionImageDetails[q.id]?.alt_text || ''} onChange={e=>setQuestionImageDetails(old=>({...old,[q.id]:{...(old[q.id]||{}),alt_text:e.target.value}}))} placeholder="Describe the road sign or driving scene for accessibility"/></label><label>Image caption<input value={questionImageDetails[q.id]?.caption || ''} onChange={e=>setQuestionImageDetails(old=>({...old,[q.id]:{...(old[q.id]||{}),caption:e.target.value}}))} placeholder="Optional explanation or scene caption"/></label></div>}
        <div className="author-options">{q.options.map(o => <div className="author-option" key={o.option_key}><span className="option-key">{o.option_key}</span><input value={o.option_text} onChange={e => changeOption(q.id, o.option_key, e.target.value)}/><button type="button" className="secondary" disabled={q.options.length <= 2} onClick={() => change(q.id, 'options', q.options.filter(item => item.option_key !== o.option_key).map((item, index) => ({...item, option_key: ['A','B','C','D','E','F'][index]}))) }>Remove option</button></div>)}</div><button type="button" className="secondary" disabled={q.options.length >= 6} onClick={() => change(q.id, 'options', [...q.options, { option_key: ['A','B','C','D','E','F'][q.options.length], option_text: '' }])}>Add option (max 6)</button>
        <label>Explanation<textarea rows="2" value={q.explanation || ''} onChange={e => change(q.id, 'explanation', e.target.value)} placeholder="Add an explanation if the source does not provide one."/></label>
        {q.review_flags?.length > 0 && <div className="notice error"><b>Review required</b>{q.review_flags.map((flag, i) => <div key={i}>{flag}</div>)}</div>}
      </article>)}
      <div className="form-actions"><button className="primary" disabled={saving || !rows.some(q => q.selected)} onClick={save}>{saving ? 'Saving drafts…' : 'Save final reviewed draft'}</button><button className="secondary" type="button" onClick={() => setRows(old => old.map(q => ({ ...q, selected: true })))}>Select all</button></div>
    </>}
  </section>;
}
