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
  const [generationBatchIndex, setGenerationBatchIndex] = useState(0);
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
    setFile(selected || null); setRows([]); setGenerationBatchIndex(0); setImportBatchCode('IMP-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()); setError(''); setMessage(''); setExtractionWarnings([]); setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({}); setSourceBody(null);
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
    const cleanText = String(text || '').replace(/\r/g, '').replace(/\s+/g, ' ').trim();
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
      const segment = cleanText.slice(current.promptStart, segmentEnd).replace(/\[PAGE \d+\]/g, ' ').replace(/\s+/g, ' ').trim();\n      const pageMarker = cleanText.slice(0, current.start).match(/\[PAGE (\d+)\]/g);\n      const sourcePage = pageMarker?.length ? pageMarker[pageMarker.length - 1].match(/\d+/)?.[0] : null;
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
          question_number: String(current.number), question_code: '', prompt, options, source_page: (text.match(/\[PAGE (\d+)\]/)?.[1] || null),
          correct_option_key: '', explanation: '',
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
    const source = sourceBody.source_text;
    // Split by page markers where possible; each call handles a smaller source
    // section and only produces 12 questions, reducing edge-function memory/output.
    const pages = source.split(/(?=\[PAGE \d+\])/g).map(s => s.trim()).filter(Boolean);
    const chunks = [];
    let chunk = '';
    const targetSize = Math.ceil(source.length / 6);
    for (const page of (pages.length > 1 ? pages : [source])) {
      if (chunk && chunk.length + page.length > targetSize) { chunks.push(chunk); chunk = ''; }
      chunk += (chunk ? '\n' : '') + page;
    }
    if (chunk) chunks.push(chunk);
    const batches = chunks.length > 1 ? chunks : Array.from({length:6},(_,i)=>source.slice(Math.floor(i*source.length/6),Math.floor((i+1)*source.length/6))).filter(Boolean);
    setBusy(true); setError(''); setMessage('');
    let accumulated = [...rows];
    try {
      if (!importBatchCode) setImportBatchCode('GEM-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase());
      for (let batchIndex = generationBatchIndex; batchIndex < 6; batchIndex++) {
        const batchSource = batches[batchIndex] || source;
        setMessage('Generating question batch ' + (batchIndex + 1) + ' of 6 (12 questions per batch). Completed batches stay in the draft if a later one fails.');
        const { data, error: invokeError } = await client.functions.invoke('k53-ai-generate-test-staging', {
          body: {
            mode: 'document_test',
            topic: title || file?.name || 'K53 source test',
            document_title: file?.name || 'K53 source test',
            instruction: aiPrompt.trim() + '\nThis is batch ' + (batchIndex + 1) + ' of 6. Generate up to 12 questions only from this source section; focus on different facts within this section.',
            category: categories.find(c => c.id === prerequisites.categoryId)?.name || 'K53',
            source_text: batchSource,
            question_count: 12
          }
        });
        if (invokeError) throw invokeError;
        if (!Array.isArray(data?.questions) || !data.questions.length) throw new Error(data?.error || 'Gemini returned no usable questions for batch ' + (batchIndex + 1) + '.');
        const seenNumbers = new Set(accumulated.map(q => String(q.question_number)));
        const reviewedQuestions = data.questions.map((q, i) => {
          const number = String(accumulated.length + i + 1);
          const flags = [...(q.review_flags || []), 'Verify question wording and correct answer against the uploaded source before approval.'];
          if (!String(q.prompt || '').trim()) flags.push('Question text is empty; correct it before saving.');
          if (!Array.isArray(q.options) || q.options.length < 2) flags.push('Fewer than two answer options; review source.');
          if (seenNumbers.has(number)) flags.push('Duplicate question number detected.');
          seenNumbers.add(number);
          return { ...q, question_number: number, review_flags: [...new Set(flags)], id: 'gemini-' + accumulated.length + '-' + i, selected: true, correct_option_key: q.correct_option_key || '', options: q.options || [] };
        });
        accumulated = [...accumulated, ...reviewedQuestions];
        setRows(accumulated); setGenerationBatchIndex(batchIndex + 1);
        setTitle(data.document_title || file?.name || 'K53 source test');
        setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({});
      }
      setMessage('Generation complete: ' + accumulated.length + ' draft questions across 6 batches. Review wording, answer keys and diagrams; save only after owner verification.');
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
      setError((status ? 'Batch ' + (generationBatchIndex + 1) + ' failed (HTTP ' + status + '): ' : 'Batch ' + (generationBatchIndex + 1) + ' failed: ') + detail + (accumulated.length ? ' ' + accumulated.length + ' draft questions are retained. Click Generate again to resume at the failed batch.' : ''));
    }
    finally { setBusy(false); }
  }

  function selectQuestionImage(questionId, selected) {
    if (!selected) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(selected.type)) { setError('Question image must be JPG, PNG or WebP.'); return; }
    if (selected.size > 10 * 1024 * 1024) { setError('Question image must be no larger than 10 MB.'); return; }
    setError('');
    setQuestionImages(old => ({ ...old, [questionId]: selected }));
    setQuestionImagePreview(old => ({ ...old, [questionId]: URL.createObjectURL(selected) }));
    setQuestionImageDetails(old => ({ ...old, [questionId]: { ...old[questionId], alt_text: old[questionId]?.alt_text || 'Question illustration' } }));
  }
  function updateDraftQuestion(id, patch) {
    setRows(old => old.map(q => q.id === id ? { ...q, ...patch } : q));
  }
  function updateDraftOption(id, index, value) {
    setRows(old => old.map(q => q.id === id ? { ...q, options: q.options.map((o, i) => i === index ? { ...o, option_text: value } : o) } : q));
  }
  function addDraftOption(id) {
    setRows(old => old.map(q => q.id === id && q.options.length < 6 ? { ...q, options: [...q.options, { option_key: String.fromCharCode(65 + q.options.length), option_text: '' }] } : q));
  }
  function removeDraftOption(id, index) {
    setRows(old => old.map(q => {
      if (q.id !== id || q.options.length <= 2) return q;
      return { ...q, options: q.options.filter((_, i) => i !== index).map((o, i) => ({ ...o, option_key: String.fromCharCode(65 + i) })), correct_option_key: '' };
    }));
  }
  function sourceReferenceFor(q) {
    return (file?.name || 'Document import') + (q.source_page ? '; source page ' + q.source_page : '') + '; import batch ' + (importBatchCode || 'manual-review') + '; answer-key confidence: ' + (q.answer_key_confidence || 'not supplied') + '; review flags: ' + (q.review_flags || []).join(' | ');
  }
  async function saveReviewedDrafts() {
    const chosen = rows.filter(q => q.selected !== false);
    if (!chosen.length) { setError('Select at least one reviewed question to save.'); return; }
    if (!versionId || !categoryId) { setError('Choose an editable draft content version and active category.'); return; }
    const invalid = chosen.find(q => !String(q.prompt || '').trim() || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 || q.options.some(o => !String(o.option_text || '').trim()));
    if (invalid) { setError('Every selected question needs wording and 2–6 non-empty options. Review the highlighted question before saving.'); return; }
    setSaving(true); setError(''); setMessage('');
    let saved = 0, failed = [];
    try {
      for (let i = 0; i < chosen.length; i++) {
        const q = chosen[i];
        const batchCode = importBatchCode || 'IMP';
        const code = String(q.question_code || (batchCode + '-' + (q.question_number || (i + 1)))).trim();
        const options = q.options.map((o, index) => ({ option_key: String.fromCharCode(65 + index), option_text: String(o.option_text || '').trim() }));
        const sourceReference = sourceReferenceFor(q);
        const correct = String(q.correct_option_key || '').trim().toUpperCase();
        const answerKey = correct && options.some(o => o.option_key === correct) && q.answer_key_confidence === 'admin_verified' ? correct : null;
        const duplicate = await client.rpc('k53_admin_find_question_duplicates', { p_prompt: q.prompt, p_question_code: code, p_exclude_question_id: null });
        if (duplicate.error) { failed.push(code + ': duplicate check failed: ' + duplicate.error.message); continue; }
        if ((duplicate.data || []).length) { failed.push(code + ': duplicate question detected against ' + duplicate.data[0].question_code); continue; }
        const { data: questionId, error: saveError } = await client.rpc('k53_admin_create_imported_question_draft', {
          p_content_version_id: versionId, p_category_id: categoryId, p_question_code: code,
          p_prompt: String(q.prompt).trim(), p_explanation: String(q.explanation || '').trim() || null,
          p_source_reference: sourceReference,
          p_options: options, p_correct_option_key: answerKey
        });
        if (saveError || !questionId) { failed.push(code + ': ' + (saveError?.message || 'draft RPC returned no question ID')); continue; }
        const image = questionImages[q.id];
        if (image) {
          const objectPath = 'imports/' + questionId + '/' + crypto.randomUUID() + '-' + image.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const upload = await client.storage.from('k53-content').upload(objectPath, image, { contentType: image.type, upsert: false });
          if (upload.error) { failed.push(code + ': question draft saved but image upload failed: ' + upload.error.message); saved++; continue; }
          const detail = questionImageDetails[q.id] || {};
          const media = await client.from('question_media').insert({ question_id: questionId, storage_path: objectPath, alt_text: String(detail.alt_text || q.prompt || 'Question illustration').trim(), caption: String(detail.caption || '').trim() || null, media_type: image.type, display_order: 1 });
          if (media.error) { await client.storage.from('k53-content').remove([objectPath]); failed.push(code + ': question draft saved but image metadata failed: ' + media.error.message); saved++; continue; }
          const persisted = await client.from('question_media').select('id,storage_path,alt_text,caption,media_type').eq('question_id', questionId).eq('storage_path', objectPath).maybeSingle();
          if (persisted.error || !persisted.data) { await client.from('question_media').delete().eq('question_id', questionId).eq('storage_path', objectPath); await client.storage.from('k53-content').remove([objectPath]); failed.push(code + ': persisted attachment verification failed: ' + (persisted.error?.message || 'metadata row missing')); saved++; continue; }
          const storedImage = await client.storage.from('k53-content').download(objectPath);
          if (storedImage.error || !storedImage.data || storedImage.data.size !== image.size) { await client.from('question_media').delete().eq('question_id', questionId).eq('storage_path', objectPath); await client.storage.from('k53-content').remove([objectPath]); failed.push(code + ': stored image verification failed: ' + (storedImage.error?.message || 'file missing or byte length mismatch')); saved++; continue; }
          const originalBytes = new Uint8Array(await image.arrayBuffer()); const storedBytes = new Uint8Array(await storedImage.data.arrayBuffer());
          if (originalBytes.some((byte, byteIndex) => byte !== storedBytes[byteIndex])) { await client.from('question_media').delete().eq('question_id', questionId).eq('storage_path', objectPath); await client.storage.from('k53-content').remove([objectPath]); failed.push(code + ': stored image verification failed: byte content differs from upload'); saved++; continue; }
        }
        saved++;
      }
      setMessage(saved + ' question(s) saved as unapproved drafts. Correct answers are not assumed; verify answer keys and review source images before approval.' + (failed.length ? ' Some rows need attention: ' + failed.join(' | ') : ''));
      if (!failed.length) { setRows([]); setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({}); }
    } catch (e) {
      setError('Question import could not be saved. Refresh and retry; already saved drafts will remain in the bank. ' + (e?.message || 'Unexpected save error.'));
    } finally { setSaving(false); }
  }


  return <div className="test-paper-import">
    <h2>Import Test Paper</h2>
    <input type="file" accept="application/pdf,.pdf,.docx" onChange={e => extract(e.target.files?.[0])} />
    <label>Title <input value={title} onChange={e => setTitle(e.target.value)} /></label>
    <label>Instructions <textarea value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} /></label>
    <button type="button" disabled={busy || !sourceBody} onClick={generateQuestions}>{busy ? 'Working…' : 'Generate questions from source'}</button>
    {error && <p role="alert">{error}</p>}{message && <p>{message}</p>}
    <p>{rows.length} draft questions extracted/generated. Review/edit the output, then save the final draft. Imported questions remain unapproved until answer keys are verified and content is approved.</p>
    {rows.map((q, index) => <article className="surface import-review-row" key={q.id}>
      <label><input type="checkbox" checked={q.selected !== false} onChange={e => updateDraftQuestion(q.id, { selected: e.target.checked })}/> Include question {index + 1}</label>
      <label>Question wording<textarea value={q.prompt || ''} onChange={e => updateDraftQuestion(q.id, { prompt: e.target.value })} rows="3"/></label>
      <label>Question reference<input value={q.question_code || q.question_number || ''} onChange={e => updateDraftQuestion(q.id, { question_code: e.target.value })}/></label>
      <div>{(q.options || []).map((o, optionIndex) => <div key={optionIndex}>
        <label>Option {o.option_key}<input value={o.option_text || ''} onChange={e => updateDraftOption(q.id, optionIndex, e.target.value)}/></label>
        <button type="button" disabled={(q.options || []).length <= 2} onClick={() => removeDraftOption(q.id, optionIndex)}>Remove option</button>
      </div>)}</div>
      <button type="button" disabled={(q.options || []).length >= 6} onClick={() => addDraftOption(q.id)}>Add option (max 6)</button>
      <label>Answer key: unverified<select value={q.correct_option_key || ''} onChange={e => updateDraftQuestion(q.id, { correct_option_key: e.target.value })}><option value="">Unverified / leave blank</option>{(q.options || []).map(o => <option key={o.option_key} value={o.option_key}>{o.option_key}</option>)}</select></label>
      <label>Question image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => selectQuestionImage(q.id, e.target.files?.[0])}/></label>
      {questionImagePreview[q.id] && <img src={questionImagePreview[q.id]} alt="Review attachment preview" style={{maxWidth:'220px'}}/>}
      {questionImages[q.id] && <label>Image alt text<input value={questionImageDetails[q.id]?.alt_text || ''} onChange={e => setQuestionImageDetails(old => ({...old,[q.id]:{...old[q.id],alt_text:e.target.value}}))}/></label>}
      {questionImages[q.id] && <label>Image caption (optional)<input value={questionImageDetails[q.id]?.caption || ''} onChange={e => setQuestionImageDetails(old => ({...old,[q.id]:{...old[q.id],caption:e.target.value}}))}/></label>}
      <button type="button" className="secondary" onClick={() => setRows(old => old.filter(item => item.id !== q.id))}>Remove question</button>
      {q.review_flags?.length > 0 && <ul>{q.review_flags.map((flag,i)=><li key={i}>{flag}</li>)}</ul>}
    </article>)}
    <button type="button" disabled={saving || rows.length === 0} onClick={saveReviewedDrafts}>{saving ? 'Saving reviewed drafts…' : 'Save final reviewed draft'}</button>
    <button type="button" onClick={onClose}>Close</button>
  </div>;
}
