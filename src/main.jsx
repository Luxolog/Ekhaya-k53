import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowRight, BookOpen, Building2, CheckCircle2, ChevronRight, ClipboardCheck,
  CircleHelp, Clock3, GraduationCap, LayoutDashboard, Library, LogOut,
  Menu, Plus, School, Settings, ShieldCheck, Users, X
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabase';
import './styles.css';
import LearnerPortal from './LearnerPortal';
import PublicPractice from './PublicPractice';
import ContentManager from './ContentManager';
import TestBuilderZero from './TestBuilderZero';
import SchoolBranding from './SchoolBranding';
import SchoolDashboard from './SchoolDashboard';
import InstructorWorkspace from './InstructorWorkspace';
import { registerCurrentDevice, revokeCurrentDevice } from './deviceSession';

const sections = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'schools', label: 'Driving schools', icon: Building2 },
  { id: 'content', label: 'Question bank', icon: Library },
  { id: 'tests', label: 'Test Builder', icon: ClipboardCheck },
  { id: 'versions', label: 'Content versions', icon: BookOpen },
  { id: 'learners', label: 'Learners', icon: Users }
];

function AuthScreen({ branding }) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function resendVerification() {
    setBusy(true); setError(''); setMessage('');
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) throw new Error('Enter your email address first.');
      const { error } = await supabase.auth.resend({ type: 'signup', email: cleanEmail, options: { emailRedirectTo: window.location.origin + window.location.search } });
      if (error) throw error;
      setMessage('If this account still needs verification, a new verification email has been requested. Check your inbox and spam folder.');
    } catch (e) { setError(e.message || 'Unable to request a verification email.'); }
    finally { setBusy(false); }
  }

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin });
        if (error) throw error;
        setMessage('If an account exists for this email, a password reset link has been sent.');
        setMode('signin');
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin + window.location.search }
        });
        if (error) throw error;
        setMessage('Account created. Check your email for the verification link, then sign in.');
        setMode('signin');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw error;
      }
    } catch (e) { setError(e.message || 'Unable to complete authentication.'); }
    finally { setBusy(false); }
  }

  return <main className="auth-shell" style={branding?{"--school-primary":branding.primary_color,"--school-secondary":branding.secondary_color,"--school-accent":branding.accent_color}:undefined}>
    <section className="auth-brand">
      <div className="brand-mark">{branding?.logo_url?<img src={branding.logo_url} alt="" />:(branding?.school_name||"E").slice(0,1)}</div>
      <p className="eyebrow">{branding?.school_name||"EKHAYA TECHNOLOGIES"}</p>
      <h1>Learn with confidence.<br/><span>Drive with purpose.</span></h1>
      <p className="muted lead">A smarter home for South African learner drivers and driving schools.</p>
      <div className="auth-points">
        <div><ShieldCheck size={18}/> Secure learner accounts</div>
        <div><BookOpen size={18}/> Structured K53 preparation</div>
        <div><Activity size={18}/> Progress that follows the learner</div>
      </div>
    </section>
    <section className="auth-panel">
      <div className="panel-top"><span className="eyebrow">K53 LEARNING PLATFORM</span><span className="status-dot">Secure access</span></div>
      <h2>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
      <p className="muted">{mode === 'signin' ? 'Sign in to continue to your learning workspace.' : 'Create an account to start your K53 journey.'}</p>
      <form onSubmit={submit} className="stack">
        {mode === 'signup' && <label>Full name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/></label>}
        <label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
        {mode !== 'reset' && <label>Password<input required minLength={8} type="password" autoComplete={mode==='signin'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label>}
        {error && <div className="notice error">{error}</div>}
        {message && <div className="notice success">{message}</div>}
        <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : mode==='signin'?'Sign in':mode==='reset'?'Send reset link':'Create account'} <ArrowRight size={17}/></button>
      </form>
      <div className="auth-switch">{mode==='signin'?'New to Ekhaya K53?':mode==='reset'?'Remembered your password?':'Already registered?'} <button className="text-button" onClick={()=>{setMode(mode==='signin'?'signup':'signin');setError('');setMessage('')}}>{mode==='signin'?'Create an account':'Sign in'}</button>{mode==='signin'&&<div style={{marginTop:12}}><button type="button" className="text-button" onClick={()=>{setMode('reset');setError('');setMessage('')}}>Forgot password?</button><div style={{marginTop:8}}><button type="button" className="text-button" disabled={busy} onClick={resendVerification}>Resend verification email</button></div></div>}</div>
      <p className="fine-print">Your account is protected by Supabase authentication. Platform administration is restricted to approved Ekhaya administrators.</p>
    </section>
  </main>;
}

function Stat({ label, value, note, icon: Icon }) {
  return <article className="stat-card"><div className="stat-icon"><Icon size={19}/></div><p>{label}</p><strong>{value}</strong><small>{note}</small></article>;
}

function EmptyState({ icon: Icon=CircleHelp, title, body }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={22}/></div><h3>{title}</h3><p>{body}</p></div>;
}

function Overview({ stats, email }) {
  return <div className="page-content">
    <div className="welcome-row"><div><p className="eyebrow">PLATFORM OVERVIEW</p><h1>Good to see you.</h1><p className="muted">Your Ekhaya K53 workspace is ready for its next build milestone.</p></div><div className="user-pill"><span className="avatar">{(email||'E').slice(0,1).toUpperCase()}</span><span>{email}</span></div></div>
    <div className="stats-grid">
      <Stat label="Driving schools" value={stats.schools} note="Registered on platform" icon={School}/>
      <Stat label="Learner accounts" value={stats.learners} note="Profiles created" icon={GraduationCap}/>
      <Stat label="Questions" value={stats.questions} note="In the central question bank" icon={CircleHelp}/>
      <Stat label="Content versions" value={stats.versions} note="Drafts and published releases" icon={BookOpen}/>
    </div>
    <div className="content-grid">
      <section className="surface wide"><div className="section-heading"><div><p className="eyebrow">BUILD STATUS</p><h2>Platform foundation</h2></div><span className="tag green">Database connected</span></div>
        {['Authentication and learner profiles','Driving school tenancy and memberships','Central question bank and content versioning','Private answer-key storage','Learner test history and entitlement records'].map((v,i)=><div className="check-row" key={v}><CheckCircle2 size={18}/><span>{v}</span><small>Foundation ready</small></div>)}
      </section>
      <section className="surface"><p className="eyebrow">NEXT UP</p><h2>Continue building</h2><div className="next-list"><div><span className="number">01</span><span><b>Import K53 content</b><small>Question bank, signs and diagrams</small></span></div><div><span className="number">02</span><span><b>Learner test experience</b><small>Study, timed tests and results</small></span></div><div><span className="number">03</span><span><b>School workspaces</b><small>Owners, instructors and learners</small></span></div></div></section>
    </div>
  </div>;
}

function Schools({ client }) {
  const [rows,setRows]=useState([]), [loading,setLoading]=useState(true), [show,setShow]=useState(false), [name,setName]=useState(''), [slug,setSlug]=useState(''), [error,setError]=useState(''), [selected,setSelected]=useState(null);
  async function load(){setLoading(true);const {data,error}=await client.from('schools').select('id,name,slug,status,branding,created_at').order('created_at',{ascending:false});if(error)setError(error.message);else setRows(data||[]);setLoading(false)}
 useEffect(()=>{
  const invalidate=()=>{
   setDeviceReady(false);setWorkspaceResolved(false);
   setError('K53 access was moved to another device or the device lease expired. Sign in again to reclaim access.');
   supabase.auth.signOut().then(()=>setSession(null));
  };
  window.addEventListener('k53-device-session-replaced',invalidate);
  window.addEventListener('k53-device-session-invalid',invalidate);
  return ()=>{window.removeEventListener('k53-device-session-replaced',invalidate);window.removeEventListener('k53-device-session-invalid',invalidate)};
 },[]);
  useEffect(()=>{load()},[]);
  async function create(e){e.preventDefault();setError('');const {data:userData}=await client.auth.getUser();const {error}=await client.from('schools').insert({name:name.trim(),slug:slug.trim().toLowerCase().replace(/[^a-z0-9-]/g,'-'),owner_user_id:userData.user.id,status:'pending',branding:{primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef'}});if(error){setError(error.message);return}setName('');setSlug('');setShow(false);load()}
  async function changeStatus(row){const next=row.status==='active'?'suspended':'active';if(!window.confirm((next==='active'?'Activate ':'Suspend ')+row.name+'?'))return;const {error}=await client.rpc('k53_admin_set_school_status',{p_school_id:row.id,p_status:next});if(error)setError(error.message);else load()}
  if(selected)return <SchoolBranding client={client} school={selected} onSaved={school=>{setSelected(school);load()}}/>;
  return <div className="page-content"><div className="page-title"><div><p className="eyebrow">TENANT MANAGEMENT</p><h1>Driving schools</h1><p className="muted">Manage independent school workspaces, branding and custom domains.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> Add school</button></div>
    {show&&<form className="surface form-grid" onSubmit={create}><label>School name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. City Driving Academy"/></label><label>Workspace slug<input required value={slug} onChange={e=>setSlug(e.target.value)} placeholder="city-driving-academy"/></label><div className="form-actions"><button className="primary">Create workspace</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}
    {error&&<div className="notice error">{error}</div>}
    <section className="surface table-surface"><div className="section-heading"><h2>Registered schools</h2><span className="tag">{rows.length} total</span></div>{loading?<p className="muted">Loading schools…</p>:rows.length===0?<EmptyState icon={Building2} title="No schools registered yet" body="Create the first driving school workspace to begin testing tenant onboarding."/>:<div className="table-wrap"><table><thead><tr><th>School</th><th>Workspace</th><th>Status</th><th>Branding</th><th>Access</th><th>Created</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td className="mono">{r.slug}</td><td><span className={'tag '+(r.status==='active'?'green':'')}>{r.status}</span></td><td><button className="secondary small-button" onClick={()=>setSelected(r)}>Manage branding & domain</button></td><td><div className="row-actions"><button className={r.status==='active'?'secondary small-button':'primary small-button'} onClick={()=>changeStatus(r)}>{r.status==='active'?'Suspend':'Activate'}</button><button className="secondary small-button" disabled={r.status!=='active'} onClick={async()=>{const email=window.prompt('Enter the school administrator login email:');if(!email)return;setError('');const {data,error}=await client.functions.invoke('k53-school-invitations',{body:{action:'create',school_id:r.id,email:email.trim().toLowerCase(),role:'school_admin'}});if(error||data?.error){setError(data?.error||error.message||'Could not create school admin invitation');return;}window.alert(data?.message+'\\n\\nSecure setup link:\\n'+data.invite_url);}}>{r.status==='active'?'Set up school admin login':'Activate school to invite admin'}</button></div></td><td>{new Date(r.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section>
  </div>;
}

function Content({ client }) {
  const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState(0),[show,setShow]=useState(false),[code,setCode]=useState(''),[title,setTitle]=useState(''),[error,setError]=useState(''),[recovery,setRecovery]=useState(false);
  async function load(){const [c,v,q]=await Promise.all([client.from('content_categories').select('id,code,name,is_active').order('name'),client.from('content_versions').select('id,version_code,title,status,created_at').order('created_at',{ascending:false}),client.from('questions').select('id',{count:'exact',head:true})]);if(c.error||v.error||q.error)setError(c.error?.message||v.error?.message||q.error?.message);setCategories(c.data||[]);setVersions(v.data||[]);setQuestions(q.count||0)}
  useEffect(()=>{load()},[]);
  async function addCategory(e){e.preventDefault();setError('');const {error}=await client.from('content_categories').insert({code:code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),name:title.trim()});if(error)setError(error.message);else{setCode('');setTitle('');setShow(false);load()}}
  return <div className="page-content"><div className="page-title"><div><p className="eyebrow">CENTRAL CONTENT</p><h1>Question bank</h1><p className="muted">Ekhaya owns and publishes the verified K53 learning content used by learners and schools.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> Add category</button></div>
    <div className="mini-stats"><div><b>{categories.length}</b><span>Categories</span></div><div><b>{questions}</b><span>Questions</span></div><div><b>{versions.length}</b><span>Content versions</span></div></div>
    {show&&<form className="surface form-grid" onSubmit={addCategory}><label>Category code<input required value={code} onChange={e=>setCode(e.target.value)} placeholder="ROAD_SIGNS"/></label><label>Category name<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Road signs"/></label><div className="form-actions"><button className="primary">Save category</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}
    {error&&<div className="notice error">{error}</div>}
    <div className="content-grid"><section className="surface"><div className="section-heading"><h2>Categories</h2><span className="tag">{categories.length}</span></div>{categories.length===0?<EmptyState icon={Library} title="No categories yet" body="Add categories to organise the K53 question bank."/>:categories.map(c=><div className="list-row" key={c.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{c.name}</b><small className="mono">{c.code}</small></span><span className="tag">{c.is_active?'Active':'Inactive'}</span></div>)}</section>
    <section className="surface"><div className="section-heading"><h2>Content versions</h2><span className="tag">{versions.length}</span></div>{versions.length===0?<EmptyState icon={Clock3} title="No versions created" body="Versioning keeps published K53 content consistent across learner tests."/>:versions.map(v=><div className="list-row" key={v.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{v.title}</b><small className="mono">{v.version_code}</small></span><span className="tag">{v.status}</span></div>)}</section></div>
  </div>;
}

function Versions({ client }) {
 const [rows,setRows]=useState([]),[show,setShow]=useState(false),[title,setTitle]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState(null),[previewQuestions,setPreviewQuestions]=useState([]),[deleteRow,setDeleteRow]=useState(null),[deletePhrase,setDeletePhrase]=useState(''),[selected,setSelected]=useState(null);
 async function load(){setError('');const {data,error}=await client.from('content_versions').select('id,version_code,title,status,created_at').order('created_at',{ascending:false}).limit(50);if(error){setError('Could not load content versions: '+error.message);setRows([]);return;}setRows(data||[]);}
 useEffect(()=>{load()},[]);
 async function add(e){e.preventDefault();setError('');const {data:user}=await client.auth.getUser();const internalCode='CONTENT-'+Date.now().toString(36).toUpperCase();const {error}=await client.from('content_versions').insert({version_code:internalCode,title:title.trim(),created_by:user.user.id,status:'draft'});if(error)setError(error.message);else{setTitle('');setShow(false);setNotice('Draft content version created.');load()}}
 async function openPreview(row){setBusy(true);setError('');setPreview(null);setPreviewQuestions([]);try{if(!row?.id)throw new Error('Select one content version to preview.');const selectedVersionId=row.id;const {data:qs,error:qe}=await client.from('questions').select('id,question_code,prompt,status,category_id,content_version_id').eq('content_version_id',selectedVersionId).order('question_code').limit(100);if(qe)throw qe;const ids=(qs||[]).map(q=>q.id);let options=[];if(ids.length){const {data:opts,error:oe}=await client.from('question_options').select('id,question_id,option_key,option_text').in('question_id',ids).order('display_order');if(oe)throw oe;options=opts||[]}const {data:cats,error:ce}=await client.from('content_categories').select('id,name').limit(100);if(ce)throw ce;const catMap=new Map((cats||[]).map(c=>[c.id,c.name]));const optionMap={};options.forEach(o=>(optionMap[o.question_id]||(optionMap[o.question_id]=[])).push(o));setPreview(row);setPreviewQuestions((qs||[]).filter(q=>q.content_version_id===selectedVersionId).map(q=>({...q,categoryName:catMap.get(q.category_id)||'—',question_options:optionMap[q.id]||[]})));}catch(e){setError(e.message||'Could not load version preview.')}finally{setBusy(false)}}
 async function publish(row){if(!window.confirm('Publish “'+row.title+'”? This makes its verified content available for test authoring.'))return;setBusy(true);setError('');try{const {error}=await client.rpc('k53_admin_publish_content_version',{p_version_id:row.id});if(error)throw error;setNotice('Content version published.');await load()}catch(e){setError(e.message||'Publish failed.')}finally{setBusy(false)}}
 async function removeDraft(){if(!deleteRow||deletePhrase!=='Delete')return;setBusy(true);setError('');try{if(!['draft','review'].includes(deleteRow.status))throw new Error('Only draft or review versions can be deleted.');const {error}=await client.from('content_versions').delete().eq('id',deleteRow.id).in('status',['draft','review']);if(error)throw error;setNotice('Draft content version deleted.');setDeleteRow(null);setDeletePhrase('');await load()}catch(e){setError(e.message||'Delete failed.')}finally{setBusy(false)}}
 return <div className="page-content"><div className="page-title"><div><p className="eyebrow">RELEASE MANAGEMENT</p><h1>Content releases</h1><p className="muted">Prepare, review and publish controlled question-bank releases.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> New version</button></div>{error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}{show&&<form className="surface form-grid" onSubmit={add}><label>Version title<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="K53 Learning Content 2027.1"/></label><div className="form-actions"><button className="primary">Create draft</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}<section className="surface table-surface"><div className="section-heading"><h2>Choose one version</h2><span className="tag">{rows.length}</span></div>{rows.length===0?<EmptyState icon={BookOpen} title="No content versions" body="Create a draft version before importing questions."/>:<div className="table-wrap"><table><thead><tr><th>Content release name</th><th>Status</th><th>Created</th><th>Select</th></tr></thead><tbody>{rows.map(v=><tr key={v.id}><td><b>{v.title}</b></td><td><span className="tag">{v.status}</span></td><td>{new Date(v.created_at).toLocaleDateString()}</td><td><button type="button" className={selected?.id===v.id?'primary small-button':'secondary small-button'} onClick={()=>setSelected(v)}>{selected?.id===v.id?'Selected':'Select'}</button></td></tr>)}</tbody></table></div>}</section>{selected&&<section className="surface"><div className="section-heading"><div><h2>{selected.title}</h2><p className="muted">{selected.status} · {new Date(selected.created_at).toLocaleDateString()}</p></div><div className="button-row"><button type="button" className="secondary" disabled={busy} onClick={()=>openPreview(selected)}>Preview</button>{['draft','review'].includes(selected.status)&&<><button type="button" className="primary" disabled={busy} onClick={()=>publish(selected)}>Publish</button><button type="button" className="secondary" disabled={busy} onClick={()=>{setDeleteRow(selected);setDeletePhrase('')}}>Delete</button></>}</div></div></section>}{deleteRow&&<section className="surface"><h3>Confirm draft deletion</h3><p>Delete <b>{deleteRow.title}</b>? This action cannot be undone.</p><label>Type <b>Delete</b> to confirm<input value={deletePhrase} onChange={e=>setDeletePhrase(e.target.value)} placeholder="Delete"/></label><div className="form-actions"><button className="mini-reject" disabled={busy||deletePhrase!=='Delete'} onClick={removeDraft}>Confirm delete</button><button className="secondary" onClick={()=>{setDeleteRow(null);setDeletePhrase('')}}>Cancel</button></div></section>}{preview&&<div className="media-modal-backdrop" onClick={()=>setPreview(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">VERSION PREVIEW</p><h2>{preview.title}</h2><p className="muted">{preview.status} · {previewQuestions.length} questions</p></div><button className="secondary" onClick={()=>setPreview(null)}>Close</button></div>{previewQuestions.length===0?<p className="muted">No questions are attached to this version yet.</p>:previewQuestions.map(q=><article className="learner-question-preview" key={q.id}><b>{q.question_code} · {q.categoryName} · {q.status}</b><p>{q.prompt}</p>{(q.question_options||[]).sort((x,y)=>x.option_key.localeCompare(y.option_key)).map(o=><div key={o.option_key}><b>{o.option_key}.</b> {o.option_text}</div>)}</article>)}</section></div>}</div>;
}

function Learners({ client }) {
 const [rows,setRows]=useState([]),[error,setError]=useState('');
 useEffect(()=>{(async()=>{const {data,error}=await client.from('profiles').select('id,full_name,created_at').order('created_at',{ascending:false}).limit(100);if(error)setError(error.message);setRows(data||[])})()},[]);
 return <div className="page-content"><div className="page-title"><div><p className="eyebrow">USER MANAGEMENT</p><h1>Learners</h1><p className="muted">Learner profiles created on the platform.</p></div><span className="tag">{rows.length} shown</span></div>{error&&<div className="notice error">{error}</div>}<section className="surface table-surface"><div className="section-heading"><h2>Learner accounts</h2></div>{rows.length===0?<EmptyState icon={GraduationCap} title="No learner profiles yet" body="New verified accounts will appear here once registration is enabled."/>:<div className="table-wrap"><table><thead><tr><th>Learner</th><th>Account ID</th><th>Joined</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.full_name||'Learner'}</td><td className="mono">{r.id.slice(0,8)}…</td><td>{new Date(r.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section></div>;
}

function PasswordUpdate({ client, onDone }) {
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setError('');if(password.length<8){setError('Use at least 8 characters.');return}if(password!==confirm){setError('Passwords do not match.');return}setBusy(true);const {error}=await client.auth.updateUser({password});setBusy(false);if(error)setError(error.message);else onDone()}
 return <main className="pending-shell"><form className="pending-card" onSubmit={submit}><div className="brand-mark">E</div><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Set a new password</h1><p className="muted">Choose a new password for your Ekhaya K53 account.</p><label>New password<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required minLength={8} type="password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{error&&<div className="notice error">{error}</div>}<button className="primary full" disabled={busy}>{busy?'Saving…':'Update password'}</button></form></main>;
}

function PendingAdmin({ email, onSignOut }) {
 return <main className="pending-shell"><div className="pending-card"><div className="brand-mark">E</div><span className="tag amber">ACCESS NOT YET ASSIGNED</span><h1>You're signed in.</h1><p className="muted">The account <b>{email}</b> is authenticated, but it does not yet have an Ekhaya platform administrator role.</p><p className="muted">For security, administrator privileges cannot be self-assigned. The Ekhaya owner must approve the first platform-owner account in the database.</p><button className="secondary" onClick={onSignOut}><LogOut size={16}/> Sign out</button></div></main>;
}

function SchoolRegistration({ client, user }) {
  const [name,setName]=useState(''),[slug,setSlug]=useState(''),[slugEdited,setSlugEdited]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  function updateName(value){setName(value);if(!slugEdited)setSlug(value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))}
  async function submit(e){
    e.preventDefault();setError('');
    const clean=slug.toLowerCase().trim();
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean)){setError('Use letters, numbers and single hyphens in the workspace address.');return}
    setBusy(true);
    const {error}=await client.from('schools').insert({name:name.trim(),slug:clean,owner_user_id:user.id,status:'pending',branding:{primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef'}});
    if(error)setError(error.code==='23505'?'That workspace address is already taken. Choose another.':error.message);else window.location.reload();
    setBusy(false);
  }
  return <section className="surface form-grid" style={{maxWidth:760,margin:'24px auto',padding:24}}>
    <div><p className="eyebrow">DRIVING SCHOOL ONBOARDING</p><h2>Register your driving school</h2><p className="muted">Create your school's workspace. New registrations start pending and must be activated by an Ekhaya platform administrator before invitations and learner test assignments are enabled.</p></div>
    <form className="form-grid" onSubmit={submit}>
      <label>Driving school name<input required maxLength={120} value={name} onChange={e=>updateName(e.target.value)} placeholder="e.g. City Driving Academy"/></label>
      <label>Workspace address<input required maxLength={80} value={slug} onChange={e=>setSlug(e.target.value)} placeholder="city-driving-academy"/><small className="muted">Unique workspace slug. You can connect a custom domain later.</small></label>
      {error&&<div className="notice error">{error}</div>}
      <div className="form-actions"><button className="primary" disabled={busy||!name.trim()||!slug.trim()}>{busy?'Submitting…':'Create school workspace'}</button></div>
    </form>
  </section>;
}

function App() {
 const [session,setSession]=useState(null),[loading,setLoading]=useState(true),[deviceReady,setDeviceReady]=useState(false),[schoolBranding,setSchoolBranding]=useState(null),[section,setSection]=useState(()=>{try{return sections.some(s=>s.id===sessionStorage.getItem('k53-admin-section'))?sessionStorage.getItem('k53-admin-section'):'overview'}catch{return 'overview'}}),[stats,setStats]=useState({schools:0,learners:0,questions:0,versions:0}),[admin,setAdmin]=useState(false),[schoolAccess,setSchoolAccess]=useState(null),[workspaceResolved,setWorkspaceResolved]=useState(false),[schoolChoices,setSchoolChoices]=useState([]),[mobileOpen,setMobileOpen]=useState(false),[recovery,setRecovery]=useState(false),[error,setError]=useState(''),[inviteNotice,setInviteNotice]=useState('');
 useEffect(()=>{
   if(!supabase)return;
   const host=window.location.hostname.toLowerCase();
   supabase.rpc('k53_get_school_branding_by_domain',{p_domain:host}).then(({data})=>{if(data?.[0])setSchoolBranding(data[0])}).catch(()=>{});
 },[]);
 useEffect(()=>{
   const favicon=schoolBranding?.favicon_url;
   if(!favicon)return;
   let link=document.querySelector('link[rel~="icon"]');
   if(!link){link=document.createElement('link');link.rel='icon';document.head.appendChild(link)}
   link.href=favicon;
 },[schoolBranding]);
 useEffect(()=>{
   if(!supabase){setLoading(false);return}
   supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false)});
   const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{if(event==='PASSWORD_RECOVERY')setRecovery(true);setSession(next);setLoading(false)});
   return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
  if(!session){setDeviceReady(false);return;}
  let active=true;
  setDeviceReady(false);
  registerCurrentDevice(supabase).then(()=>{if(active)setDeviceReady(true)}).catch(async err=>{
    if(!active)return;
    setError('Secure device access could not be registered: '+(err.message||'Please sign in again.'));
    await supabase.auth.signOut();
    if(active){setSession(null);setDeviceReady(false);}
  });
  return ()=>{active=false};
 },[session?.user?.id]);
 useEffect(()=>{
   if(!session || !deviceReady)return;
   const token=new URLSearchParams(window.location.search).get('invite');
   if(!token)return;
   let active=true;
   (async()=>{const {data,error}=await supabase.functions.invoke('k53-school-invitations',{body:{action:'accept',token}});if(!active)return;if(error||data?.error){setInviteNotice(data?.error||error.message);return;}window.history.replaceState({},'',window.location.pathname);setInviteNotice('Invitation accepted. Opening your school workspace…');window.location.reload();})();
   return ()=>{active=false};
 },[session]);
 useEffect(()=>{
   if(!session || !deviceReady){setWorkspaceResolved(false);return;}
   let active=true;
   setWorkspaceResolved(false);
   (async()=>{
     // Resolve only identity and tenant membership first. Platform-wide exact-count
     // queries can be expensive on a large question bank and must never block a learner.
     const [role,membership]=await Promise.all([
       supabase.from('platform_user_roles').select('role').eq('user_id',session.user.id),
       supabase.from('school_memberships').select('id,school_id,role,status,schools(id,name,slug,status,branding)').eq('user_id',session.user.id).eq('status','active').in('role',['school_owner','school_admin','instructor','learner']).order('created_at',{ascending:true})
     ]);
     if(!active)return;
     console.log('K53 workspace access resolution', { userId: session.user.id, platformRoles: role.data, platformRoleError: role.error?.message, memberships: membership.data, membershipError: membership.error?.message });
     const isPlatformAdmin=!role.error&&(role.data||[]).some(r=>['platform_owner','content_admin','support_admin'].includes(r.role));
     setAdmin(isPlatformAdmin);
     if(role.error)setError('Could not verify platform role: '+role.error.message);
     if(!isPlatformAdmin){
       const choices=(membership.data||[]).filter(m=>m.schools).map(m=>({...m.schools,my_role:m.role}));
       setSchoolChoices(choices);
       setSchoolAccess(current=>choices.find(c=>c.id===current?.id)||choices[0]||null);
       // Learners and school members do not need platform-wide statistics.
       setWorkspaceResolved(true);
       return;
     }
     const [schools,profiles,questions,versions]=await Promise.all([
       supabase.from('schools').select('id',{count:'exact',head:true}),
       supabase.from('profiles').select('id',{count:'exact',head:true}),
       supabase.from('questions').select('id',{count:'exact',head:true}),
       supabase.from('content_versions').select('id',{count:'exact',head:true})
     ]);
     if(!active)return;
     const countResults=[['schools',schools],['learners',profiles],['questions',questions],['content releases',versions]];
     const failedCounts=countResults.filter(([name,result])=>result.error).map(([name,result])=>({name,error:result.error}));
     if(failedCounts.length){console.warn('K53 overview count query failures',failedCounts);setStats({schools:schools.error?'—':schools.count??0,learners:profiles.error?'—':profiles.count??0,questions:questions.error?'—':questions.count??0,versions:versions.error?'—':versions.count??0});}
     else setStats({schools:schools.count??0,learners:profiles.count??0,questions:questions.count??0,versions:versions.count??0});
     setWorkspaceResolved(true);
   })().catch(e=>{if(active){setError(e.message||'Unable to resolve workspace access.');setWorkspaceResolved(true);}});
   return ()=>{active=false};
 },[session?.user?.id,deviceReady]);
 useEffect(()=>{try{sessionStorage.setItem('k53-admin-section',section)}catch{}},[section]);
 async function signOut(){try{await revokeCurrentDevice(supabase)}finally{await supabase.auth.signOut()}}
 if(!isSupabaseConfigured)return <div className="config-screen"><div className="brand-mark">E</div><h1>Connect your K53 workspace</h1><p>Add the Supabase project URL and publishable key as environment variables to run this app.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div>;
 if(loading)return <div className="loading-screen"><div className="brand-mark">E</div><p>Loading your secure workspace…</p></div>;
 if(!session)return <>{new URLSearchParams(window.location.search).has('invite')&&<div className="notice">You have a school invitation. Create an account or sign in using the invited email address, then verify that email to accept it.</div>}<AuthScreen branding={schoolBranding}/></>;
 if(!workspaceResolved)return <div className="loading-screen"><div className="brand-mark">E</div><p>Loading your K53 workspace…</p></div>;
 if(recovery)return <PasswordUpdate client={supabase} onDone={async()=>{setRecovery(false);await supabase.auth.signOut()}}/>;
 if(!admin && schoolAccess?.my_role==='learner')return <><LearnerPortal client={supabase} user={session.user} onSignOut={signOut} membershipConfirmed={true} branding={{...(schoolAccess.branding||{}),school_id:schoolAccess.id,school_name:schoolAccess.name}}/>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}</>;
 if(!admin && schoolAccess)return <div className="app-shell"><aside className="sidebar"><div className="side-brand"><div className="brand-mark small">E</div><span><b>{schoolAccess.name}</b><small>K53 SCHOOL WORKSPACE</small>{schoolChoices.length>1&&<select aria-label="Switch driving school" className="school-switcher" value={schoolAccess.id} onChange={e=>setSchoolAccess(schoolChoices.find(s=>s.id===e.target.value)||schoolAccess)}>{schoolChoices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}</span></div><div className="side-label">SCHOOL</div><nav><div className="nav-item active">{schoolAccess.my_role==='instructor'?<Users size={18}/>:<School size={18}/>}{schoolAccess.my_role==='instructor'?'Instructor workspace':'Owner dashboard'}</div></nav><div className="sidebar-bottom"><div className="side-user"><span className="avatar">{session.user.email.slice(0,1).toUpperCase()}</span><span><b>{session.user.email}</b><small>{schoolAccess.my_role.replace('_',' ')}</small></span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sign out</button></div></aside><main className="main-area"><header className="topbar"><div className="breadcrumbs">Ekhaya K53 <ChevronRight size={14}/><b>School dashboard</b></div><span className="live-indicator">● Connected</span></header>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}{schoolAccess.status==='pending'&&<div className="notice amber">Your school workspace is awaiting Ekhaya activation. You can prepare your school profile, but invitations and learner test assignments are unavailable until approval.</div>}{schoolAccess.my_role==='instructor'?<InstructorWorkspace client={supabase} school={schoolAccess} user={session.user}/>:<SchoolDashboard client={supabase} school={schoolAccess}/>}<footer className="app-footer">Ekhaya K53 · School workspace <span>Development workspace · Not a production deployment</span></footer></main></div>;
 if(!admin)return <><SchoolRegistration client={supabase} user={session.user}/><LearnerPortal client={supabase} user={session.user} onSignOut={signOut} branding={schoolBranding}/>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}</>
 const current=sections.find(s=>s.id===section)||sections[0];
 return <div className="app-shell">
   <aside className={'sidebar '+(mobileOpen?'open':'')}><div className="side-brand"><div className="brand-mark small">E</div><span><b>EKHAYA</b><small>K53 PLATFORM</small></span><button className="mobile-close" onClick={()=>setMobileOpen(false)}><X size={18}/></button></div>
    <div className="side-label">WORKSPACE</div><nav>{sections.map(s=><button key={s.id} className={'nav-item '+(section===s.id?'active':'')} onClick={()=>{setError('');setSection(s.id);setMobileOpen(false)}}><s.icon size={18}/>{s.label}{section===s.id&&<ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
    <div className="sidebar-bottom"><div className="side-user"><span className="avatar">{session.user.email.slice(0,1).toUpperCase()}</span><span><b>{session.user.email}</b><small>Platform administrator</small></span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sign out</button></div>
   </aside>
   {mobileOpen&&<button className="scrim" onClick={()=>setMobileOpen(false)} aria-label="Close menu"/>}
   <main className="main-area"><header className="topbar"><button className="mobile-menu" onClick={()=>setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumbs">Ekhaya K53 <ChevronRight size={14}/><b>{current.label}</b></div><div className="topbar-right"><span className="live-indicator">● Connected</span><button className="icon-button" title="Settings"><Settings size={18}/></button></div></header>
    {inviteNotice&&<div className="notice success">{inviteNotice}</div>}{error&&<div className="notice error global-error">{error}</div>}
    {section==='overview'&&<Overview stats={stats} email={session.user.email}/>}
    {section==='schools'&&<Schools client={supabase}/>}
    {section==='content'&&<ContentManager client={supabase}/>}
    {section==='tests'&&<TestBuilderZero client={supabase} user={session.user}/>}
    {section==='versions'&&<Versions client={supabase}/>}
    {section==='learners'&&<Learners client={supabase}/>}
    <footer className="app-footer">Ekhaya Technologies · K53 Platform <span>Development workspace · Not a production deployment</span></footer>
   </main>
 </div>;
}


function PublicK53Home(){return <div className="k53-public-home"><header className="k53-public-nav"><a className="k53-logo" href="/"><span className="k53-road-logo">〽</span><span><b>Ekhaya <em>K53</em></b><small>Driving School Platform</small></span></a><nav><a href="#schools">For Driving Schools</a><a href="#learners">For Learners</a><a href="#features">Features</a><a href="#how">How It Works</a><a href="#pricing">Pricing</a></nav><a className="k53-sign" href="/?signin=1">Sign In</a><a className="k53-cta" href="/?signup=school">Get Started</a></header><section className="k53-hero"><div className="k53-copy"><label>🚘 THE COMPLETE K53 PLATFORM FOR DRIVING SCHOOLS</label><h1>Run Your Driving School Online with <em>Ekhaya K53</em></h1><p>Manage learners, deliver K53 study content, create tests, track progress and know when your learners are ready for the official K53 test.</p><ul><li>K53 learning & practice</li><li>Learner & class management</li><li>Test creation & assignment</li><li>Progress & readiness tracking</li></ul><div className="k53-actions"><a className="k53-cta" href="/?signup=school">Register Your Driving School →</a><a className="k53-sign" href="/practice">▷ See It In Action</a></div></div><div className="k53-dashboard-art"><div className="k53-dash-head"><b>〽 Ekhaya <em>K53</em></b><span>Driving School Dashboard</span><small>Your school at a glance · Sample preview</small></div><div className="k53-metrics"><article><small>Active learners</small><strong>142</strong><i>↗ +12%</i></article><article><small>Tests assigned</small><strong>28</strong><i>↗ +33%</i></article><article><small>Tests completed</small><strong>126</strong><i>↗ +29%</i></article><article><small>Average score</small><strong>88%</strong><i>↗ +6%</i></article></div><div className="k53-panels"><article><b>Learner Readiness</b><div className="k53-ring"><strong>76%</strong><small>Test Ready</small></div><p>🟢 Ready　🟡 Nearly ready　🟠 Improving</p></article><article><b>Practice Progress <i>↗18%</i></b><div className="k53-bars">{[25,38,44,58,69,82,95].map((h,i)=><span key={i} style={{height:h+'%'}}/>)}</div><small>Practice scores improving</small></article></div><div className="k53-activity"><b>◷ Recent Activity</b><p>🟢 Learner completed practice test <strong>92%</strong></p><p>🟣 New learner registered <strong>Today</strong></p><p>🔵 Test assigned <strong>Code 10</strong></p></div><aside className="k53-phone"><b>Ekhaya <em>K53</em></b><div>🚘<h3>K53 Practice</h3></div><p>📘 Study Material　›</p><p>☑ Practice Tests　›</p><p>▥ My Progress　›</p></aside></div></section><section className="k53-feature-strip" id="features"><div>🎓 <b>K53-Aligned Content</b><small>Study, practice and test with questions based on K53 learning material.</small></div><div>▥ <b>Track Learner Progress</b><small>See performance, improvement and readiness at a glance.</small></div><div>♙ <b>Manage Learners & Tests</b><small>Register learners, create tests and assign them with ease.</small></div><div>🏅 <b>Know Who’s Ready</b><small>Identify learners ready for their official K53 test.</small></div></section><section className="k53-home-bottom" id="schools"><h2>One platform. Better prepared learners.</h2><p>Bring your driving school’s learning, assessments and progress into one digital workspace.</p><a className="k53-cta" href="/?signup=school">Get Your School Started →</a></section></div>}
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowRight, BookOpen, Building2, CheckCircle2, ChevronRight, ClipboardCheck,
  CircleHelp, Clock3, GraduationCap, LayoutDashboard, Library, LogOut,
  Menu, Plus, School, Settings, ShieldCheck, Users, X
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabase';
import './styles.css';
import LearnerPortal from './LearnerPortal';
import PublicPractice from './PublicPractice';
import ContentManager from './ContentManager';
import TestBuilderZero from './TestBuilderZero';
import SchoolBranding from './SchoolBranding';
import SchoolDashboard from './SchoolDashboard';
import InstructorWorkspace from './InstructorWorkspace';
import { registerCurrentDevice, revokeCurrentDevice } from './deviceSession';

const sections = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'schools', label: 'Driving schools', icon: Building2 },
  { id: 'content', label: 'Question bank', icon: Library },
  { id: 'tests', label: 'Test Builder', icon: ClipboardCheck },
  { id: 'versions', label: 'Content versions', icon: BookOpen },
  { id: 'learners', label: 'Learners', icon: Users }
];

function AuthScreen({ branding }) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function resendVerification() {
    setBusy(true); setError(''); setMessage('');
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) throw new Error('Enter your email address first.');
      const { error } = await supabase.auth.resend({ type: 'signup', email: cleanEmail, options: { emailRedirectTo: window.location.origin + window.location.search } });
      if (error) throw error;
      setMessage('If this account still needs verification, a new verification email has been requested. Check your inbox and spam folder.');
    } catch (e) { setError(e.message || 'Unable to request a verification email.'); }
    finally { setBusy(false); }
  }

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin });
        if (error) throw error;
        setMessage('If an account exists for this email, a password reset link has been sent.');
        setMode('signin');
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.origin + window.location.search }
        });
        if (error) throw error;
        setMessage('Account created. Check your email for the verification link, then sign in.');
        setMode('signin');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw error;
      }
    } catch (e) { setError(e.message || 'Unable to complete authentication.'); }
    finally { setBusy(false); }
  }

  return <main className="auth-shell" style={branding?{"--school-primary":branding.primary_color,"--school-secondary":branding.secondary_color,"--school-accent":branding.accent_color}:undefined}>
    <section className="auth-brand">
      <div className="brand-mark">{branding?.logo_url?<img src={branding.logo_url} alt="" />:(branding?.school_name||"E").slice(0,1)}</div>
      <p className="eyebrow">{branding?.school_name||"EKHAYA TECHNOLOGIES"}</p>
      <h1>Learn with confidence.<br/><span>Drive with purpose.</span></h1>
      <p className="muted lead">A smarter home for South African learner drivers and driving schools.</p>
      <div className="auth-points">
        <div><ShieldCheck size={18}/> Secure learner accounts</div>
        <div><BookOpen size={18}/> Structured K53 preparation</div>
        <div><Activity size={18}/> Progress that follows the learner</div>
      </div>
    </section>
    <section className="auth-panel">
      <div className="panel-top"><span className="eyebrow">K53 LEARNING PLATFORM</span><span className="status-dot">Secure access</span></div>
      <h2>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
      <p className="muted">{mode === 'signin' ? 'Sign in to continue to your learning workspace.' : 'Create an account to start your K53 journey.'}</p>
      <form onSubmit={submit} className="stack">
        {mode === 'signup' && <label>Full name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/></label>}
        <label>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
        {mode !== 'reset' && <label>Password<input required minLength={8} type="password" autoComplete={mode==='signin'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label>}
        {error && <div className="notice error">{error}</div>}
        {message && <div className="notice success">{message}</div>}
        <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : mode==='signin'?'Sign in':mode==='reset'?'Send reset link':'Create account'} <ArrowRight size={17}/></button>
      </form>
      <div className="auth-switch">{mode==='signin'?'New to Ekhaya K53?':mode==='reset'?'Remembered your password?':'Already registered?'} <button className="text-button" onClick={()=>{setMode(mode==='signin'?'signup':'signin');setError('');setMessage('')}}>{mode==='signin'?'Create an account':'Sign in'}</button>{mode==='signin'&&<div style={{marginTop:12}}><button type="button" className="text-button" onClick={()=>{setMode('reset');setError('');setMessage('')}}>Forgot password?</button><div style={{marginTop:8}}><button type="button" className="text-button" disabled={busy} onClick={resendVerification}>Resend verification email</button></div></div>}</div>
      <p className="fine-print">Your account is protected by Supabase authentication. Platform administration is restricted to approved Ekhaya administrators.</p>
    </section>
  </main>;
}

function Stat({ label, value, note, icon: Icon }) {
  return <article className="stat-card"><div className="stat-icon"><Icon size={19}/></div><p>{label}</p><strong>{value}</strong><small>{note}</small></article>;
}

function EmptyState({ icon: Icon=CircleHelp, title, body }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={22}/></div><h3>{title}</h3><p>{body}</p></div>;
}

function Overview({ stats, email }) {
  return <div className="page-content">
    <div className="welcome-row"><div><p className="eyebrow">PLATFORM OVERVIEW</p><h1>Good to see you.</h1><p className="muted">Your Ekhaya K53 workspace is ready for its next build milestone.</p></div><div className="user-pill"><span className="avatar">{(email||'E').slice(0,1).toUpperCase()}</span><span>{email}</span></div></div>
    <div className="stats-grid">
      <Stat label="Driving schools" value={stats.schools} note="Registered on platform" icon={School}/>
      <Stat label="Learner accounts" value={stats.learners} note="Profiles created" icon={GraduationCap}/>
      <Stat label="Questions" value={stats.questions} note="In the central question bank" icon={CircleHelp}/>
      <Stat label="Content versions" value={stats.versions} note="Drafts and published releases" icon={BookOpen}/>
    </div>
    <div className="content-grid">
      <section className="surface wide"><div className="section-heading"><div><p className="eyebrow">BUILD STATUS</p><h2>Platform foundation</h2></div><span className="tag green">Database connected</span></div>
        {['Authentication and learner profiles','Driving school tenancy and memberships','Central question bank and content versioning','Private answer-key storage','Learner test history and entitlement records'].map((v,i)=><div className="check-row" key={v}><CheckCircle2 size={18}/><span>{v}</span><small>Foundation ready</small></div>)}
      </section>
      <section className="surface"><p className="eyebrow">NEXT UP</p><h2>Continue building</h2><div className="next-list"><div><span className="number">01</span><span><b>Import K53 content</b><small>Question bank, signs and diagrams</small></span></div><div><span className="number">02</span><span><b>Learner test experience</b><small>Study, timed tests and results</small></span></div><div><span className="number">03</span><span><b>School workspaces</b><small>Owners, instructors and learners</small></span></div></div></section>
    </div>
  </div>;
}

function Schools({ client }) {
  const [rows,setRows]=useState([]), [loading,setLoading]=useState(true), [show,setShow]=useState(false), [name,setName]=useState(''), [slug,setSlug]=useState(''), [error,setError]=useState(''), [selected,setSelected]=useState(null);
  async function load(){setLoading(true);const {data,error}=await client.from('schools').select('id,name,slug,status,branding,created_at').order('created_at',{ascending:false});if(error)setError(error.message);else setRows(data||[]);setLoading(false)}
 useEffect(()=>{
  const invalidate=()=>{
   setDeviceReady(false);setWorkspaceResolved(false);
   setError('K53 access was moved to another device or the device lease expired. Sign in again to reclaim access.');
   supabase.auth.signOut().then(()=>setSession(null));
  };
  window.addEventListener('k53-device-session-replaced',invalidate);
  window.addEventListener('k53-device-session-invalid',invalidate);
  return ()=>{window.removeEventListener('k53-device-session-replaced',invalidate);window.removeEventListener('k53-device-session-invalid',invalidate)};
 },[]);
  useEffect(()=>{load()},[]);
  async function create(e){e.preventDefault();setError('');const {data:userData}=await client.auth.getUser();const {error}=await client.from('schools').insert({name:name.trim(),slug:slug.trim().toLowerCase().replace(/[^a-z0-9-]/g,'-'),owner_user_id:userData.user.id,status:'pending',branding:{primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef'}});if(error){setError(error.message);return}setName('');setSlug('');setShow(false);load()}
  async function changeStatus(row){const next=row.status==='active'?'suspended':'active';if(!window.confirm((next==='active'?'Activate ':'Suspend ')+row.name+'?'))return;const {error}=await client.rpc('k53_admin_set_school_status',{p_school_id:row.id,p_status:next});if(error)setError(error.message);else load()}
  if(selected)return <SchoolBranding client={client} school={selected} onSaved={school=>{setSelected(school);load()}}/>;
  return <div className="page-content"><div className="page-title"><div><p className="eyebrow">TENANT MANAGEMENT</p><h1>Driving schools</h1><p className="muted">Manage independent school workspaces, branding and custom domains.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> Add school</button></div>
    {show&&<form className="surface form-grid" onSubmit={create}><label>School name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. City Driving Academy"/></label><label>Workspace slug<input required value={slug} onChange={e=>setSlug(e.target.value)} placeholder="city-driving-academy"/></label><div className="form-actions"><button className="primary">Create workspace</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}
    {error&&<div className="notice error">{error}</div>}
    <section className="surface table-surface"><div className="section-heading"><h2>Registered schools</h2><span className="tag">{rows.length} total</span></div>{loading?<p className="muted">Loading schools…</p>:rows.length===0?<EmptyState icon={Building2} title="No schools registered yet" body="Create the first driving school workspace to begin testing tenant onboarding."/>:<div className="table-wrap"><table><thead><tr><th>School</th><th>Workspace</th><th>Status</th><th>Branding</th><th>Access</th><th>Created</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td className="mono">{r.slug}</td><td><span className={'tag '+(r.status==='active'?'green':'')}>{r.status}</span></td><td><button className="secondary small-button" onClick={()=>setSelected(r)}>Manage branding & domain</button></td><td><div className="row-actions"><button className={r.status==='active'?'secondary small-button':'primary small-button'} onClick={()=>changeStatus(r)}>{r.status==='active'?'Suspend':'Activate'}</button><button className="secondary small-button" disabled={r.status!=='active'} onClick={async()=>{const email=window.prompt('Enter the school administrator login email:');if(!email)return;setError('');const {data,error}=await client.functions.invoke('k53-school-invitations',{body:{action:'create',school_id:r.id,email:email.trim().toLowerCase(),role:'school_admin'}});if(error||data?.error){setError(data?.error||error.message||'Could not create school admin invitation');return;}window.alert(data?.message+'\\n\\nSecure setup link:\\n'+data.invite_url);}}>{r.status==='active'?'Set up school admin login':'Activate school to invite admin'}</button></div></td><td>{new Date(r.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section>
  </div>;
}

function Content({ client }) {
  const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState(0),[show,setShow]=useState(false),[code,setCode]=useState(''),[title,setTitle]=useState(''),[error,setError]=useState(''),[recovery,setRecovery]=useState(false);
  async function load(){const [c,v,q]=await Promise.all([client.from('content_categories').select('id,code,name,is_active').order('name'),client.from('content_versions').select('id,version_code,title,status,created_at').order('created_at',{ascending:false}),client.from('questions').select('id',{count:'exact',head:true})]);if(c.error||v.error||q.error)setError(c.error?.message||v.error?.message||q.error?.message);setCategories(c.data||[]);setVersions(v.data||[]);setQuestions(q.count||0)}
  useEffect(()=>{load()},[]);
  async function addCategory(e){e.preventDefault();setError('');const {error}=await client.from('content_categories').insert({code:code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'_'),name:title.trim()});if(error)setError(error.message);else{setCode('');setTitle('');setShow(false);load()}}
  return <div className="page-content"><div className="page-title"><div><p className="eyebrow">CENTRAL CONTENT</p><h1>Question bank</h1><p className="muted">Ekhaya owns and publishes the verified K53 learning content used by learners and schools.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> Add category</button></div>
    <div className="mini-stats"><div><b>{categories.length}</b><span>Categories</span></div><div><b>{questions}</b><span>Questions</span></div><div><b>{versions.length}</b><span>Content versions</span></div></div>
    {show&&<form className="surface form-grid" onSubmit={addCategory}><label>Category code<input required value={code} onChange={e=>setCode(e.target.value)} placeholder="ROAD_SIGNS"/></label><label>Category name<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Road signs"/></label><div className="form-actions"><button className="primary">Save category</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}
    {error&&<div className="notice error">{error}</div>}
    <div className="content-grid"><section className="surface"><div className="section-heading"><h2>Categories</h2><span className="tag">{categories.length}</span></div>{categories.length===0?<EmptyState icon={Library} title="No categories yet" body="Add categories to organise the K53 question bank."/>:categories.map(c=><div className="list-row" key={c.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{c.name}</b><small className="mono">{c.code}</small></span><span className="tag">{c.is_active?'Active':'Inactive'}</span></div>)}</section>
    <section className="surface"><div className="section-heading"><h2>Content versions</h2><span className="tag">{versions.length}</span></div>{versions.length===0?<EmptyState icon={Clock3} title="No versions created" body="Versioning keeps published K53 content consistent across learner tests."/>:versions.map(v=><div className="list-row" key={v.id}><div className="category-icon"><BookOpen size={17}/></div><span><b>{v.title}</b><small className="mono">{v.version_code}</small></span><span className="tag">{v.status}</span></div>)}</section></div>
  </div>;
}

function Versions({ client }) {
 const [rows,setRows]=useState([]),[show,setShow]=useState(false),[title,setTitle]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState(null),[previewQuestions,setPreviewQuestions]=useState([]),[deleteRow,setDeleteRow]=useState(null),[deletePhrase,setDeletePhrase]=useState(''),[selected,setSelected]=useState(null);
 async function load(){setError('');const {data,error}=await client.from('content_versions').select('id,version_code,title,status,created_at').order('created_at',{ascending:false}).limit(50);if(error){setError('Could not load content versions: '+error.message);setRows([]);return;}setRows(data||[]);}
 useEffect(()=>{load()},[]);
 async function add(e){e.preventDefault();setError('');const {data:user}=await client.auth.getUser();const internalCode='CONTENT-'+Date.now().toString(36).toUpperCase();const {error}=await client.from('content_versions').insert({version_code:internalCode,title:title.trim(),created_by:user.user.id,status:'draft'});if(error)setError(error.message);else{setTitle('');setShow(false);setNotice('Draft content version created.');load()}}
 async function openPreview(row){setBusy(true);setError('');setPreview(null);setPreviewQuestions([]);try{if(!row?.id)throw new Error('Select one content version to preview.');const selectedVersionId=row.id;const {data:qs,error:qe}=await client.from('questions').select('id,question_code,prompt,status,category_id,content_version_id').eq('content_version_id',selectedVersionId).order('question_code').limit(100);if(qe)throw qe;const ids=(qs||[]).map(q=>q.id);let options=[];if(ids.length){const {data:opts,error:oe}=await client.from('question_options').select('id,question_id,option_key,option_text').in('question_id',ids).order('display_order');if(oe)throw oe;options=opts||[]}const {data:cats,error:ce}=await client.from('content_categories').select('id,name').limit(100);if(ce)throw ce;const catMap=new Map((cats||[]).map(c=>[c.id,c.name]));const optionMap={};options.forEach(o=>(optionMap[o.question_id]||(optionMap[o.question_id]=[])).push(o));setPreview(row);setPreviewQuestions((qs||[]).filter(q=>q.content_version_id===selectedVersionId).map(q=>({...q,categoryName:catMap.get(q.category_id)||'—',question_options:optionMap[q.id]||[]})));}catch(e){setError(e.message||'Could not load version preview.')}finally{setBusy(false)}}
 async function publish(row){if(!window.confirm('Publish “'+row.title+'”? This makes its verified content available for test authoring.'))return;setBusy(true);setError('');try{const {error}=await client.rpc('k53_admin_publish_content_version',{p_version_id:row.id});if(error)throw error;setNotice('Content version published.');await load()}catch(e){setError(e.message||'Publish failed.')}finally{setBusy(false)}}
 async function removeDraft(){if(!deleteRow||deletePhrase!=='Delete')return;setBusy(true);setError('');try{if(!['draft','review'].includes(deleteRow.status))throw new Error('Only draft or review versions can be deleted.');const {error}=await client.from('content_versions').delete().eq('id',deleteRow.id).in('status',['draft','review']);if(error)throw error;setNotice('Draft content version deleted.');setDeleteRow(null);setDeletePhrase('');await load()}catch(e){setError(e.message||'Delete failed.')}finally{setBusy(false)}}
 return <div className="page-content"><div className="page-title"><div><p className="eyebrow">RELEASE MANAGEMENT</p><h1>Content releases</h1><p className="muted">Prepare, review and publish controlled question-bank releases.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> New version</button></div>{error&&<div className="notice error">{error}</div>}{notice&&<div className="notice success">{notice}</div>}{show&&<form className="surface form-grid" onSubmit={add}><label>Version title<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="K53 Learning Content 2027.1"/></label><div className="form-actions"><button className="primary">Create draft</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}<section className="surface table-surface"><div className="section-heading"><h2>Choose one version</h2><span className="tag">{rows.length}</span></div>{rows.length===0?<EmptyState icon={BookOpen} title="No content versions" body="Create a draft version before importing questions."/>:<div className="table-wrap"><table><thead><tr><th>Content release name</th><th>Status</th><th>Created</th><th>Select</th></tr></thead><tbody>{rows.map(v=><tr key={v.id}><td><b>{v.title}</b></td><td><span className="tag">{v.status}</span></td><td>{new Date(v.created_at).toLocaleDateString()}</td><td><button type="button" className={selected?.id===v.id?'primary small-button':'secondary small-button'} onClick={()=>setSelected(v)}>{selected?.id===v.id?'Selected':'Select'}</button></td></tr>)}</tbody></table></div>}</section>{selected&&<section className="surface"><div className="section-heading"><div><h2>{selected.title}</h2><p className="muted">{selected.status} · {new Date(selected.created_at).toLocaleDateString()}</p></div><div className="button-row"><button type="button" className="secondary" disabled={busy} onClick={()=>openPreview(selected)}>Preview</button>{['draft','review'].includes(selected.status)&&<><button type="button" className="primary" disabled={busy} onClick={()=>publish(selected)}>Publish</button><button type="button" className="secondary" disabled={busy} onClick={()=>{setDeleteRow(selected);setDeletePhrase('')}}>Delete</button></>}</div></div></section>}{deleteRow&&<section className="surface"><h3>Confirm draft deletion</h3><p>Delete <b>{deleteRow.title}</b>? This action cannot be undone.</p><label>Type <b>Delete</b> to confirm<input value={deletePhrase} onChange={e=>setDeletePhrase(e.target.value)} placeholder="Delete"/></label><div className="form-actions"><button className="mini-reject" disabled={busy||deletePhrase!=='Delete'} onClick={removeDraft}>Confirm delete</button><button className="secondary" onClick={()=>{setDeleteRow(null);setDeletePhrase('')}}>Cancel</button></div></section>}{preview&&<div className="media-modal-backdrop" onClick={()=>setPreview(null)}><section className="media-modal" onClick={e=>e.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">VERSION PREVIEW</p><h2>{preview.title}</h2><p className="muted">{preview.status} · {previewQuestions.length} questions</p></div><button className="secondary" onClick={()=>setPreview(null)}>Close</button></div>{previewQuestions.length===0?<p className="muted">No questions are attached to this version yet.</p>:previewQuestions.map(q=><article className="learner-question-preview" key={q.id}><b>{q.question_code} · {q.categoryName} · {q.status}</b><p>{q.prompt}</p>{(q.question_options||[]).sort((x,y)=>x.option_key.localeCompare(y.option_key)).map(o=><div key={o.option_key}><b>{o.option_key}.</b> {o.option_text}</div>)}</article>)}</section></div>}</div>;
}

function Learners({ client }) {
 const [rows,setRows]=useState([]),[error,setError]=useState('');
 useEffect(()=>{(async()=>{const {data,error}=await client.from('profiles').select('id,full_name,created_at').order('created_at',{ascending:false}).limit(100);if(error)setError(error.message);setRows(data||[])})()},[]);
 return <div className="page-content"><div className="page-title"><div><p className="eyebrow">USER MANAGEMENT</p><h1>Learners</h1><p className="muted">Learner profiles created on the platform.</p></div><span className="tag">{rows.length} shown</span></div>{error&&<div className="notice error">{error}</div>}<section className="surface table-surface"><div className="section-heading"><h2>Learner accounts</h2></div>{rows.length===0?<EmptyState icon={GraduationCap} title="No learner profiles yet" body="New verified accounts will appear here once registration is enabled."/>:<div className="table-wrap"><table><thead><tr><th>Learner</th><th>Account ID</th><th>Joined</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.full_name||'Learner'}</td><td className="mono">{r.id.slice(0,8)}…</td><td>{new Date(r.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section></div>;
}

function PasswordUpdate({ client, onDone }) {
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setError('');if(password.length<8){setError('Use at least 8 characters.');return}if(password!==confirm){setError('Passwords do not match.');return}setBusy(true);const {error}=await client.auth.updateUser({password});setBusy(false);if(error)setError(error.message);else onDone()}
 return <main className="pending-shell"><form className="pending-card" onSubmit={submit}><div className="brand-mark">E</div><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Set a new password</h1><p className="muted">Choose a new password for your Ekhaya K53 account.</p><label>New password<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required minLength={8} type="password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{error&&<div className="notice error">{error}</div>}<button className="primary full" disabled={busy}>{busy?'Saving…':'Update password'}</button></form></main>;
}

function PendingAdmin({ email, onSignOut }) {
 return <main className="pending-shell"><div className="pending-card"><div className="brand-mark">E</div><span className="tag amber">ACCESS NOT YET ASSIGNED</span><h1>You're signed in.</h1><p className="muted">The account <b>{email}</b> is authenticated, but it does not yet have an Ekhaya platform administrator role.</p><p className="muted">For security, administrator privileges cannot be self-assigned. The Ekhaya owner must approve the first platform-owner account in the database.</p><button className="secondary" onClick={onSignOut}><LogOut size={16}/> Sign out</button></div></main>;
}

function SchoolRegistration({ client, user }) {
  const [name,setName]=useState(''),[slug,setSlug]=useState(''),[slugEdited,setSlugEdited]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  function updateName(value){setName(value);if(!slugEdited)setSlug(value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))}
  async function submit(e){
    e.preventDefault();setError('');
    const clean=slug.toLowerCase().trim();
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean)){setError('Use letters, numbers and single hyphens in the workspace address.');return}
    setBusy(true);
    const {error}=await client.from('schools').insert({name:name.trim(),slug:clean,owner_user_id:user.id,status:'pending',branding:{primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef'}});
    if(error)setError(error.code==='23505'?'That workspace address is already taken. Choose another.':error.message);else window.location.reload();
    setBusy(false);
  }
  return <section className="surface form-grid" style={{maxWidth:760,margin:'24px auto',padding:24}}>
    <div><p className="eyebrow">DRIVING SCHOOL ONBOARDING</p><h2>Register your driving school</h2><p className="muted">Create your school's workspace. New registrations start pending and must be activated by an Ekhaya platform administrator before invitations and learner test assignments are enabled.</p></div>
    <form className="form-grid" onSubmit={submit}>
      <label>Driving school name<input required maxLength={120} value={name} onChange={e=>updateName(e.target.value)} placeholder="e.g. City Driving Academy"/></label>
      <label>Workspace address<input required maxLength={80} value={slug} onChange={e=>setSlug(e.target.value)} placeholder="city-driving-academy"/><small className="muted">Unique workspace slug. You can connect a custom domain later.</small></label>
      {error&&<div className="notice error">{error}</div>}
      <div className="form-actions"><button className="primary" disabled={busy||!name.trim()||!slug.trim()}>{busy?'Submitting…':'Create school workspace'}</button></div>
    </form>
  </section>;
}

function App() {
 const [session,setSession]=useState(null),[loading,setLoading]=useState(true),[deviceReady,setDeviceReady]=useState(false),[schoolBranding,setSchoolBranding]=useState(null),[section,setSection]=useState(()=>{try{return sections.some(s=>s.id===sessionStorage.getItem('k53-admin-section'))?sessionStorage.getItem('k53-admin-section'):'overview'}catch{return 'overview'}}),[stats,setStats]=useState({schools:0,learners:0,questions:0,versions:0}),[admin,setAdmin]=useState(false),[schoolAccess,setSchoolAccess]=useState(null),[workspaceResolved,setWorkspaceResolved]=useState(false),[schoolChoices,setSchoolChoices]=useState([]),[mobileOpen,setMobileOpen]=useState(false),[recovery,setRecovery]=useState(false),[error,setError]=useState(''),[inviteNotice,setInviteNotice]=useState('');
 useEffect(()=>{
   if(!supabase)return;
   const host=window.location.hostname.toLowerCase();
   supabase.rpc('k53_get_school_branding_by_domain',{p_domain:host}).then(({data})=>{if(data?.[0])setSchoolBranding(data[0])}).catch(()=>{});
 },[]);
 useEffect(()=>{
   const favicon=schoolBranding?.favicon_url;
   if(!favicon)return;
   let link=document.querySelector('link[rel~="icon"]');
   if(!link){link=document.createElement('link');link.rel='icon';document.head.appendChild(link)}
   link.href=favicon;
 },[schoolBranding]);
 useEffect(()=>{
   if(!supabase){setLoading(false);return}
   supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false)});
   const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{if(event==='PASSWORD_RECOVERY')setRecovery(true);setSession(next);setLoading(false)});
   return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
  if(!session){setDeviceReady(false);return;}
  let active=true;
  setDeviceReady(false);
  registerCurrentDevice(supabase).then(()=>{if(active)setDeviceReady(true)}).catch(async err=>{
    if(!active)return;
    setError('Secure device access could not be registered: '+(err.message||'Please sign in again.'));
    await supabase.auth.signOut();
    if(active){setSession(null);setDeviceReady(false);}
  });
  return ()=>{active=false};
 },[session?.user?.id]);
 useEffect(()=>{
   if(!session || !deviceReady)return;
   const token=new URLSearchParams(window.location.search).get('invite');
   if(!token)return;
   let active=true;
   (async()=>{const {data,error}=await supabase.functions.invoke('k53-school-invitations',{body:{action:'accept',token}});if(!active)return;if(error||data?.error){setInviteNotice(data?.error||error.message);return;}window.history.replaceState({},'',window.location.pathname);setInviteNotice('Invitation accepted. Opening your school workspace…');window.location.reload();})();
   return ()=>{active=false};
 },[session]);
 useEffect(()=>{
   if(!session || !deviceReady){setWorkspaceResolved(false);return;}
   let active=true;
   setWorkspaceResolved(false);
   (async()=>{
     // Resolve only identity and tenant membership first. Platform-wide exact-count
     // queries can be expensive on a large question bank and must never block a learner.
     const [role,membership]=await Promise.all([
       supabase.from('platform_user_roles').select('role').eq('user_id',session.user.id),
       supabase.from('school_memberships').select('id,school_id,role,status,schools(id,name,slug,status,branding)').eq('user_id',session.user.id).eq('status','active').in('role',['school_owner','school_admin','instructor','learner']).order('created_at',{ascending:true})
     ]);
     if(!active)return;
     console.log('K53 workspace access resolution', { userId: session.user.id, platformRoles: role.data, platformRoleError: role.error?.message, memberships: membership.data, membershipError: membership.error?.message });
     const isPlatformAdmin=!role.error&&(role.data||[]).some(r=>['platform_owner','content_admin','support_admin'].includes(r.role));
     setAdmin(isPlatformAdmin);
     if(role.error)setError('Could not verify platform role: '+role.error.message);
     if(!isPlatformAdmin){
       const choices=(membership.data||[]).filter(m=>m.schools).map(m=>({...m.schools,my_role:m.role}));
       setSchoolChoices(choices);
       setSchoolAccess(current=>choices.find(c=>c.id===current?.id)||choices[0]||null);
       // Learners and school members do not need platform-wide statistics.
       setWorkspaceResolved(true);
       return;
     }
     const [schools,profiles,questions,versions]=await Promise.all([
       supabase.from('schools').select('id',{count:'exact',head:true}),
       supabase.from('profiles').select('id',{count:'exact',head:true}),
       supabase.from('questions').select('id',{count:'exact',head:true}),
       supabase.from('content_versions').select('id',{count:'exact',head:true})
     ]);
     if(!active)return;
     const countResults=[['schools',schools],['learners',profiles],['questions',questions],['content releases',versions]];
     const failedCounts=countResults.filter(([name,result])=>result.error).map(([name,result])=>({name,error:result.error}));
     if(failedCounts.length){console.warn('K53 overview count query failures',failedCounts);setStats({schools:schools.error?'—':schools.count??0,learners:profiles.error?'—':profiles.count??0,questions:questions.error?'—':questions.count??0,versions:versions.error?'—':versions.count??0});}
     else setStats({schools:schools.count??0,learners:profiles.count??0,questions:questions.count??0,versions:versions.count??0});
     setWorkspaceResolved(true);
   })().catch(e=>{if(active){setError(e.message||'Unable to resolve workspace access.');setWorkspaceResolved(true);}});
   return ()=>{active=false};
 },[session?.user?.id,deviceReady]);
 useEffect(()=>{try{sessionStorage.setItem('k53-admin-section',section)}catch{}},[section]);
 async function signOut(){try{await revokeCurrentDevice(supabase)}finally{await supabase.auth.signOut()}}
 if(!isSupabaseConfigured)return <div className="config-screen"><div className="brand-mark">E</div><h1>Connect your K53 workspace</h1><p>Add the Supabase project URL and publishable key as environment variables to run this app.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div>;
 if(loading)return <div className="loading-screen"><div className="brand-mark">E</div><p>Loading your secure workspace…</p></div>;
 if(!session)return <>{new URLSearchParams(window.location.search).has('invite')&&<div className="notice">You have a school invitation. Create an account or sign in using the invited email address, then verify that email to accept it.</div>}<AuthScreen branding={schoolBranding}/></>;
 if(!workspaceResolved)return <div className="loading-screen"><div className="brand-mark">E</div><p>Loading your K53 workspace…</p></div>;
 if(recovery)return <PasswordUpdate client={supabase} onDone={async()=>{setRecovery(false);await supabase.auth.signOut()}}/>;
 if(!admin && schoolAccess?.my_role==='learner')return <><LearnerPortal client={supabase} user={session.user} onSignOut={signOut} membershipConfirmed={true} branding={{...(schoolAccess.branding||{}),school_id:schoolAccess.id,school_name:schoolAccess.name}}/>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}</>;
 if(!admin && schoolAccess)return <div className="app-shell"><aside className="sidebar"><div className="side-brand"><div className="brand-mark small">E</div><span><b>{schoolAccess.name}</b><small>K53 SCHOOL WORKSPACE</small>{schoolChoices.length>1&&<select aria-label="Switch driving school" className="school-switcher" value={schoolAccess.id} onChange={e=>setSchoolAccess(schoolChoices.find(s=>s.id===e.target.value)||schoolAccess)}>{schoolChoices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}</span></div><div className="side-label">SCHOOL</div><nav><div className="nav-item active">{schoolAccess.my_role==='instructor'?<Users size={18}/>:<School size={18}/>}{schoolAccess.my_role==='instructor'?'Instructor workspace':'Owner dashboard'}</div></nav><div className="sidebar-bottom"><div className="side-user"><span className="avatar">{session.user.email.slice(0,1).toUpperCase()}</span><span><b>{session.user.email}</b><small>{schoolAccess.my_role.replace('_',' ')}</small></span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sign out</button></div></aside><main className="main-area"><header className="topbar"><div className="breadcrumbs">Ekhaya K53 <ChevronRight size={14}/><b>School dashboard</b></div><span className="live-indicator">● Connected</span></header>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}{schoolAccess.status==='pending'&&<div className="notice amber">Your school workspace is awaiting Ekhaya activation. You can prepare your school profile, but invitations and learner test assignments are unavailable until approval.</div>}{schoolAccess.my_role==='instructor'?<InstructorWorkspace client={supabase} school={schoolAccess} user={session.user}/>:<SchoolDashboard client={supabase} school={schoolAccess}/>}<footer className="app-footer">Ekhaya K53 · School workspace <span>Development workspace · Not a production deployment</span></footer></main></div>;
 if(!admin)return <><SchoolRegistration client={supabase} user={session.user}/><LearnerPortal client={supabase} user={session.user} onSignOut={signOut} branding={schoolBranding}/>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}</>
 const current=sections.find(s=>s.id===section)||sections[0];
 return <div className="app-shell">
   <aside className={'sidebar '+(mobileOpen?'open':'')}><div className="side-brand"><div className="brand-mark small">E</div><span><b>EKHAYA</b><small>K53 PLATFORM</small></span><button className="mobile-close" onClick={()=>setMobileOpen(false)}><X size={18}/></button></div>
    <div className="side-label">WORKSPACE</div><nav>{sections.map(s=><button key={s.id} className={'nav-item '+(section===s.id?'active':'')} onClick={()=>{setError('');setSection(s.id);setMobileOpen(false)}}><s.icon size={18}/>{s.label}{section===s.id&&<ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
    <div className="sidebar-bottom"><div className="side-user"><span className="avatar">{session.user.email.slice(0,1).toUpperCase()}</span><span><b>{session.user.email}</b><small>Platform administrator</small></span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sign out</button></div>
   </aside>
   {mobileOpen&&<button className="scrim" onClick={()=>setMobileOpen(false)} aria-label="Close menu"/>}
   <main className="main-area"><header className="topbar"><button className="mobile-menu" onClick={()=>setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumbs">Ekhaya K53 <ChevronRight size={14}/><b>{current.label}</b></div><div className="topbar-right"><span className="live-indicator">● Connected</span><button className="icon-button" title="Settings"><Settings size={18}/></button></div></header>
    {inviteNotice&&<div className="notice success">{inviteNotice}</div>}{error&&<div className="notice error global-error">{error}</div>}
    {section==='overview'&&<Overview stats={stats} email={session.user.email}/>}
    {section==='schools'&&<Schools client={supabase}/>}
    {section==='content'&&<ContentManager client={supabase}/>}
    {section==='tests'&&<TestBuilderZero client={supabase} user={session.user}/>}
    {section==='versions'&&<Versions client={supabase}/>}
    {section==='learners'&&<Learners client={supabase}/>}
    <footer className="app-footer">Ekhaya Technologies · K53 Platform <span>Development workspace · Not a production deployment</span></footer>
   </main>
 </div>;
}

const page = window.location.pathname === '/practice' ? <PublicPractice/> : (window.location.pathname === '/' && !new URLSearchParams(window.location.search).has('signin') && !new URLSearchParams(window.location.search).has('signup') ? <PublicK53Home/> : <App/>);
createRoot(document.getElementById('root')).render(<React.StrictMode>{page}</React.StrictMode>);
createRoot(document.getElementById('root')).render(<React.StrictMode>{page}</React.StrictMode>);