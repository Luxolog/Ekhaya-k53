import React, { useState } from 'react';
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
  const [sourceText, setSourceText] = useState('');\n  const [aiPrompt, setAiPrompt] = useState('Extract every question faithfully, preserve wording and options, flag unclear text, and do not guess correct answers.');

  async function extract(selected) {
    setFile(selected || null); setRows([]); setImportBatchCode(''); setError(''); setMessage('');
    if (!selected) return;
    const isPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    const isDocx = selected.name.toLowerCase().endsWith('.docx');
    if (!isPdf && !isDocx) { setError('Upload a PDF or DOCX file. Legacy .DOC files must be saved as PDF or DOCX first.'); return; }
    if (selected.size > 15 * 1024 * 1024) { setError('Maximum document size is 15 MB.'); return; }
    if (!versionId || !categoryId) { setError('Choose a draft content version and category first.'); return; }
    setBusy(true);
    try {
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
        if (text.length < 80) throw new Error('Could not extract enough text from this DOCX. Check that it contains readable text.');
        if (text.length > 90000) throw new Error('DOCX text exceeds the 90,000-character limit. Split the paper and upload it in parts.');
        body = { file_name: selected.name, mime_type: 'text/plain', source_text: text, category: categories.find(c => c.id === categoryId)?.name || 'K53', regeneration_prompt: aiPrompt.trim() };
      }
      const { data, error: invokeError } = await client.functions.invoke('k53-ai-import-test', { body });
      if (invokeError) throw invokeError;
      if (!data?.questions?.length) throw new Error(data?.error || 'No questions were extracted.');
      setTitle(data.document_title || selected.name);
      setImportBatchCode('IMP-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase());
      setRows(data.questions.map((q, i) => ({ ...q, id: 'extract-' + i, selected: true, correct: '', options: q.options || [] })));
      setMessage('OpenAI extracted ' + data.questions.length + ' question(s). Answer keys are intentionally left blank; verify them independently in the question bank before approval.');
    } catch (e) { setError(e.message || 'Unable to extract this PDF.'); }
    finally { setBusy(false); }
  }

  function change(id, key, value) { setRows(old => old.map(q => q.id === id ? { ...q, [key]: value } : q)); }
  function changeOption(id, key, value) {
    setRows(old => old.map(q => q.id === id ? { ...q, options: q.options.map(o => o.option_key === key ? { ...o, option_text: value } : o) } : q));
  }

  async function save() {
    const selected = rows.filter(q => q.selected);
    if (!selected.length) { setError('Select at least one question.'); return; }
    setSaving(true); setError(''); let saved = 0; const failures = [];
    try{for (const q of selected) {
      const code = (importBatchCode + '-' + String(q.question_number || saved + 1).replace(/[^A-Za-z0-9-]/g, '')).slice(0, 40);
      const optionKeys = q.options.map(o => o.option_key);
      const expectedKeys = ['A','B','C','D','E','F'].slice(0, optionKeys.length);
      if (!q.prompt?.trim() || q.options.length < 2 || q.options.length > 6 || optionKeys.join(',') !== expectedKeys.join(',') || q.options.some(o => !o.option_text?.trim()) || (q.correct && (!['A','B','C','D','E','F'].includes(q.correct) || !optionKeys.includes(q.correct)))) {
        failures.push('Question ' + q.question_number + ': needs 2–6 consecutive options (A–F) with complete text; any answer key must match a supplied option.'); continue;
      }
      const duplicate = await client.rpc('k53_admin_find_question_duplicates', { p_prompt: q.prompt.trim(), p_question_code: code, p_exclude_question_id: null });
      if (duplicate.error) { failures.push('Question ' + q.question_number + ': duplicate check failed.'); continue; }
      if ((duplicate.data || []).length) { failures.push('Question ' + q.question_number + ': possible duplicate of ' + duplicate.data[0].question_code + '.'); continue; }
      const options = q.options.map(o => ({ option_key: o.option_key, option_text: o.option_text.trim(), is_correct: o.option_key === q.correct }));
      const sourceReference = 'Source document: ' + file.name + '; page ' + (q.source_page || 'not identified') + '; answer-key confidence: ' + (q.answer_key_confidence || 'not supplied') + '; review flags: ' + (q.review_flags || []).join(' | ');
      const { error: createError } = await client.rpc('k53_admin_create_imported_question_draft', {
        p_content_version_id: versionId, p_category_id: categoryId, p_question_code: code,
        p_prompt: q.prompt.trim(), p_explanation: q.explanation?.trim() || null,
        p_source_reference: sourceReference, p_options: options, p_correct_option_key: q.correct || null
      });
      if (createError) failures.push('Question ' + q.question_number + ': ' + createError.message); else saved++;
    }
    if (saved) await onImported?.();
    setMessage(saved + ' question(s) saved as drafts.' + (failures.length ? ' ' + failures.length + ' need attention.' : ''));
    if (failures.length) setError(failures.slice(0, 8).join(' | '));
    if (saved === selected.length) setRows([]);
    }catch(e){setError(e?.message||'Question import could not be saved. Refresh and retry; already saved drafts will remain in the bank.')}finally{setSaving(false)}
  }

  return <section className="surface csv-import-panel">
    <div className="section-heading"><div><p className="eyebrow">OPENAI TEST PAPER IMPORT</p><h2>Upload a K53 test paper</h2><p className="muted">Upload a PDF or DOCX. OpenAI extracts question wording, answer options and source references; DOCX text is extracted in your browser first. It does not determine or import correct answers.</p></div><button className="secondary" type="button" onClick={onClose}><X size={15}/> Close</button></div>
    <div className="csv-format-note"><b>Import rules</b><small>PDF or DOCX · Maximum 15 MB · up to 200 questions · imported answer keys remain blank · all questions stay drafts until independently reviewed and approved.</small></div>
    <div className="form-grid">
      <label>Content version<select value={versionId} onChange={e => setVersionId(e.target.value)}><option value="">Choose draft version</option>{versions.filter(v => ['draft','review'].includes(v.status)).map(v => <option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
      <label>Question category<select value={categoryId} onChange={e => setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    </div>
    <label>Prompt OpenAI to regenerate / extract your test<textarea rows="3" value={aiPrompt} onChange={e=>setAiPrompt(e.target.value)} placeholder="Tell OpenAI how to preserve, restructure or regenerate this test."/></label><label className="csv-file-picker"><UploadCloud size={18}/> Upload document / Test<input type="file" accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => extract(e.target.files?.[0])}/></label>
    {file && <p className="muted">Selected: {file.name}</p>}
    {busy && <div className="notice">OpenAI is extracting question text and options. PDF diagrams are inspected. Review extracted questions below; upload an image for each question from its image control before approval.</div>}
    {error && <div className="notice error">{error}</div>}
    {message && <div className="notice success">{message}</div>}
    {rows.length > 0 && <><div className="section-heading"><h3>{title}</h3><span className="tag">{rows.filter(q => q.selected).length} selected / {rows.length}</span></div>
      {rows.map(q => <article className="surface" key={q.id} style={{ marginBottom: 12, padding: 16 }}>
        <div className="section-heading"><label className="correct-choice"><input type="checkbox" checked={q.selected} onChange={e => change(q.id, 'selected', e.target.checked)}/> Question {q.question_number}</label><span className={'tag ' + (q.answer_key_confidence === 'high' ? 'green' : 'amber')}>{q.answer_key_confidence} · PDF page {q.source_page || '?'}</span></div>
        <label>Question<textarea rows="3" value={q.prompt} onChange={e => change(q.id, 'prompt', e.target.value)}/></label>
        {q.image_description && <p className="muted"><ImagePlus size={14}/> Image/diagram detected: {q.image_description}</p>}<label className="csv-file-picker"><ImagePlus size={16}/> Question image (attach after saving this draft)<input type="file" accept="image/jpeg,image/png,image/webp" disabled/><small>Save this question first, then use Question bank → Images to attach and size the image.</small></label>
        <div className="author-options">{q.options.map(o => <div className="author-option" key={o.option_key}><span className="option-key">{o.option_key}</span><input value={o.option_text} onChange={e => changeOption(q.id, o.option_key, e.target.value)}/></div>)}</div>
        <label>Explanation<textarea rows="2" value={q.explanation || ''} onChange={e => change(q.id, 'explanation', e.target.value)} placeholder="Add an explanation if the source does not provide one."/></label>
        {q.review_flags?.length > 0 && <div className="notice error"><b>Review required</b>{q.review_flags.map((flag, i) => <div key={i}>{flag}</div>)}</div>}
      </article>)}
      <div className="form-actions"><button className="primary" disabled={saving || !rows.some(q => q.selected)} onClick={save}>{saving ? 'Saving drafts…' : 'Save selected questions as drafts'}</button><button className="secondary" type="button" onClick={() => setRows(old => old.map(q => ({ ...q, selected: true })))}>Select all</button></div>
    </>}
  </section>;
}
