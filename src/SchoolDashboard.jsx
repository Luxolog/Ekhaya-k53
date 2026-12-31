import React,{useEffect,useMemo,useState} from 'react';
import {Activity,BookOpen,GraduationCap,RefreshCw,Users} from 'lucide-react';
import SchoolInvitations from './SchoolInvitations';
import SchoolBranding from './SchoolBranding';
import SchoolTestBuilder from './SchoolTestBuilder';
import SchoolStudySettings from './SchoolStudySettings';
import SchoolStudyManualAssignments from './SchoolStudyManualAssignments';

export default function SchoolDashboard({client,school}){
 const [showSettings,setShowSettings]=useState(false),[schoolRecord,setSchoolRecord]=useState(school);
 const [members,setMembers]=useState([]),[submissions,setSubmissions]=useState([]),[tests,setTests]=useState([]),[assignments,setAssignments]=useState([]),[loginActivity,setLoginActivity]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[filter,setFilter]=useState('all'),[assigning,setAssigning]=useState(false),[instructor,setInstructor]=useState(''),[learner,setLearner]=useState('');
 const [categories,setCategories]=useState([]),[versions,setVersions]=useState([]),[questions,setQuestions]=useState([]),[authorTitle,setAuthorTitle]=useState('School practice questions'),[versionId,setVersionId]=useState(''),[categoryId,setCategoryId]=useState(''),[questionCode,setQuestionCode]=useState(''),[prompt,setPrompt]=useState(''),[optionTexts,setOptionTexts]=useState(['','','','']),[correctKey,setCorrectKey]=useState('A'),[authorBusy,setAuthorBusy]=useState(false),[editingQuestionId,setEditingQuestionId]=useState('');
 const canManage=['school_owner','school_admin'].includes(school.my_role);
 const canOperate=canManage&&school.status==='active';
 useEffect(()=>setSchoolRecord(school),[school.id]);
 if(showSettings)return <SchoolBranding client={client} school={schoolRecord} onBack={()=>setShowSettings(false)} onSaved={updated=>setSchoolRecord(updated)}/>;
 async function load(){
  setLoading(true);setError('');
  try{
   const {data:m,error:me}=await client.from('school_memberships').select('id,user_id,role,status,created_at').eq('school_id',school.id).order('created_at',{ascending:false});
   if(me)throw me;
   const rows=m||[];const userIds=rows.map(x=>x.user_id);
   if(userIds.length){const {data:profiles,error:pe}=await client.from('profiles').select('id,full_name').in('id',userIds);if(pe)throw pe;const names=new Map((profiles||[]).map(p=>[p.id,p.full_name]));rows.forEach(x=>{x.full_name=names.get(x.user_id)||null})}
   setMembers(rows);
   const learnerIdsForActivity=rows.filter(x=>x.role==='learner').map(x=>x.user_id);
   if(learnerIdsForActivity.length){
    const {data:activity,error:activityError}=await client.from('learner_activity_events').select('id,learner_user_id,event_type,event_at,metadata').eq('school_id',school.id).in('learner_user_id',learnerIdsForActivity).order('event_at',{ascending:false}).limit(100);
    if(activityError)throw activityError;
    const activityNames=new Map(rows.map(x=>[x.user_id,x.full_name||x.user_id]));
    setLoginActivity((activity||[]).map(x=>({...x,learner_name:activityNames.get(x.learner_user_id)||'Learner'})));
   }else setLoginActivity([]);
   const [{data:cats,error:ce},{data:vers,error:ve},{data:qs,error:qe}]=await Promise.all([client.from('content_categories').select('id,name').eq('is_active',true).order('name'),client.from('content_versions').select('id,title,status,version_code,notes').like('notes','School-scoped practice content; school_id='+school.id).order('created_at',{ascending:false}),client.from('questions').select('id,question_code,prompt,status,category_id,content_version_id').eq('school_id',school.id).order('created_at',{ascending:false})]);
   if(ce||ve||qe)throw ce||ve||qe;setCategories(cats||[]);setVersions(vers||[]);setQuestions(qs||[]);if(!categoryId&&cats?.length)setCategoryId(cats[0].id);if(!versionId&&vers?.length)setVersionId(vers[0].id);
   const {data:assigned,error:ae}=await client.from('school_instructor_learners').select('id,instructor_user_id,learner_user_id').eq('school_id',school.id);if(ae)throw ae;setAssignments(assigned||[]);
   const learnerIds=rows.filter(x=>x.role==='learner'&&x.status==='active').map(x=>x.user_id);
   if(learnerIds.length){const [{data:s,error:se},{data:t,error:te}]=await Promise.all([
    client.from('test_submissions').select('id,learner_user_id,session_id,total_questions,correct_answers,score_percent,passed,completed_at,test_sessions!inner(school_id)').in('learner_user_id',learnerIds).eq('test_sessions.school_id',school.id).order('completed_at',{ascending:false}).limit(300),
    client.from('test_sessions').select('id,learner_user_id,test_template_id,status,created_at').eq('school_id',school.id).order('created_at',{ascending:false}).limit(300)
   ]);if(se||te)throw se||te;setSubmissions(s||[]);setTests(t||[])}else{setSubmissions([]);setTests([])}
  }catch(e){setError(e?.message||'Could not load school dashboard. Please refresh and try again.')}
  finally{setLoading(false)}
 }
 useEffect(()=>{load()},[school.id]);
 const learners=members.filter(m=>m.role==='learner'&&m.status==='active');
 const filtered=members.filter(m=>filter==='all'||m.role===filter);
 const average=submissions.length?Math.round(submissions.reduce((a,b)=>a+Number(b.score_percent||0),0)/submissions.length):0;
  const suspendedMembers=members.filter(m=>m.status==='suspended').length;
  const inactiveMembers=members.filter(m=>m.status!=='active').length;
  const learnersWithResults=new Set(submissions.map(s=>s.learner_user_id)).size;
  const passRate=submissions.length?Math.round(submissions.filter(s=>s.passed).length/submissions.length*100):0;
 async function assignLearner(e){
  e.preventDefault();setError('');setMessage('');setAssigning(true);
  try{const {data:user,error:ue}=await client.auth.getUser();if(ue||!user?.user)throw ue||new Error('Your session could not be verified. Please sign in again.');
  const instructorMember=members.find(m=>m.user_id===instructor&&m.role==='instructor'&&m.status==='active');const learnerMember=members.find(m=>m.user_id===learner&&m.role==='learner'&&m.status==='active');if(!instructorMember||!learnerMember)throw new Error('Choose an active instructor and active learner from this school.');
  if(assignments.some(a=>a.instructor_user_id===instructor&&a.learner_user_id===learner))throw new Error('This learner is already assigned to that instructor.');
  const {error}=await client.from('school_instructor_learners').insert({school_id:school.id,instructor_user_id:instructor,learner_user_id:learner,assigned_by:user.user.id});if(error)throw error;
  setMessage('Learner assigned to instructor.');setInstructor('');setLearner('');await load()}
  catch(e){setError(e?.message||'Learner could not be assigned. Please try again.')}
  finally{setAssigning(false)}
 }
 async function removeAssignment(id){setError('');setMessage('');try{const {error}=await client.from('school_instructor_learners').delete().eq('id',id);if(error)throw error;setMessage('Instructor assignment removed.');await load()}catch(e){setError(e?.message||'Assignment could not be removed. Please refresh and try again.')}}
 async function changeMember(row,field,value){
  if(!canManage)return;
  if(field==='role'&&!['instructor','learner'].includes(value)){
   setError('School managers may assign instructor or learner roles only. School-admin elevation is reserved for Ekhaya platform administrators.');
   return;
  }
  if(field==='status'&&!['active','invited','suspended','removed'].includes(value)){
   setError('Choose a permitted school membership status.');
   return;
  }
  setError('');setMessage('');
  try{const {error}=await client.from('school_memberships').update({[field]:value}).eq('id',row.id).eq('school_id',school.id);if(error)throw error;setMessage('School membership updated.');await load()}catch(e){setError(e?.message||'Membership could not be updated. Please try again.')}
 }
 const recent=submissions.slice(0,12);
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">SCHOOL OPERATIONS</p><h1>{school.name}</h1><p className="muted">Monitor your team, learner activity and practice-test outcomes.</p></div><div className="form-actions"><button className="secondary" onClick={()=>setShowSettings(true)}>Branding & school settings</button><button className="secondary" onClick={load}><RefreshCw size={15}/> Refresh</button></div></div>
  {error&&<div className="notice error">{error}</div>}{message&&<div className="notice success">{message}</div>}
  {canOperate&&<section className="surface table-surface" aria-label="School practice question authoring"><div className="section-heading"><div><h2>School practice question bank</h2>{editingQuestionId&&<p className="notice">Editing saved question. Saving changes resets it to draft so it must be reviewed again.</p>}<p className="muted">Create school-owned practice questions manually. Each question needs 2–6 options and exactly one correct answer. This is school practice content, not certified official K53 material.</p></div><span className="tag">School-owned</span></div>
 <form className="form-grid" onSubmit={async e=>{e.preventDefault();setError('');setMessage('');setAuthorBusy(true);try{let selectedVersion=versionId;if(!selectedVersion){const {data,error}=await client.rpc('k53_school_create_content_version',{p_school_id:school.id,p_title:authorTitle});if(error)throw error;selectedVersion=data;setVersionId(data);await load()}const trimmedOptions=optionTexts.map(text=>text.trim());const lastFilled=trimmedOptions.reduce((last,text,index)=>text?index:last,-1);if(lastFilled<1)throw new Error('Enter at least two answer options.');if(trimmedOptions.slice(0,lastFilled+1).some(text=>!text))throw new Error('Fill answer options in order without leaving gaps.');const options=trimmedOptions.slice(0,lastFilled+1).map((text,i)=>({option_key:String.fromCharCode(65+i),option_text:text,is_correct:correctKey===String.fromCharCode(65+i)}));if(options.filter(x=>x.is_correct).length!==1)throw new Error('Choose exactly one correct answer.');const {error}=editingQuestionId?await client.rpc('k53_school_update_question',{p_school_id:school.id,p_question_id:editingQuestionId,p_category_id:categoryId,p_question_code:questionCode.trim(),p_prompt:prompt.trim(),p_options:options}):await client.rpc('k53_school_create_question',{p_school_id:school.id,p_content_version_id:selectedVersion,p_category_id:categoryId,p_question_code:questionCode.trim(),p_prompt:prompt.trim(),p_explanation:null,p_options:options});if(error)throw error;setMessage(editingQuestionId?'Question updated and returned to draft review.':'Question saved as a draft. Review it below before publishing the content version.');setEditingQuestionId('');setQuestionCode('');setPrompt('');setOptionTexts(['','','','']);setCorrectKey('A');await load()}catch(e){setError(e?.message||'Question could not be saved.')}finally{setAuthorBusy(false)}}}>
 <label>Content version title<input required value={authorTitle} onChange={e=>setAuthorTitle(e.target.value)} /></label><label>Draft version<select value={versionId} onChange={e=>setVersionId(e.target.value)}><option value="">Create new version on save</option>{versions.filter(v=>v.status==='draft').map(v=><option key={v.id} value={v.id}>{v.title} · {v.version_code}</option>)}</select></label>
 <label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Choose category</option>{categories.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Question code<input required value={questionCode} onChange={e=>setQuestionCode(e.target.value)} placeholder="e.g. SCHOOL-Q001"/></label>
 <label className="full-width">Question / prompt<textarea required rows={3} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Type the question here"/></label>
 {optionTexts.map((value,i)=><label key={i}>Option {String.fromCharCode(65+i)}<input value={value} onChange={e=>setOptionTexts(prev=>prev.map((x,j)=>j===i?e.target.value:x))}/></label>)}<label>Correct answer<select value={correctKey} onChange={e=>setCorrectKey(e.target.value)}>{optionTexts.map((_,i)=><option key={i} value={String.fromCharCode(65+i)}>Option {String.fromCharCode(65+i)}</option>)}</select></label><div className="form-actions"><button className="primary" disabled={authorBusy||!categoryId||!prompt.trim()||!questionCode.trim()}>{authorBusy?'Saving…':editingQuestionId?'Save question changes':'Save draft question'}</button></div></form>
 <div className="section-heading"><h3>School questions ({questions.length})</h3><button className="secondary small-button" onClick={load}>Refresh</button></div>{questions.length===0?<p className="muted">No school questions created yet.</p>:<div className="table-wrap"><table><thead><tr><th>Code</th><th>Question</th><th>Status</th><th>Actions</th><th>Review</th></tr></thead><tbody>{questions.map(q=><tr key={q.id}><td>{q.question_code}</td><td>{q.prompt}</td><td><span className="tag">{q.status}</span></td><td>{['draft','review','rejected'].includes(q.status)&&<button className="secondary small-button" onClick={async()=>{try{const {data,error}=await client.rpc('k53_school_get_question_for_edit',{p_school_id:school.id,p_question_id:q.id});if(error)throw error;setEditingQuestionId(q.id);setCategoryId(data.category_id);setQuestionCode(data.question_code);setPrompt(data.prompt);const opts=data.options||[];setOptionTexts(Array.from({length:4},(_,i)=>opts[i]?.option_text||''));setCorrectKey(opts.find(x=>x.is_correct)?.option_key||'A');setVersionId(q.content_version_id);setMessage('Question loaded for editing.');}catch(e){setError(e.message||'Could not load question for editing')}}}>Edit question</button>}</td><td>{q.status==='draft'&&<div className="inline-controls"><button className="mini-approve" onClick={async()=>{try{const {error}=await client.rpc('k53_school_review_question',{p_school_id:school.id,p_question_id:q.id,p_approved:true});if(error)throw error;setMessage('Question approved.');await load()}catch(e){setError(e.message||'Review failed')}}}>Approve</button><button className="mini-reject" onClick={async()=>{try{const {error}=await client.rpc('k53_school_review_question',{p_school_id:school.id,p_question_id:q.id,p_approved:false});if(error)throw error;setMessage('Question rejected.');await load()}catch(e){setError(e.message||'Review failed')}}}>Reject</button></div>}</td></tr>)}</tbody></table></div>}
 {versions.filter(v=>v.status==='draft').map(v=><div className="list-row" key={v.id}><span><b>{v.title}</b><small>{v.version_code} · Draft</small></span><button className="mini-approve" onClick={async()=>{try{const {error}=await client.rpc('k53_school_publish_version',{p_school_id:school.id,p_version_id:v.id});if(error)throw error;setMessage('School content version published.');await load();}catch(e){setError(e.message||'Version could not be published');}}}>Publish version</button></div>)}
 </section>}
  <div className="mini-stats school-dash-stats"><div><b>{members.length}</b><span><Users size={13}/> Team members</span></div><div><b>{learners.length}</b><span><GraduationCap size={13}/> Active learners</span></div><div><b>{tests.length}</b><span><BookOpen size={13}/> Test sessions</span></div><div><b>{average}%</b><span><Activity size={13}/> Average score</span></div><div><b>{passRate}%</b><span><Activity size={13}/> Pass rate</span></div><div><b>{learnersWithResults}</b><span><GraduationCap size={13}/> Learners with results</span></div><div><b>{suspendedMembers}</b><span><Users size={13}/> Suspended members</span></div></div>
  {canOperate&&<SchoolStudySettings client={client} school={school}/>}
  {canOperate&&<SchoolStudyManualAssignments client={client} school={school} canManage={canManage}/ >}
  {canOperate&&<SchoolTestBuilder client={client} school={school}/>}
  {canOperate&&<SchoolInvitations client={client} school={school}/>}
  <section className="surface table-surface"><div className="section-heading"><div><h2>School team</h2><p className="muted">Manage members who have accepted an invitation or already belong to this school.</p></div><span className="tag">{members.length} members</span></div>
   <div className="toolbar-row"><label>Show <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Everyone</option><option value="school_owner">Owners</option><option value="school_admin">School admins</option><option value="instructor">Instructors</option><option value="learner">Learners</option></select></label></div>
   {loading?<p className="muted">Loading school members…</p>:filtered.length===0?<p className="muted">No members in this view yet.</p>:<div className="table-wrap"><table><thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Joined</th><th>Controls</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}><td>{row.full_name||'K53 account'}<small className="mono" style={{display:'block'}}>{row.user_id.slice(0,8)}…</small></td><td>{row.role.replace('_',' ')}</td><td><span className={'tag '+(row.status==='active'?'green':row.status==='invited'?'amber':'')}>{row.status}</span></td><td>{new Date(row.created_at).toLocaleDateString()}</td><td>{canManage&&row.role!=='school_owner'?<div className="inline-controls"><select aria-label="Member role" value={row.role} onChange={e=>changeMember(row,'role',e.target.value)}><option value="instructor">Instructor</option><option value="learner">Learner</option></select><select aria-label="Member status" value={row.status} onChange={e=>changeMember(row,'status',e.target.value)}><option value="active">Active</option><option value="invited">Invited</option><option value="suspended">Suspended</option><option value="removed">Removed</option></select></div>:<span className="muted">View only</span>}</td></tr>)}</tbody></table></div>}
   <p className="fine-print">School managers can assign instructor or learner roles. School-admin elevation is reserved for platform administrators. New members should join through a secure school invitation.</p>
  </section>
  {canOperate&&<section className="surface table-surface"><div className="section-heading"><div><h2>Instructor assignments</h2><p className="muted">Assign active school learners to active instructors.</p></div><button className="primary small-button" onClick={()=>setAssigning(v=>!v)}>Assign learner</button></div>
   {assigning&&<form className="form-grid" onSubmit={assignLearner}><label>Instructor<select required value={instructor} onChange={e=>setInstructor(e.target.value)}><option value="">Choose instructor</option>{members.filter(m=>m.role==='instructor'&&m.status==='active').map(m=><option key={m.user_id} value={m.user_id}>{m.full_name||m.user_id.slice(0,8)}</option>)}</select></label><label>Learner<select required value={learner} onChange={e=>setLearner(e.target.value)}><option value="">Choose learner</option>{learners.map(m=><option key={m.user_id} value={m.user_id}>{m.full_name||m.user_id.slice(0,8)}</option>)}</select></label><div className="form-actions"><button className="primary" disabled={!instructor||!learner}>Save assignment</button><button type="button" className="secondary" onClick={()=>setAssigning(false)}>Cancel</button></div></form>}
   {assignments.length===0?<p className="muted">No instructor assignments yet.</p>:<div className="table-wrap"><table><thead><tr><th>Instructor</th><th>Learner</th><th>Assigned</th></tr></thead><tbody>{assignments.map(a=><tr key={a.id}><td>{members.find(m=>m.user_id===a.instructor_user_id)?.full_name||'Instructor'}</td><td>{members.find(m=>m.user_id===a.learner_user_id)?.full_name||'Learner'}</td><td><button className="secondary small-button" onClick={()=>removeAssignment(a.id)}>Remove</button></td></tr>)}</tbody></table></div>}
  </section>}
  <section className="surface table-surface"><div className="section-heading"><div><h2>Recent learner results</h2><p className="muted">Completed test submissions for active school learners.</p></div><span className="tag">{submissions.length} results</span></div>
   {recent.length===0?<p className="muted">No completed learner tests have been recorded for this school yet.</p>:<div className="table-wrap"><table><thead><tr><th>Completed</th><th>Learner</th><th>Score</th><th>Correct</th><th>Outcome</th></tr></thead><tbody>{recent.map(r=>{const member=members.find(m=>m.user_id===r.learner_user_id);return <tr key={r.id}><td>{new Date(r.completed_at).toLocaleString()}</td><td>{member?.full_name||'Learner'}</td><td><b>{Number(r.score_percent).toFixed(0)}%</b></td><td>{r.correct_answers}/{r.total_questions}</td><td><span className={'tag '+(r.passed?'green':'amber')}>{r.passed?'Passed':'Not passed'}</span></td></tr>})}</tbody></table></div>}
  </section>
  <section className="surface table-surface"><div className="section-heading"><div><h2>Learner login activity</h2><p className="muted">Recent learner dashboard sign-ins recorded for this school.</p></div><span className="tag">{loginActivity.length} events</span></div>
   {loginActivity.length===0?<p className="muted">No learner logins recorded yet. Activity appears after the login migration is applied and learners sign in.</p>:<div className="table-wrap"><table><thead><tr><th>Learner</th><th>Activity</th><th>Login time</th></tr></thead><tbody>{loginActivity.map(a=><tr key={a.id}><td>{a.learner_name}</td><td>{a.event_type.replaceAll('_',' ')}</td><td>{new Date(a.event_at).toLocaleString()}</td></tr>)}</tbody></table></div>}
  </section>
 </div>;
}
