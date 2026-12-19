import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowRight, BookOpen, Building2, CheckCircle2, ChevronRight, ClipboardCheck, CreditCard, ImagePlus,
  CircleHelp, Clock3, GraduationCap, LayoutDashboard, Library, LogOut,
  Menu, Plus, School, Settings, ShieldCheck, Users, X
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from './supabase';
import './styles.css';
import LearnerPortal from './LearnerPortal';
import PublicPractice from './PublicPractice';
import ContentManager from './ContentManager';
import TestTemplateManager from './TestTemplateManager';
import SchoolBranding from './SchoolBranding';
import SchoolDashboard from './SchoolDashboard';
import InstructorWorkspace from './InstructorWorkspace';
import VisualLearningManager from './VisualLearningManager';
import InstructorSeatBillingAdmin from './InstructorSeatBillingAdmin';

const sections = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'schools', label: 'Driving schools', icon: Building2 },
  { id: 'seat-billing', label: 'Instructor seat billing', icon: CreditCard },
  { id: 'content', label: 'Question bank', icon: Library },
  { id: 'study', label: 'Visual study materials', icon: ImagePlus },
  { id: 'tests', label: 'Practice tests', icon: ClipboardCheck },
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
        const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw error;
        const token = signedIn?.session?.access_token;
        if (!token) throw new Error('Sign-in succeeded but no secure session token was returned.');
        const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
        const sessionId = payload.session_id;
        if (!sessionId) {
          await supabase.auth.signOut();
          throw new Error('This account session cannot be registered for single-device protection. Please contact support.');
        }
        const { error: sessionError } = await supabase.rpc('k53_register_device_session', { p_session_id: sessionId });
        if (sessionError) {
          await supabase.auth.signOut();
          throw new Error(sessionError.message || 'Secure single-device session registration failed. Please retry.');
        }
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

function Overview({ stats, email, client }) {
  const [schools,setSchools]=useState([]);
  const [loadingSchools,setLoadingSchools]=useState(true);
  const [schoolError,setSchoolError]=useState('');
  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const [{data:schoolRows,error:schoolsError},{data:memberRows,error:membersError}]=await Promise.all([
          client.from('schools').select('id,name,slug,status,created_at').order('created_at',{ascending:false}),
          client.from('school_memberships').select('school_id,role,status').eq('role','learner')
        ]);
        if(schoolsError||membersError)throw schoolsError||membersError;
        const counts=new Map();
        (memberRows||[]).filter(m=>m.status==='active').forEach(m=>counts.set(m.school_id,(counts.get(m.school_id)||0)+1));
        if(active)setSchools((schoolRows||[]).map(s=>({...s,learner_count:counts.get(s.id)||0})));
      }catch(e){if(active)setSchoolError(e?.message||'School overview could not be loaded.')}
      finally{if(active)setLoadingSchools(false)}
    })();
    return()=>{active=false};
  },[client]);
  const totalSchoolLearners=schools.reduce((sum,s)=>sum+s.learner_count,0);
  return <div className="page-content">
    <div className="welcome-row"><div><p className="eyebrow">PLATFORM OVERVIEW</p><h1>Good to see you.</h1><p className="muted">Your Ekhaya K53 platform overview: schools, learner enrolment and central learning content.</p></div><div className="user-pill"><span className="avatar">{(email||'E').slice(0,1).toUpperCase()}</span><span>{email}</span></div></div>
    <div className="stats-grid">
      <Stat label="Driving schools" value={stats.schools} note="Registered on platform" icon={School}/>
      <Stat label="Learner accounts" value={stats.learners} note="Platform profiles created" icon={GraduationCap}/>
      <Stat label="Active school learners" value={totalSchoolLearners} note="Enrolled across listed schools" icon={Users}/>
      <Stat label="Questions" value={stats.questions} note="In the central question bank" icon={CircleHelp}/>
      <Stat label="Content versions" value={stats.versions} note="Drafts and published releases" icon={BookOpen}/>
    </div>
    <section className="surface table-surface">
      <div className="section-heading"><div><p className="eyebrow">SCHOOL ENROLMENT</p><h2>Schools at a glance</h2><p className="muted">Platform-wide school directory and active learner counts. Individual learner records and results remain inside each school's workspace.</p></div><span className="tag">{schools.length} schools</span></div>
      {schoolError&&<div className="notice error">{schoolError}</div>}
      {loadingSchools?<p className="muted">Loading school overview…</p>:schools.length===0?<EmptyState icon={Building2} title="No schools registered yet" body="New school workspaces will appear here after registration."/>:<div className="table-wrap"><table><thead><tr><th>Driving school</th><th>Workspace</th><th>Active learners</th><th>Status</th><th>Registered</th></tr></thead><tbody>{schools.map(s=><tr key={s.id}><td><b>{s.name}</b></td><td className="mono">{s.slug}</td><td><b>{s.learner_count}</b></td><td><span className={'tag '+(s.status==='active'?'green':'')}>{s.status}</span></td><td>{new Date(s.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
    </section>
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
  useEffect(()=>{load()},[]);
  async function create(e){e.preventDefault();setError('');const {data:userData}=await client.auth.getUser();const {error}=await client.from('schools').insert({name:name.trim(),slug:slug.trim().toLowerCase().replace(/[^a-z0-9-]/g,'-'),owner_user_id:userData.user.id,status:'pending',branding:{primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef'}});if(error){setError(error.message);return}setName('');setSlug('');setShow(false);load()}
  async function changeStatus(row){const next=row.status==='active'?'suspended':'active';if(!window.confirm((next==='active'?'Activate ':'Suspend ')+row.name+'?'))return;const {error}=await client.rpc('k53_admin_set_school_status',{p_school_id:row.id,p_status:next});if(error)setError(error.message);else load()}
  if(selected)return <SchoolBranding client={client} school={selected} onSaved={school=>{setSelected(school);load()}}/>;
  return <div className="page-content"><div className="page-title"><div><p className="eyebrow">TENANT MANAGEMENT</p><h1>Driving schools</h1><p className="muted">Manage independent school workspaces, branding and custom domains.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> Add school</button></div>
    {show&&<form className="surface form-grid" onSubmit={create}><label>School name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. City Driving Academy"/></label><label>Workspace slug<input required value={slug} onChange={e=>setSlug(e.target.value)} placeholder="city-driving-academy"/></label><div className="form-actions"><button className="primary">Create workspace</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}
    {error&&<div className="notice error">{error}</div>}
    <section className="surface table-surface"><div className="section-heading"><h2>Registered schools</h2><span className="tag">{rows.length} total</span></div>{loading?<p className="muted">Loading schools…</p>:rows.length===0?<EmptyState icon={Building2} title="No schools registered yet" body="Create the first driving school workspace to begin testing tenant onboarding."/>:<div className="table-wrap"><table><thead><tr><th>School</th><th>Workspace</th><th>Status</th><th>Branding</th><th>Access</th><th>Created</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td className="mono">{r.slug}</td><td><span className={'tag '+(r.status==='active'?'green':'')}>{r.status}</span></td><td><button className="secondary small-button" onClick={()=>setSelected(r)}>Manage branding & domain</button></td><td><button className={r.status==='active'?'secondary small-button':'primary small-button'} onClick={()=>changeStatus(r)}>{r.status==='active'?'Suspend':'Activate'}</button></td><td>{new Date(r.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section>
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
 const [rows,setRows]=useState([]),[show,setShow]=useState(false),[code,setCode]=useState(''),[title,setTitle]=useState(''),[error,setError]=useState('');
 async function load(){const {data,error}=await client.from('content_versions').select('*').order('created_at',{ascending:false});if(error)setError(error.message);setRows(data||[])}
 useEffect(()=>{load()},[]);
 async function add(e){e.preventDefault();const {data:user}=await client.auth.getUser();const {error}=await client.from('content_versions').insert({version_code:code.trim(),title:title.trim(),created_by:user.user.id,status:'draft'});if(error)setError(error.message);else{setCode('');setTitle('');setShow(false);load()}}
 return <div className="page-content"><div className="page-title"><div><p className="eyebrow">RELEASE MANAGEMENT</p><h1>Content versions</h1><p className="muted">Prepare, review and publish controlled question-bank releases.</p></div><button className="primary" onClick={()=>setShow(!show)}><Plus size={17}/> New version</button></div>{show&&<form className="surface form-grid" onSubmit={add}><label>Version code<input required value={code} onChange={e=>setCode(e.target.value)} placeholder="k53-2027.1"/></label><label>Version title<input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="K53 Learning Content 2027.1"/></label><div className="form-actions"><button className="primary">Create draft</button><button type="button" className="secondary" onClick={()=>setShow(false)}>Cancel</button></div></form>}{error&&<div className="notice error">{error}</div>}<section className="surface table-surface"><div className="section-heading"><h2>All versions</h2><span className="tag">{rows.length}</span></div>{rows.length===0?<EmptyState icon={BookOpen} title="No content versions" body="Create a draft version before importing questions."/>:<div className="table-wrap"><table><thead><tr><th>Version</th><th>Title</th><th>Status</th><th>Created</th></tr></thead><tbody>{rows.map(v=><tr key={v.id}><td className="mono">{v.version_code}</td><td>{v.title}</td><td><span className="tag">{v.status}</span></td><td>{new Date(v.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section></div>;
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
 const [session,setSession]=useState(null),[loading,setLoading]=useState(true),[schoolBranding,setSchoolBranding]=useState(null),[section,setSection]=useState('overview'),[stats,setStats]=useState({schools:0,learners:0,questions:0,versions:0}),[admin,setAdmin]=useState(false),[schoolAccess,setSchoolAccess]=useState(null),[schoolChoices,setSchoolChoices]=useState([]),[mobileOpen,setMobileOpen]=useState(false),[recovery,setRecovery]=useState(false),[error,setError]=useState(''),[inviteNotice,setInviteNotice]=useState('');
 useEffect(()=>{
   if(!supabase)return;
   const host=window.location.hostname.toLowerCase();
   supabase.rpc('k53_get_school_branding_by_domain',{p_domain:host}).then(({data})=>{if(data?.[0])setSchoolBranding(data[0])}).catch(()=>{});
 },[]);
 useEffect(()=>{
   if(!supabase){setLoading(false);return}
   supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false)});
   const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{if(event==='PASSWORD_RECOVERY')setRecovery(true);setSession(next);setLoading(false)});
   return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
   if(!session)return;
   const token=new URLSearchParams(window.location.search).get('invite');
   if(!token)return;
   let active=true;
   (async()=>{const {data,error}=await supabase.functions.invoke('k53-school-invitations',{body:{action:'accept',token}});if(!active)return;if(error||data?.error){setInviteNotice(data?.error||error.message);return;}window.history.replaceState({},'',window.location.pathname);setInviteNotice('Invitation accepted. Opening your school workspace…');window.location.reload();})();
   return ()=>{active=false};
 },[session]);
 useEffect(()=>{
   if(!session)return;
   let active=true;
   (async()=>{
     const [role,schools,profiles,questions,versions,membership]=await Promise.all([
       supabase.from('platform_user_roles').select('role').eq('user_id',session.user.id),
       supabase.from('schools').select('id',{count:'exact',head:true}),
       supabase.from('profiles').select('id',{count:'exact',head:true}),
       supabase.from('questions').select('id',{count:'exact',head:true}),
       supabase.from('content_versions').select('id',{count:'exact',head:true}),
       supabase.from('school_memberships').select('id,school_id,role,status,schools(id,name,slug,status,branding)').eq('user_id',session.user.id).eq('status','active').in('role',['school_owner','school_admin','instructor','learner']).order('created_at',{ascending:true})
     ]);
     if(!active)return;
     if(role.error){setError(role.error.message);setAdmin(false)} else setAdmin((role.data||[]).some(r=>['platform_owner','content_admin','support_admin'].includes(r.role)));
     setStats({schools:schools.count||0,learners:profiles.count||0,questions:questions.count||0,versions:versions.count||0});
     if(!(role.data||[]).some(r=>['platform_owner','content_admin','support_admin'].includes(r.role))){const choices=(membership.data||[]).filter(m=>m.schools).map(m=>({...m.schools,my_role:m.role}));setSchoolChoices(choices);setSchoolAccess(current=>choices.find(c=>c.id===current?.id)||choices[0]||null);}
   })();
   return ()=>{active=false};
 },[session]);
 async function signOut(){await supabase.auth.signOut()}
 if(!isSupabaseConfigured)return <div className="config-screen"><div className="brand-mark">E</div><h1>Connect your K53 workspace</h1><p>Add the Supabase project URL and publishable key as environment variables to run this app.</p><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div>;
 if(loading)return <div className="loading-screen"><div className="brand-mark">E</div><p>Loading your secure workspace…</p></div>;
 if(!session)return <>{new URLSearchParams(window.location.search).has('invite')&&<div className="notice">You have a school invitation. Create an account or sign in using the invited email address, then verify that email to accept it.</div>}<AuthScreen branding={schoolBranding}/></>;
 if(recovery)return <PasswordUpdate client={supabase} onDone={async()=>{setRecovery(false);await supabase.auth.signOut()}}/>;
 if(!admin && schoolAccess?.my_role==='learner')return <><LearnerPortal client={supabase} user={session.user} onSignOut={signOut} membershipConfirmed={true} branding={{...(schoolAccess.branding||{}),school_id:schoolAccess.id,school_name:schoolAccess.name}}/>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}</>;
 if(!admin && schoolAccess)return <div className="app-shell"><aside className="sidebar"><div className="side-brand"><div className="brand-mark small">E</div><span><b>{schoolAccess.name}</b><small>K53 SCHOOL WORKSPACE</small>{schoolChoices.length>1&&<select aria-label="Switch driving school" className="school-switcher" value={schoolAccess.id} onChange={e=>setSchoolAccess(schoolChoices.find(s=>s.id===e.target.value)||schoolAccess)}>{schoolChoices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}</span></div><div className="side-label">SCHOOL</div><nav><div className="nav-item active">{schoolAccess.my_role==='instructor'?<Users size={18}/>:<School size={18}/>}{schoolAccess.my_role==='instructor'?'Instructor workspace':'Owner dashboard'}</div></nav><div className="sidebar-bottom"><div className="side-user"><span className="avatar">{session.user.email.slice(0,1).toUpperCase()}</span><span><b>{session.user.email}</b><small>{schoolAccess.my_role.replace('_',' ')}</small></span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sign out</button></div></aside><main className="main-area"><header className="topbar"><div className="breadcrumbs">Ekhaya K53 <ChevronRight size={14}/><b>School dashboard</b></div><span className="live-indicator">● Connected</span></header>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}{schoolAccess.status==='pending'&&<div className="notice amber">Your school workspace is awaiting Ekhaya activation. You can prepare your school profile, but invitations and learner test assignments are unavailable until approval.</div>}{schoolAccess.my_role==='instructor'?<InstructorWorkspace client={supabase} school={schoolAccess} user={session.user}/>:<SchoolDashboard client={supabase} school={schoolAccess}/>}<footer className="app-footer">Ekhaya K53 · School workspace <span>Development workspace · Not a production deployment</span></footer></main></div>;
 if(!admin)return <><SchoolRegistration client={supabase} user={session.user}/><LearnerPortal client={supabase} user={session.user} onSignOut={signOut} branding={schoolBranding}/>{inviteNotice&&<div className="notice success">{inviteNotice}</div>}</>
 const current=sections.find(s=>s.id===section)||sections[0];
 return <div className="app-shell">
   <aside className={'sidebar '+(mobileOpen?'open':'')}><div className="side-brand"><div className="brand-mark small">E</div><span><b>EKHAYA</b><small>K53 PLATFORM</small></span><button className="mobile-close" onClick={()=>setMobileOpen(false)}><X size={18}/></button></div>
    <div className="side-label">WORKSPACE</div><nav>{sections.map(s=><button key={s.id} className={'nav-item '+(section===s.id?'active':'')} onClick={()=>{setSection(s.id);setMobileOpen(false)}}><s.icon size={18}/>{s.label}{section===s.id&&<ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
    <div className="sidebar-bottom"><div className="side-user"><span className="avatar">{session.user.email.slice(0,1).toUpperCase()}</span><span><b>{session.user.email}</b><small>Platform administrator</small></span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/> Sign out</button></div>
   </aside>
   {mobileOpen&&<button className="scrim" onClick={()=>setMobileOpen(false)} aria-label="Close menu"/>}
   <main className="main-area"><header className="topbar"><button className="mobile-menu" onClick={()=>setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumbs">Ekhaya K53 <ChevronRight size={14}/><b>{current.label}</b></div><div className="topbar-right"><span className="live-indicator">● Connected</span><button className="icon-button" title="Settings"><Settings size={18}/></button></div></header>
    {inviteNotice&&<div className="notice success">{inviteNotice}</div>}{error&&<div className="notice error global-error">{error}</div>}
    {section==='overview'&&<Overview stats={stats} email={session.user.email} client={supabase}/>}
    {section==='schools'&&<Schools client={supabase}/>}
    {section==='seat-billing'&&<InstructorSeatBillingAdmin client={supabase}/>}
    {section==='content'&&<ContentManager client={supabase}/>}
    {section==='study'&&<VisualLearningManager client={supabase}/>}
    {section==='tests'&&<TestTemplateManager client={supabase}/>}
    {section==='versions'&&<Versions client={supabase}/>}
    {section==='learners'&&<Learners client={supabase}/>}
    <footer className="app-footer">Ekhaya Technologies · K53 Platform <span>Development workspace · Not a production deployment</span></footer>
   </main>
 </div>;
}

const page = window.location.pathname === '/practice' ? <PublicPractice/> : <App/>;
createRoot(document.getElementById('root')).render(<React.StrictMode>{page}</React.StrictMode>);