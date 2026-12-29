import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth';
import JSZip from 'jszip';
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
  const [aiPrompt, setAiPrompt] = useState('Build a complete K53 test from the uploaded document. Preserve question wording and all answer options. The correct answer is the option highlighted in red in the source; identify that marked option for each question. If red formatting cannot be read or an answer is unclear, flag it for manual review and do not guess.');
  const [savingTest, setSavingTest] = useState(false);
  const [testDuration, setTestDuration] = useState(45);
  const [testPassMark, setTestPassMark] = useState(80);
  const [sourceAnswerMarks, setSourceAnswerMarks] = useState({});
  const [answerMarkReport, setAnswerMarkReport] = useState('');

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
    setFile(selected || null); setRows([]); setGenerationBatchIndex(0); setImportBatchCode(''); setError(''); setMessage(''); setExtractionWarnings([]); setQuestionImages({}); setQuestionImageDetails({}); setQuestionImagePreview({}); setSourceBody(null); setSourceAnswerMarks({}); setAnswerMarkReport('');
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
        const pages = [];\n        const redPdfTexts = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map(item => item.str || '').join(' ').replace(/\\s+/g, ' ').trim();
          if (pageText) pages.push(`[PAGE ${pageNumber}] ${pageText}`);
          // Map red PDF highlight annotations to intersecting text items. PDF.js text
          // content doesn't expose font color; red-font-only answer markings need review.
          try {
            const annotations = await page.getAnnotations({ intent: 'display' });
            const viewport = page.getViewport({ scale: 1 });
            const redHighlights = annotations.filter(annotation => {
              const color = annotation.color || [];
              return annotation.subtype === 'Highlight' && color.length >= 3 &&
                color[0] > 180 && color[1] < 100 && color[2] < 100 && Array.isArray(annotation.rect);
            });
            for (const annotation of redHighlights) {
              const rect = viewport.convertToViewportRectangle(annotation.rect);
              const left = Math.min(rect[0], rect[2]), right = Math.max(rect[0], rect[2]);
              const top = Math.min(rect[1], rect[3]), bottom = Math.max(rect[1], rect[3]);
              for (const item of textContent.items) {
                if (!item.str?.trim() || !item.transform) continue;
                const x = item.transform[4], y = viewport.height - item.transform[5];
                const itemWidth = Math.max(1, item.width || item.str.length * 5);
                const itemHeight = Math.max(8, Math.abs(item.transform[3]) || 10);
                if (x <= right && x + itemWidth >= left && y - itemHeight <= bottom && y >= top) redPdfTexts.push(item.str.trim());
              }
            }
          } catch { /* Best effort; manual answer review remains required. */ }
        }
        const text = pages.join('\\n').trim();
        if (text.length < 80) throw new Error('This PDF appears to be scanned or image-only. Local text extraction found too little text. Please use a text-based PDF or add OCR separately; no paid API is called.');
        if (text.length > 90000) throw new Error('PDF extracted text exceeds the 90,000-character limit. Split the paper and upload it in parts.');
        setSourceAnswerMarks(Object.fromEntries([...new Set(redPdfTexts)].map(text => [text, 'red-pdf-highlight'])));
        setAnswerMarkReport(redPdfTexts.length ? 'PDF: red highlight annotations intersected ' + redPdfTexts.length + ' text item(s). Matched answers are suggestions only; verify against the original.' : 'PDF: text extracted, but no red highlight annotations were mapped to text. Red font coloring may not be detectable; verify answers manually.');
        body = { file_name: selected.name, mime_type: 'text/plain', source_text: text, category: categories.find(c => c.id === categoryId)?.name || 'K53' };
      } else {
        const arrayBuffer = await selected.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        const html = result.value || '';
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const zip = await JSZip.loadAsync(arrayBuffer); const xmlFile = zip.file('word/document.xml'); const redMarkedText = []; if(xmlFile){ const xmlDoc=new DOMParser().parseFromString(await xmlFile.async('text'),'application/xml'); const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'; for(const run of [...xmlDoc.getElementsByTagNameNS(ns,'r')]){ const props=run.getElementsByTagNameNS(ns,'rPr')[0]; if(!props)continue; const colors=[...props.getElementsByTagNameNS(ns,'color')].map(x=>(x.getAttributeNS(ns,'val')||x.getAttribute('w:val')||x.getAttribute('val')||'').toLowerCase()); const marks=[...props.getElementsByTagNameNS(ns,'highlight')].map(x=>(x.getAttributeNS(ns,'val')||x.getAttribute('w:val')||x.getAttribute('val')||'').toLowerCase()); if(colors.some(v=>['ff0000','f00','red'].includes(v))||marks.some(v=>['red','darkred'].includes(v))){const t=[...run.getElementsByTagNameNS(ns,'t')].map(x=>x.textContent||'').join('').trim();if(t)redMarkedText.push(t);}}}
        setSourceAnswerMarks(Object.fromEntries(redMarkedText.map(text=>[text,'red-highlight'])));
        setAnswerMarkReport(redMarkedText.length?'DOCX XML: found '+redMarkedText.length+' red-font/red-highlighted runs. Matched options will be suggested for review.':'DOCX XML: no red font/highlight runs found; verify answers manually.');
        const rawResult = await mammoth.extractRawText({ arrayBuffer });
        const text = String(rawResult.value || '').trim();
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
    return questions.slice(0, 200).map((question, index) => ({ ...question, id: 'local-' + index, selected: true, correct_option_key: '', answer_key_confidence: 'needs_review', review_flags: ['Check red-highlighted correct answer against original document.'] }));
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
          return { ...q, question_number: number, review_flags: [...new Set(flags)], id: 'gemini-' + accumulated.length + '-' + i, selected: true, correct_option_key: q.correct_option_key || '', options: (q.options || []).map(o=>({...o,option_key:String(o.option_key||o.key||'').toUpperCase()})) };
        });
        accumulated = [...accumulated, ...reviewedQuestions];
        setRows(accumulated.map(q=>{const marked=(q.options||[]).find(o=>{const optionText=String(o.option_text||o.text||'').trim().toLowerCase();return Object.keys(sourceAnswerMarks).some(mark=>{const sourceMark=mark.toLowerCase();return sourceMark&&optionText&&(optionText===sourceMark||optionText.includes(sourceMark)||sourceMark.includes(optionText));});});return marked?{...q,correct_option_key:marked.option_key,answer_key_confidence:'red-mark-match',review_flags:[...(q.review_flags||[]),'Possible red-marked answer text matched to this option; verify against source.']}:q;})); setGenerationBatchIndex(batchIndex + 1);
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


  async function saveAsTestDraft(){
    if(!rows.length){setError('Generate questions from the document first.');return;}
    if(!title.trim()){setError('Enter a name for this test.');return;}
    const incomplete=rows.filter(q=>!q.prompt?.trim()||!Array.isArray(q.options)||q.options.length<2||!q.correct_option_key||!q.options.some(o=>String(o.option_key).toUpperCase()===String(q.correct_option_key).toUpperCase()));
    if(incomplete.length){setError(incomplete.length+' question(s) still need a verified correct answer. Review each question and select the correct option before saving.');return;}
    if(rows.length>70){setError('A test can contain at most 70 questions. Split this imported paper into separate tests.');return;}
    setSavingTest(true);setBusy(true);setError('');setMessage('');
    try{
      const prep=await ensureImportPrerequisites(); const savedIds=[];
      for(let i=0;i<rows.length;i++){
        const q=rows[i];setMessage('Saving and approving question '+(i+1)+' of '+rows.length+' to the Question Bank…');
        const code='DOC-'+(importBatchCode||Date.now().toString(36)).replace(/[^A-Za-z0-9]/g,'').slice(0,8).toUpperCase()+'-'+String(i+1).padStart(3,'0');
        const options=q.options.map((o,j)=>({option_key:String(o.option_key||String.fromCharCode(65+j)).toUpperCase(),option_text:String(o.option_text||o.text||'').trim(),is_correct:String(o.option_key||String.fromCharCode(65+j)).toUpperCase()===String(q.correct_option_key).toUpperCase()}));
        if(options.some(o=>!o.option_text)||options.filter(o=>o.is_correct).length!==1)throw Error('Question '+(i+1)+' has incomplete options or an invalid answer key.');
        const created=await client.rpc('k53_admin_create_question',{p_content_version_id:prep.versionId,p_category_id:prep.categoryId,p_question_code:code,p_prompt:String(q.prompt).trim(),p_explanation:null,p_options:options});
        if(created.error)throw Error('Question '+(i+1)+' could not be saved: '+created.error.message);
        const id=created.data;if(!id)throw Error('Question '+(i+1)+' save returned no ID.');
        const approved=await client.rpc('k53_admin_review_question',{p_question_id:id,p_approved:true});
        if(approved.error)throw Error('Question '+(i+1)+' was saved but approval failed: '+approved.error.message+' Saved questions are retained; do not restart the import blindly.');
        savedIds.push(id);
      }
      setMessage('Creating saved test draft with '+savedIds.length+' questions…');
      const result=await client.rpc('k53_admin_create_test_template_independent',{p_code:title.trim(),p_title:title.trim(),p_description:'Imported from '+(file?.name||'document')+'; review against original source before publishing.',p_duration_minutes:Number(testDuration),p_pass_mark_percent:Number(testPassMark),p_question_ids:savedIds});
      if(result.error)throw Error('Questions were saved and approved, but test draft creation failed: '+result.error.message);
      setMessage('Test draft created successfully with '+savedIds.length+' imported questions. It remains unpublished; preview and validate before publishing.');
      if(onImported)onImported();
    }catch(e){setError(e?.message||'Could not save imported test.');}
    finally{setSavingTest(false);setBusy(false);}
  }

  return <div className="test-paper-import">
    <h2>Import Test Paper</h2>
    <input type="file" accept=".pdf,.docx,application/pdf" onChange={e => extract(e.target.files?.[0])} />
    <label>Title <input value={title} onChange={e => setTitle(e.target.value)} /></label>
    <label>Instructions <textarea value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} /></label><div className="form-grid"><label>Duration (minutes)<input type="number" min="1" max="240" value={testDuration} onChange={e=>setTestDuration(Number(e.target.value))}/></label><label>Pass mark (%)<input type="number" min="1" max="100" value={testPassMark} onChange={e=>setTestPassMark(Number(e.target.value))}/></label></div>
    <button type="button" disabled={busy || !sourceBody} onClick={generateQuestions}>{busy ? 'Working…' : 'Generate questions'}</button>
    {error && <p role="alert">{error}</p>}{message && <p>{message}</p>}
    {answerMarkReport&&<p className="notice">{answerMarkReport}</p>}<p>{rows.length} generated draft questions. Check wording, options and correct answer for each before saving.</p>{rows.map((q,i)=><fieldset key={q.id} className="import-question-review"><legend>Question {i+1}</legend><label>Question text<textarea value={q.prompt||''} onChange={e=>setRows(old=>old.map((x,j)=>j===i?{...x,prompt:e.target.value}:x))}/></label>{(q.options||[]).map((o,j)=><label key={j} className="import-option-review"><input type="radio" name={'correct-'+q.id} checked={String(q.correct_option_key||'')===String(o.option_key||o.key||String.fromCharCode(65+j))} onChange={()=>setRows(old=>old.map((x,k)=>k===i?{...x,correct_option_key:String(o.option_key||o.key||String.fromCharCode(65+j))}:x))}/>{String(o.option_key||o.key||String.fromCharCode(65+j))}. <input value={o.option_text||o.text||''} onChange={e=>setRows(old=>old.map((x,k)=>k===i?{...x,options:x.options.map((z,l)=>l===j?{...z,option_text:e.target.value}:z)}:x))}/><span>Select as correct answer</span></label>)}{q.review_flags?.length>0&&<p className="muted">Review flags: {q.review_flags.join(' ')}</p>}</fieldset>)}<button type="button" disabled={busy||savingTest||!rows.length} onClick={saveAsTestDraft}>{savingTest?'Saving questions and test…':'Save questions and build test draft'}</button>
    <button type="button" onClick={onClose}>Close</button>
  </div>;
}
