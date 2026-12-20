import React,{useEffect,useState} from 'react';
import {Copy,Mail,RefreshCw,ShieldCheck,UserPlus,RotateCcw} from 'lucide-react';
export default function SchoolInvitations({client,school}){
 const [rows,setRows]=useState([]),[email,setEmail]=useState(''),[role,setRole]=useState('learner'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[latest,setLatest]=useState('');
 async function load(){
  setError('');
  try{const {data,error}=await client.from('school_invitations').select('id,email,role,status,expires_at,created_at').eq('school_id',school.id).order('created_at',{ascending:false}).limit(100);if(error)throw error;setRows(data||[])}
  catch(e){setError(e?.message||'Could not load school invitations.')}
 }
 useEffect(()=>{load()},[school.id]);
 async function issue(targetEmail,targetRole){
  const {data,error}=await client.functions.invoke('k53-school-invitations',{body:{action:'create',school_id:school.id,email:targetEmail.trim().toLowerCase(),role:targetRole,origin:window.location.origin}});
  if(error||data?.error)throw new Error(data?.error||error.message);
  setLatest(data.invite_url||'');setMessage(data.message||'Invitation created.');await load();
 }
 async function create(e){
  e.preventDefault();setBusy(true);setError('');setMessage('');setLatest('');
  try{await issue(email,role);setEmail('')}
  catch(e){setError(e?.message||'Invitation could not be created. Please try again.')}
  finally{setBusy(false)}
 }
 async function revoke(id){
  if(!window.confirm('Revoke this invitation? The link will stop working.'))return;
  setError('');setMessage('');
  try{const {data,error}=await client.functions.invoke('k53-school-invitations',{body:{action:'revoke',invitation_id:id}});if(error||data?.error)throw new Error(data?.error||error.message);setMessage('Invitation revoked.');await load()}
  catch(e){setError(e?.message||'Invitation could not be revoked. Please refresh and try again.')}
 }
 async function reissue(row){
  if(!window.confirm('Revoke the old link and issue a fresh invitation to '+row.email+'? The old link will stop working.'))return;
  setBusy(true);setError('');setMessage('');setLatest('');
  try{
   const {data,error}=await client.functions.invoke('k53-school-invitations',{body:{action:'revoke',invitation_id:row.id}});
   if(error||data?.error)throw new Error(data?.error||error.message);
   await issue(row.email,row.role);
   setMessage('Old invitation revoked; a new secure link is ready to copy and share.');
  }catch(e){setError(e?.message||'Could not replace this invitation. Refresh and check its status before trying again.')}
  finally{setBusy(false)}
 }
 async function copy(value){try{await navigator.clipboard.writeText(value);setMessage('Invitation link copied.')}catch{setError('Copy was blocked by the browser. Select and copy the link manually.')}}
 return <section className="surface table-surface"><div className="section-heading"><div><h2>School invitations</h2><p className="muted">Invite school administrators, instructors and learners by email or secure link.</p></div><span className="tag">{rows.filter(r=>r.status==='pending'&&new Date(r.expires_at)>new Date()).length} pending</span></div>
 {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}
 <form className="form-grid" onSubmit={create}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="person@example.com"/></label><label>School role<select value={role} onChange={e=>setRole(e.target.value)}><option value="learner">Learner</option><option value="instructor">Instructor</option><option value="school_admin">School administrator</option></select></label><div className="form-actions"><button className="primary" disabled={busy||!email.trim()}><UserPlus size={16}/>{busy?'Creating…':'Create invitation'}</button><button type="button" className="secondary" onClick={load}><RefreshCw size={15}/> Refresh</button></div></form>
 {latest&&<div className="notice success"><b>Secure invitation link</b><p className="mono" style={{overflowWrap:'anywhere'}}>{latest}</p><button className="secondary small-button" type="button" onClick={()=>copy(latest)}><Copy size={14}/> Copy link</button><p className="fine-print">This single-use link expires after seven days. The invitee must sign in with the invited email address and verify it before accepting.</p></div>}
 <div className="table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.email}</td><td>{r.role.replace('_',' ')}</td><td><span className={'tag '+(r.status==='accepted'?'green':r.status==='pending'?'amber':'')}>{r.status}</span></td><td>{new Date(r.expires_at).toLocaleString()}</td><td>{r.status==='pending'&&<><button type="button" className="secondary small-button" disabled={busy} onClick={()=>reissue(r)}><RotateCcw size={14}/> Reissue link</button> <button type="button" className="secondary small-button" disabled={busy} onClick={()=>revoke(r.id)}>Revoke</button></>}</td></tr>)}</tbody></table></div>
 <p className="fine-print"><ShieldCheck size={13}/> Invitations are single-use. <Mail size={13}/> If Resend email delivery is configured, the invitation is sent automatically. Otherwise, share the secure link.</p></section>
}