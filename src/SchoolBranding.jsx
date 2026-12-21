import React,{useEffect,useState} from 'react';
import {ArrowLeft,CheckCircle2,Globe,Palette,Save,ShieldCheck,UploadCloud} from 'lucide-react';
import SchoolEmailSettings from './SchoolEmailSettings';

const DEFAULTS={primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef',logo_url:'',favicon_url:'',answer_feedback_mode:'end'};
const HEX=/^#[0-9a-fA-F]{6}$/;

export default function SchoolBranding({client,school,onSaved,onBack}){
 const [contactEmail,setContactEmail]=useState(school.contact_email||''),[contactPhone,setContactPhone]=useState(school.contact_phone||'');
 const [branding,setBranding]=useState({...DEFAULTS,...(school.branding||{})});
 const [domains,setDomains]=useState([]);
 const [availableTests,setAvailableTests]=useState([]);
 const [assignedTests,setAssignedTests]=useState([]);
 const [domain,setDomain]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [logoBusy,setLogoBusy]=useState(false);

 useEffect(()=>{setBranding({...DEFAULTS,...(school.branding||{})});setContactEmail(school.contact_email||'');setContactPhone(school.contact_phone||'');loadDomains();loadTests()},[school.id]);
 async function loadDomains(){try{const {data,error}=await client.from('school_domains').select('id,domain,verification_token,status,verified_at,created_at').eq('school_id',school.id).order('created_at',{ascending:false});if(error)throw error;setDomains(data||[])}catch(e){setError(e?.message||'Could not load school domains. Please refresh and try again.')}}
 async function loadTests(){
  const [{data:all,error:aError},{data:assigned,error:sError}]=await Promise.all([
   client.from('test_templates').select('id,code,title,status,content_version_id,content_versions(status)').eq('status','published').order('title'),
   client.from('school_test_templates').select('id,test_template_id,created_at').eq('school_id',school.id).order('created_at',{ascending:false})
  ]);
  if(aError||sError){setError(aError?.message||sError?.message||'Could not load practice tests.');return}
  const valid=(all||[]).filter(t=>t.content_versions?.status==='published');
  setAvailableTests(valid);setAssignedTests((assigned||[]).map(a=>({...a,test:valid.find(t=>t.id===a.test_template_id)})).filter(a=>a.test));
 }
 async function assignTest(e){e.preventDefault();const form=new FormData(e.currentTarget);const testId=form.get('test_template_id');if(!testId)return;setBusy(true);setError('');try{const {data:user,error:userError}=await client.auth.getUser();if(userError||!user?.user)throw userError||new Error('Please sign in again.');const {error}=await client.from('school_test_templates').insert({school_id:school.id,test_template_id:testId,assigned_by:user.user.id});if(error)throw error;setMessage('Practice test assigned to this school.');await loadTests()}catch(e){setError(e?.message||'Could not assign practice test. Please retry.')}finally{setBusy(false)}}
 async function removeTest(id){setBusy(true);setError('');try{const {error}=await client.from('school_test_templates').delete().eq('id',id);if(error)throw error;await loadTests()}catch(e){setError(e?.message||'Could not remove assigned practice test. Please retry.')}finally{setBusy(false)}}
 async function verifyDomain(id){
  setBusy(true);setError('');setMessage('Checking DNS TXT record…');try{const {data,error}=await client.functions.invoke('k53-verify-school-domain',{body:{domain_id:id}});if(error)throw error;if(data?.verified)setMessage(data.message);else setMessage(data?.message||'Domain is not verified yet.');await loadDomains()}catch(e){setError(e?.message||'Could not verify domain. Please retry.')}finally{setBusy(false)}
 }
 function update(key,value){setBranding(old=>({...old,[key]:value}))}
 async function save(e){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  if(!HEX.test(branding.primary_color)||!HEX.test(branding.secondary_color)||!HEX.test(branding.accent_color)){setError('Enter valid six-digit hex colours.');setBusy(false);return}
  try{const {error}=await client.from('schools').update({branding:{...branding,school_name:school.name},contact_email:contactEmail.trim()||null,contact_phone:contactPhone.trim()||null}).eq('id',school.id);if(error)throw error;setMessage('School branding saved.');onSaved?.({...school,branding,contact_email:contactEmail.trim()||null,contact_phone:contactPhone.trim()||null})}catch(e){setError(e?.message||'Could not save school branding. Please retry.')}finally{setBusy(false)}
 }
 async function uploadLogo(file,asset='logo'){
  if(!file)return;
  if(!['image/png','image/jpeg','image/webp','image/svg+xml','image/x-icon','image/vnd.microsoft.icon'].includes(file.type)){setError('Upload a PNG, JPG, WebP, SVG or ICO image.');return}
  if(file.size>2*1024*1024){setError('Logo must be 2 MB or smaller.');return}
  setLogoBusy(true);setError('');setMessage('');
  const ext=file.name.split('.').pop().toLowerCase();
  const path=school.id+'/'+asset+'-'+Date.now()+'.'+ext;
  try{const {error:uploadError}=await client.storage.from('k53-school-branding').upload(path,file,{upsert:true,contentType:file.type});if(uploadError)throw uploadError;const {data}=client.storage.from('k53-school-branding').getPublicUrl(path);update(asset+'_url',data.publicUrl);setMessage((asset==='logo'?'Logo':'Favicon')+' uploaded. Save branding to publish it to the school workspace.')}catch(e){setError(e?.message||'Could not upload school logo. Please retry.')}finally{setLogoBusy(false)}
 }
 async function addDomain(e){
  e.preventDefault();setError('');setMessage('');
  const clean=domain.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/$/,'');
  if(!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(clean)){setError('Enter a valid domain name without https:// or a path.');return}
  setBusy(true);try{const {data:user,error:userError}=await client.auth.getUser();if(userError||!user?.user)throw userError||new Error('Please sign in again.');const {error}=await client.from('school_domains').insert({school_id:school.id,domain:clean,created_by:user.user.id});if(error)throw error;setDomain('');setMessage('Domain added. Follow the DNS verification instructions below.');await loadDomains()}catch(e){setError(e?.message||'Could not add domain. Please retry.')}finally{setBusy(false)}
 }
 return <div className="page-content">
  <div className="page-title"><div>{onBack&&<button type="button" className="text-button" onClick={onBack}><ArrowLeft size={15}/> Back to school dashboard</button>}<p className="eyebrow">SCHOOL IDENTITY</p><h1>Branding & domains</h1><p className="muted">Customise the learner experience for {school.name}.</p></div><span className="tag green">School workspace</span></div>
  {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}
  <form className="surface school-brand-form" onSubmit={save}>
   <div className="section-heading"><div><h2><Palette size={17}/> Brand identity</h2><p className="muted">These settings will style the school's learner portal and sign-in experience.</p></div></div>
   <div className="school-brand-preview" style={{'--school-primary':branding.primary_color,'--school-secondary':branding.secondary_color,'--school-accent':branding.accent_color}}>
    <div className="school-preview-logo">{branding.logo_url?<img src={branding.logo_url} alt={school.name+' logo'}/>:<span>{school.name.slice(0,1).toUpperCase()}</span>}</div>
    <div><small>LEARNER PORTAL</small><b>{school.name}</b><span>Learn with confidence.</span></div>
    <button type="button">Continue learning</button>
   </div>
   <div className="school-brand-fields">\n    <label>School contact email<input type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} placeholder="info@yourdrivingschool.co.za"/></label>\n    <label>School contact phone<input type="tel" value={contactPhone} onChange={e=>setContactPhone(e.target.value)} placeholder="+27 ..."/></label>
    <label>School logo <span className="muted">PNG, JPG, WebP or SVG · max 2 MB</span><div className="logo-upload">{branding.logo_url&&<img src={branding.logo_url} alt="Current school logo"/>}<label className="secondary upload-label"><UploadCloud size={16}/>{logoBusy?'Uploading…':'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={logoBusy} onChange={e=>uploadLogo(e.target.files?.[0],'logo')}/></label></div></label>
    <label>School favicon <span className="muted">Browser tab icon · PNG, ICO, WebP or SVG · max 2 MB</span><div className="logo-upload">{branding.favicon_url&&<img src={branding.favicon_url} alt="Current favicon"/>}<label className="secondary upload-label"><UploadCloud size={16}/>{logoBusy?'Uploading…':'Upload favicon'}<input type="file" accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/webp,image/svg+xml" disabled={logoBusy} onChange={e=>uploadLogo(e.target.files?.[0],'favicon')}/></label></div></label>
    <label>Answer feedback behaviour <select value={branding.answer_feedback_mode||'end'} onChange={e=>update('answer_feedback_mode',e.target.value)}><option value="end">Show correct answers and explanations at the end</option><option value="immediate">Show right/wrong feedback after each answer</option></select><small className="muted">School-specific preference. Immediate feedback needs secure server-side answer validation before being activated for learners.</small></label>
    {['primary_color','secondary_color','accent_color'].map((key,i)=><label key={key}>{['Primary colour','Secondary colour','Accent colour'][i]}<div className="color-input"><input type="color" value={HEX.test(branding[key]||'')?branding[key]:DEFAULTS[key]} onChange={e=>update(key,e.target.value)}/><input value={branding[key]||''} onChange={e=>update(key,e.target.value)} placeholder="#123456"/></div></label>)}
   </div>
   <div className="form-actions"><button className="primary" disabled={busy}><Save size={16}/>{busy?'Saving…':'Save branding'}</button></div>
  </form>
  <SchoolEmailSettings client={client} school={school}/>
  <section className="surface table-surface">
   <div className="section-heading"><div><h2><ShieldCheck size={17}/> School practice tests</h2><p className="muted">Choose which centrally approved practice tests learners in this school can access.</p></div><span className="tag">{assignedTests.length} assigned</span></div>
   <form className="domain-add-row" onSubmit={assignTest}><select name="test_template_id" required defaultValue=""><option value="" disabled>Select a published practice test</option>{availableTests.filter(t=>!assignedTests.some(a=>a.test_template_id===t.id)).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select><button className="primary" disabled={!availableTests.some(t=>!assignedTests.some(a=>a.test_template_id===t.id))}>Assign test</button></form>
   {assignedTests.length===0?<p className="muted domain-empty">No practice tests assigned. Learners from this school will not see central tests until the school is assigned one.</p>:assignedTests.map(a=><div className="list-row" key={a.id}><span><b>{a.test.title}</b><small className="mono">{a.test.code}</small></span><button type="button" className="secondary small-button" onClick={()=>removeTest(a.id)}>Remove</button></div>)}
  </section>
  <section className="surface table-surface">
   <div className="section-heading"><div><h2><Globe size={17}/> Custom domains</h2><p className="muted">Connect the school's own domain or subdomain.</p></div><span className="tag">{domains.length} domains</span></div>
   <form className="domain-add-row" onSubmit={addDomain}><input value={domain} onChange={e=>setDomain(e.target.value)} placeholder="learn.yourdrivingschool.co.za" aria-label="Custom domain" required/><button className="primary" disabled={busy}>Add domain</button></form>
   {domains.length===0?<p className="muted domain-empty">No custom domain added yet. The school can use its Ekhaya K53 workspace while a domain is configured.</p>:domains.map(d=><article className="domain-record" key={d.id}>
    <div className="domain-record-head"><div><b>{d.domain}</b><small>{d.status==='verified'?'Domain verified':d.status==='disabled'?'Domain disabled':'Waiting for DNS verification'}</small></div><span className={'tag '+(d.status==='verified'?'green':'amber')}>{d.status}</span></div>
    <div className="dns-instructions"><p>Add this TXT record at your domain provider:</p><div><small>HOST / NAME</small><code>_ekhaya-k53</code></div><div><small>VALUE</small><code>{d.verification_token}</code></div></div>
    {d.status==='verified'?<p className="domain-verified"><CheckCircle2 size={15}/> DNS verified on {new Date(d.verified_at).toLocaleDateString()}. Live routing and SSL are still separate setup steps.</p>:<><p className="muted domain-note"><ShieldCheck size={14}/> Add the TXT record, allow DNS to propagate, then check ownership here.</p><button type="button" className="secondary small-button" disabled={busy} onClick={()=>verifyDomain(d.id)}>Verify DNS ownership</button></>}
   </article>)}
  </section>
 </div>;
}
