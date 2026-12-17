import React,{useEffect,useState} from 'react';
import {Mail,Save,ShieldCheck,CheckCircle2,Send} from 'lucide-react';
const EMAIL=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export default function SchoolEmailSettings({client,school}){
 const [settings,setSettings]=useState(null),[senderName,setSenderName]=useState(school.name),[senderEmail,setSenderEmail]=useState(''),[replyTo,setReplyTo]=useState(''),[busy,setBusy]=useState(false),[testBusy,setTestBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{load()},[school.id]);
 async function load(){try{const {data,error}=await client.from('school_email_settings').select('*').eq('school_id',school.id).maybeSingle();if(error)throw error;setSettings(data);if(data){setSenderName(data.sender_name);setSenderEmail(data.sender_email);setReplyTo(data.reply_to_email||'')}}catch(e){setError(e?.message||'Could not load school email settings. Please refresh and try again.')}}
 async function save(e){
  e.preventDefault();setError('');setMessage('');
  const name=senderName.trim(),email=senderEmail.trim().toLowerCase(),reply=replyTo.trim().toLowerCase()||null;
  if(name.length<2){setError('Enter a sender name.');return}
  if(!EMAIL.test(email)||(reply&&!EMAIL.test(reply))){setError('Enter valid sender and reply-to email addresses.');return}
  setBusy(true);try{const {data:user,error:userError}=await client.auth.getUser();if(userError||!user?.user)throw userError||new Error('Please sign in again.');const payload={school_id:school.id,sender_name:name,sender_email:email,reply_to_email:reply,created_by:user.user.id};const result=settings?await client.from('school_email_settings').update({sender_name:name,sender_email:email,reply_to_email:reply}).eq('school_id',school.id).select().single():await client.from('school_email_settings').insert(payload).select().single();if(result.error)throw result.error;setSettings(result.data);setMessage('Sender identity saved. Verify the domain and provider before sending school emails.')}catch(e){setError(e?.message||'Could not save school email settings. Please try again.')}finally{setBusy(false)}
 }
 async function verifyDomain(){
  if(!settings?.id)return;
  setBusy(true);setError('');setMessage('Checking sender-domain DNS record…');try{const {data,error}=await client.functions.invoke('k53-verify-school-email-domain',{body:{settings_id:settings.id}});if(error)throw error;if(data?.verified){setMessage(data.message);await load()}else setMessage(data?.message||'DNS record not found yet.')}catch(e){setError(e?.message||'Could not verify sender domain. Please retry.')}finally{setBusy(false)}
 }
 async function sendTest(){
  if(!settings?.id)return;
  setTestBusy(true);setError('');setMessage('Sending test email to '+senderEmail+'…');try{const {data,error}=await client.functions.invoke('k53-school-send-test-email',{body:{settings_id:settings.id}});if(error)throw error;if(data?.sent){setMessage(data.message||'Test email accepted by the provider.');await load()}else setError(data?.error||'Test email could not be sent.')}catch(e){setError(e?.message||'Test email could not be sent. Please retry.')}finally{setTestBusy(false)}
 }
 return <section className="surface table-surface">
  <div className="section-heading"><div><h2><Mail size={17}/> School email identity</h2><p className="muted">Use your school's own email address for invitations, learner notices and school correspondence.</p></div><span className={'tag '+(settings?.provider_status==='connected'?'green':'amber')}>{settings?.provider_status==='connected'?'Email connected':settings?.domain_verified_at?'Domain ownership verified':'Not verified'}</span></div>
  <form className="form-grid" onSubmit={save}>
   <label>Sender name<input required maxLength={100} value={senderName} onChange={e=>setSenderName(e.target.value)} placeholder={school.name}/></label>
   <label>School sender email<input required type="email" value={senderEmail} onChange={e=>setSenderEmail(e.target.value)} placeholder="admin@yourdrivingschool.co.za"/></label>
   <label>Reply-to email<input type="email" value={replyTo} onChange={e=>setReplyTo(e.target.value)} placeholder="Optional; defaults to sender email"/></label>
   <div className="form-actions"><button className="primary" disabled={busy}><Save size={15}/>{busy?'Saving…':'Save email identity'}</button></div>
  </form>
  {settings&&<div className="dns-instructions">
   <p><ShieldCheck size={15}/> Add this TXT record to prove control of the sender's email domain:</p>
   <div><small>HOST / NAME</small><code>_ekhaya-k53-mail</code></div>
   <div><small>VALUE</small><code>{settings.verification_token}</code></div>
   {settings.domain_verified_at?<><p className="domain-verified"><CheckCircle2 size={15}/> Domain ownership verified. Resend must also show this sender domain as verified with SPF/DKIM before delivery.</p><button type="button" className="primary small-button" disabled={testBusy} onClick={sendTest}><Send size={14}/>{testBusy?'Sending test…':'Send test email'}</button></>:<><p className="muted">Verify domain ownership first. Then add and verify the sender domain with the email provider. No school email is sent until both checks pass.</p><button type="button" className="secondary small-button" disabled={busy} onClick={verifyDomain}>Verify sender domain</button></>}
  </div>}
  <p className="fine-print">Delivery uses the Ekhaya-managed Resend connection with each school's separately verified sender domain. Provider credentials remain server-side and are never stored in the school settings table.</p>
 </section>;
}
