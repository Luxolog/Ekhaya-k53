import React,{useEffect,useState} from 'react';
import {CheckCircle2,Globe,ImagePlus,Palette,Save,ShieldCheck,UploadCloud} from 'lucide-react';

const DEFAULTS={primary_color:'#0b1726',secondary_color:'#16a477',accent_color:'#e4f6ef',logo_url:''};
const HEX=/^#[0-9a-fA-F]{6}$/;

export default function SchoolBranding({client,school,onSaved}){
 const [branding,setBranding]=useState({...DEFAULTS,...(school.branding||{})});
 const [domains,setDomains]=useState([]);
 const [domain,setDomain]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [logoBusy,setLogoBusy]=useState(false);

 useEffect(()=>{setBranding({...DEFAULTS,...(school.branding||{})});loadDomains()},[school.id]);
 async function loadDomains(){
  const {data,error}=await client.from('school_domains').select('id,domain,verification_token,status,verified_at,created_at').eq('school_id',school.id).order('created_at',{ascending:false});
  if(error)setError(error.message);else setDomains(data||[]);
 }
 function update(key,value){setBranding(old=>({...old,[key]:value}))}
 async function save(e){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  if(!HEX.test(branding.primary_color)||!HEX.test(branding.secondary_color)||!HEX.test(branding.accent_color)){setError('Enter valid six-digit hex colours.');setBusy(false);return}
  const {error}=await client.from('schools').update({branding:{...branding,school_name:school.name}}).eq('id',school.id);
  if(error)setError(error.message);else{setMessage('School branding saved.');onSaved?.({...school,branding})}
  setBusy(false);
 }
 async function uploadLogo(file){
  if(!file)return;
  if(!['image/png','image/jpeg','image/webp','image/svg+xml'].includes(file.type)){setError('Upload a PNG, JPG, WebP or SVG logo.');return}
  if(file.size>2*1024*1024){setError('Logo must be 2 MB or smaller.');return}
  setLogoBusy(true);setError('');setMessage('');
  const ext=file.name.split('.').pop().toLowerCase();
  const path=school.id+'/logo-'+Date.now()+'.'+ext;
  const {error:uploadError}=await client.storage.from('k53-school-branding').upload(path,file,{upsert:true,contentType:file.type});
  if(uploadError){setError(uploadError.message);setLogoBusy(false);return}
  const {data}=client.storage.from('k53-school-branding').getPublicUrl(path);
  update('logo_url',data.publicUrl);
  setMessage('Logo uploaded. Save branding to publish it to the school workspace.');
  setLogoBusy(false);
 }
 async function addDomain(e){
  e.preventDefault();setError('');setMessage('');
  const clean=domain.trim().toLowerCase().replace(/^https?:\\/\\//,'').replace(/\\/$/,'');
  if(!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$/.test(clean)){setError('Enter a valid domain name without https:// or a path.');return}
  setBusy(true);
  const {data:user}=await client.auth.getUser();
  const {error}=await client.from('school_domains').insert({school_id:school.id,domain:clean,created_by:user.user.id});
  if(error)setError(error.message);else{setDomain('');setMessage('Domain added. Follow the DNS verification instructions below.');await loadDomains()}
  setBusy(false);
 }
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">SCHOOL IDENTITY</p><h1>Branding & domains</h1><p className="muted">Customise the learner experience for {school.name}.</p></div><span className="tag green">School workspace</span></div>
  {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}
  <form className="surface school-brand-form" onSubmit={save}>
   <div className="section-heading"><div><h2><Palette size={17}/> Brand identity</h2><p className="muted">These settings will style the school's learner portal and sign-in experience.</p></div></div>
   <div className="school-brand-preview" style={{'--school-primary':branding.primary_color,'--school-secondary':branding.secondary_color,'--school-accent':branding.accent_color}}>
    <div className="school-preview-logo">{branding.logo_url?<img src={branding.logo_url} alt={school.name+' logo'}/>:<span>{school.name.slice(0,1).toUpperCase()}</span>}</div>
    <div><small>LEARNER PORTAL</small><b>{school.name}</b><span>Learn with confidence.</span></div>
    <button type="button">Continue learning</button>
   </div>
   <div className="school-brand-fields">
    <label>School logo <span className="muted">PNG, JPG, WebP or SVG · max 2 MB</span><div className="logo-upload">{branding.logo_url&&<img src={branding.logo_url} alt="Current school logo"/>}<label className="secondary upload-label"><UploadCloud size={16}/>{logoBusy?'Uploading…':'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={logoBusy} onChange={e=>uploadLogo(e.target.files?.[0])}/></label></div></label>
    {['primary_color','secondary_color','accent_color'].map((key,i)=><label key={key}>{['Primary colour','Secondary colour','Accent colour'][i]}<div className="color-input"><input type="color" value={HEX.test(branding[key]||'')?branding[key]:DEFAULTS[key]} onChange={e=>update(key,e.target.value)}/><input value={branding[key]||''} onChange={e=>update(key,e.target.value)} placeholder="#123456"/></div></label>)}
   </div>
   <div className="form-actions"><button className="primary" disabled={busy}><Save size={16}/>{busy?'Saving…':'Save branding'}</button></div>
  </form>
  <section className="surface table-surface">
   <div className="section-heading"><div><h2><Globe size={17}/> Custom domains</h2><p className="muted">Connect the school's own domain or subdomain.</p></div><span className="tag">{domains.length} domains</span></div>
   <form className="domain-add-row" onSubmit={addDomain}><input value={domain} onChange={e=>setDomain(e.target.value)} placeholder="learn.yourdrivingschool.co.za" aria-label="Custom domain" required/><button className="primary" disabled={busy}>Add domain</button></form>
   {domains.length===0?<p className="muted domain-empty">No custom domain added yet. The school can use its Ekhaya K53 workspace while a domain is configured.</p>:domains.map(d=><article className="domain-record" key={d.id}>
    <div className="domain-record-head"><div><b>{d.domain}</b><small>{d.status==='verified'?'Domain verified':d.status==='disabled'?'Domain disabled':'Waiting for DNS verification'}</small></div><span className={'tag '+(d.status==='verified'?'green':'amber')}>{d.status}</span></div>
    <div className="dns-instructions"><p>Add this TXT record at your domain provider:</p><div><small>HOST / NAME</small><code>_ekhaya-k53</code></div><div><small>VALUE</small><code>{d.verification_token}</code></div></div>
    {d.status==='verified'?<p className="domain-verified"><CheckCircle2 size={15}/> Verified on {new Date(d.verified_at).toLocaleDateString()}</p>:<p className="muted domain-note"><ShieldCheck size={14}/> Verification and live domain routing are completed by Ekhaya after DNS checks and hosting configuration.</p>}
   </article>)}
  </section>
 </div>;
}
