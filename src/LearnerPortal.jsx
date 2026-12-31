import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowRight, BookOpen, CheckCircle2, Clock3, GraduationCap, LogOut, RotateCcw, ShieldCheck } from 'lucide-react';

function formatTime(seconds) {
  const m=Math.floor(seconds/60).toString().padStart(2,'0');
  const s=(seconds%60).toString().padStart(2,'0');
  return m+':'+s;
}

export default function LearnerPortal({ client, user, onSignOut, branding, membershipConfirmed = false }) {
  const refreshSequence=useRef(0);
  const [profile,setProfile]=useState(null);
  const [entitlement,setEntitlement]=useState(null);
  const [tests,setTests]=useState([]);
 const [studyManuals,setStudyManuals]=useState([]),[studyChapters,setStudyChapters]=useState([]),[studyProgress,setStudyProgress]=useState([]),[activeChapter,setActiveChapter]=useState(null);
  const [history,setHistory]=useState([]);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [sessionId,setSessionId]=useState(null);
  const [activeTest,setActiveTest]=useState(null);
  const [answers,setAnswers]=useState({});
  const [remaining,setRemaining]=useState(0);
  const [submitting,setSubmitting]=useState(false);
  const [savingAnswer,setSavingAnswer]=useState(false);
  const [result,setResult]=useState(null);
  const [review,setReview]=useState([]);
  const [answerFeedback,setAnswerFeedback]=useState(null);
  const [currentQuestionIndex,setCurrentQuestionIndex]=useState(0);
  const [profileEditing,setProfileEditing]=useState(false);
  const [profileName,setProfileName]=useState('');
  const [profileSaving,setProfileSaving]=useState(false);
  const [profileMessage,setProfileMessage]=useState('');

  // Record one learner-dashboard login event per authenticated session.
  // sessionStorage prevents React remounts or tab switches from creating duplicate login rows.
  useEffect(()=>{
    if(!user?.id)return;
    const sessionKey='k53-learner-login-'+user.id+'-'+(client.auth?.getSession? 'session':'auth');
    let alreadyLogged=false;
    try{alreadyLogged=sessionStorage.getItem(sessionKey)==='logged'}catch{}
    if(alreadyLogged)return;
    let active=true;
    (async()=>{
      const {data:authData}=await client.auth.getSession();
      const token=authData?.session?.access_token;
      const key='k53-learner-login-'+user.id+'-'+(token||'session');
      try{if(sessionStorage.getItem(key)==='logged')return}catch{}
      const {error:activityError}=await client.rpc('k53_record_learner_login',{p_school_id:branding?.school_id||null});
      if(!active)return;
      if(activityError)setError('Your learning dashboard opened, but login activity could not be recorded: '+activityError.message);
      else try{sessionStorage.setItem(key,'logged')}catch{}
    })();
    return()=>{active=false};
  },[user?.id,branding?.school_id,client]);

  async function refresh() {
    const refreshId=++refreshSequence.current;
    setBusy(true);setError('');
    try{
    // Existing active memberships are already authenticated and scoped by the parent
    // workspace selector. Domain joining is only for a learner arriving without one.
    const joinResult=branding?.school_id && !membershipConfirmed
      ? await client.rpc('k53_join_school_by_domain',{p_domain:window.location.hostname})
      : null;
    if(joinResult?.error)setError(joinResult.error.message);
    const assignedResult=branding?.school_id
      ? await client.from('school_test_learner_assignments').select('test_template_id').eq('school_id',branding.school_id).eq('learner_user_id',user.id)
      : null;
    const assignedIds=(assignedResult?.data||[]).map(row=>row.test_template_id);
    if(branding?.school_id){
      const {data:manualAssignments,error:manualError}=await client.from('school_study_manual_assignments').select('manual_id').eq('school_id',branding.school_id).eq('enabled',true);
      if(manualError)setError(manualError.message);
      const manualIds=(manualAssignments||[]).map(row=>row.manual_id);
      if(manualIds.length){
        const [{data:manualRows,error:manualRowsError},{data:chapterRows,error:chapterRowsError},{data:progressRows,error:progressError}]=await Promise.all([
          client.from('study_manuals').select('id,code,title,description,version,audience_codes').in('id',manualIds).eq('status','published').order('title'),
          client.from('study_manual_chapters').select('id,manual_id,chapter_code,title,summary,body_markdown,topic_code,display_order').in('manual_id',manualIds).eq('status','published').order('display_order'),
          client.from('learner_study_progress').select('chapter_id,status,last_position,completed_at').eq('school_id',branding.school_id).eq('learner_user_id',user.id)
        ]);
        if(manualRowsError||chapterRowsError||progressError)setError(manualRowsError?.message||chapterRowsError?.message||progressError?.message);
        setStudyManuals(manualRows||[]);setStudyChapters(chapterRows||[]);setStudyProgress(progressRows||[]);
      }else{setStudyManuals([]);setStudyChapters([]);setStudyProgress([]);}
    }else{setStudyManuals([]);setStudyChapters([]);setStudyProgress([]);}

    const testQuery=branding?.school_id
      ? (assignedIds.length
        ? client.from('test_templates').select('id,code,title,description,duration_minutes,pass_mark_percent,total_marks,test_template_questions(question_id,display_order)').eq('status','published').in('id',assignedIds).order('title')
        : Promise.resolve({data:[],error:null}))
      : client.from('test_templates').select('id,code,title,description,duration_minutes,pass_mark_percent,test_template_questions(question_id,display_order)').eq('status','published').order('title');
    const [p,e,t,h]=await Promise.all([
      client.from('profiles').select('full_name').eq('id',user.id).maybeSingle(),
      client.from('learner_entitlements').select('plan_code,free_tests_granted,free_tests_used,paid_tests_quota,paid_tests_used,billing_period_end,entitlement_status').eq('user_id',user.id).maybeSingle(),
      testQuery,
      client.from('test_submissions').select('id,total_questions,correct_answers,score_percent,passed,completed_at,test_sessions(test_template_id,test_templates(title))').eq('learner_user_id',user.id).order('completed_at',{ascending:false}).limit(20)
    ]);
    if(assignedResult?.error)setError(assignedResult.error.message);
    if(refreshId!==refreshSequence.current)return;
    if(p.error||e.error||t.error||h.error)setError(p.error?.message||e.error?.message||t.error?.message||h.error?.message||'Unable to load your learning workspace.');
    setProfile(p.data);setProfileName(p.data?.full_name||'');setEntitlement(e.data);setHistory(h.data||[]);
    console.info('[K53 learner] test templates fetched', {count:(t.data||[]).length, ids:(t.data||[]).map(x=>x.id), refreshId});
    const preparedTests=await Promise.all((t.data||[]).filter(x=>(x.test_template_questions||[]).length>0).map(async test=>{
      const ordered=[...test.test_template_questions].sort((a,b)=>a.display_order-b.display_order);
      const questionIds=ordered.map(row=>row.question_id);
      console.info('[K53 learner] preparing template', {title:test.title, questionIds, refreshId});
      const {data:questionData,error:questionError}=await client.from('questions')
        .select('id,prompt,explanation,question_options(id,option_key,option_text),question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id,display_width,display_height)')
        .in('id',questionIds);
      if(questionError)setError(questionError.message);
      console.info('[K53 learner] question rows loaded', {title:test.title, count:(questionData||[]).length, error:questionError?.message, refreshId});
      const questionById=new Map((questionData||[]).map(q=>[q.id,q]));
      const preparedQuestions=await Promise.all(ordered.map(async row=>{
        const q=questionById.get(row.question_id);
        if(!q)return {...row,questions:null};
        const optionIds=(q.question_options||[]).map(option=>option.id);
        const optionMediaResult=optionIds.length
          ? await client.from('question_media').select('id,storage_path,alt_text,caption,media_type,display_order,option_id').in('option_id',optionIds)
          : {data:[],error:null};
        if(optionMediaResult.error)setError(optionMediaResult.error.message);
        console.info('[K53 learner] option media loaded', {title:test.title, count:(optionMediaResult.data||[]).length, error:optionMediaResult.error?.message, refreshId});
        const signMedia=async item=>{
          const {data:signed,error:signError}=await client.storage.from('k53-content').createSignedUrl(item.storage_path,3600);
          if(signError)setError(signError.message);
          return {...item,display_url:signed?.signedUrl||''};
        };
        const media=await Promise.all((q.question_media||[]).filter(item=>!item.option_id).map(signMedia));
        const options=await Promise.all((q.question_options||[]).map(async option=>({...option,question_media:await Promise.all((optionMediaResult.data||[]).filter(item=>item.option_id===option.id).map(signMedia))})));
        return {...row,questions:{...q,question_media:media,question_options:options}};
      }));
      return {...test,test_template_questions:preparedQuestions};
    }));
    if(refreshId!==refreshSequence.current)return;
    console.info('[K53 learner] prepared tests ready', {count:preparedTests.length, titles:preparedTests.map(x=>x.title), refreshId, latest:refreshSequence.current});
    setTests(preparedTests);
    // Recover the learner's own unexpired attempt after a browser refresh.
    // Recover active attempts through a narrowly scoped server RPC. Direct table
    // reads can be hidden by layered school/device RLS policies even when the
    // learner owns the attempt, so let the server validate ownership and scope.
    // Device lease registration and session creation can finish just after the
    // learner portal's initial refresh. A null recovery result is therefore
    // retried once after a short delay before we conclude there is no open test.
    let {data:openSessionResult,error:openSessionError}=await client.rpc('k53_get_active_test_session');
    let openSession=Array.isArray(openSessionResult)?openSessionResult[0]:openSessionResult;
    if(!openSession&&!openSessionError&&refreshId===refreshSequence.current){
      await new Promise(resolve=>setTimeout(resolve,300));
      if(refreshId===refreshSequence.current){
        const retryResult=await client.rpc('k53_get_active_test_session');
        openSessionResult=retryResult.data;
        openSessionError=retryResult.error;
        openSession=Array.isArray(openSessionResult)?openSessionResult[0]:openSessionResult;
      }
    }
    console.info('[K53 learner] session restore query result',{sessionId:openSession?.id,testTemplateId:openSession?.test_template_id,schoolId:openSession?.school_id,status:openSession?.status,sessionLearnerId:openSession?.learner_user_id,createdAt:openSession?.created_at,error:openSessionError?.message,refreshId,preparedTestIds:preparedTests.map(test=>test.id),schoolContext:branding?.school_id});
    if(openSession){
      const matchingTest=preparedTests.find(test=>test.id===openSession.test_template_id);
      const belongsToContext=branding?.school_id
        ? openSession.school_id===branding.school_id
        : openSession.school_id===null;
      if(matchingTest&&belongsToContext){
        const {data:drafts,error:draftError}=await client.rpc('k53_get_test_answer_drafts',{p_session_id:openSession.id});
        if(!draftError&&Array.isArray(drafts)){
          const restored=Object.fromEntries(drafts.map(row=>[row.question_id,row.option_id]));
          setSessionId(openSession.id);
          setActiveTest({...matchingTest,expires_at:openSession.expires_at});
          setAnswers(restored);
          setCurrentQuestionIndex(0);
        } else if(draftError) setError('An unfinished test was found, but saved answers could not be restored: '+draftError.message);
      }
    }
    }catch(refreshError){
      console.error('[K53 learner] workspace refresh failed',{refreshId,error:refreshError?.message});
      if(refreshId===refreshSequence.current)setError(refreshError?.message||'Unable to load your learning workspace. Please refresh and try again.');
    }finally{
      if(refreshId===refreshSequence.current)setBusy(false);
    }
  }
  useEffect(()=>{console.info('[K53 learner] portal state committed',{tests:tests.length,testTitles:tests.map(test=>test.title),activeTest:activeTest?.title,busy,refreshSequence:refreshSequence.current});},[tests,activeTest,busy]);
  useEffect(()=>{refresh();return()=>{refreshSequence.current++}},[branding?.school_id,user?.id,client]);
  useEffect(()=>{
    if(!sessionId||!activeTest)return;
    const tick=()=>setRemaining(Math.max(0,Math.floor((new Date(activeTest.expires_at).getTime()-Date.now())/1000)));
    tick();const timer=setInterval(tick,1000);return()=>clearInterval(timer);
  },[sessionId,activeTest]);
  useEffect(()=>{
    if(sessionId&&activeTest&&new Date(activeTest.expires_at).getTime()<=Date.now()&&!result&&!submitting) {
      setError('Time is up. This attempt has ended. Return to your practice library to start another test. No test credit is used for an unsubmitted attempt.');
    }
  },[remaining,sessionId,activeTest,result,submitting]);

  const used=entitlement?.plan_code==='free'?entitlement.free_tests_used:entitlement?.paid_tests_used;
  const quota=entitlement?.plan_code==='free'?entitlement.free_tests_granted:entitlement?.paid_tests_quota;
  const left=entitlement?.plan_code==='premium_plus'?'Unlimited':Math.max(0,(quota||0)-(used||0));
  const questionRows=activeTest?.test_template_questions||[];
  const orderedQuestions=useMemo(()=>questionRows.map(row=>row.questions).filter(Boolean),[activeTest]);
  const answered=Object.keys(answers).length;
  const currentQuestion=orderedQuestions[currentQuestionIndex];

  async function saveProfile(e) {
    e.preventDefault();setProfileMessage('');setError('');
    const cleanName=profileName.trim();
    if(!cleanName){setError('Please enter your full name.');return;}
    setProfileSaving(true);
    const {data,error:saveError}=await client.from('profiles').update({full_name:cleanName,updated_at:new Date().toISOString()}).eq('id',user.id).select('full_name').maybeSingle();
    if(saveError||!data){setError(saveError?.message||'Your profile could not be saved.');}
    else {setProfile(data);setProfileName(data.full_name||'');setProfileEditing(false);setProfileMessage('Your learner profile has been updated.');}
    setProfileSaving(false);
  }
  async function startTest(test) {
    setError('');setResult(null);setBusy(true);
    const {data,error}=branding?.school_id
      ? await client.rpc('k53_start_or_resume_school_test_session',{p_school_id:branding.school_id,p_test_template_id:test.id})
      : await client.rpc('k53_start_or_resume_test_session',{p_test_template_id:test.id});
    if(error){setError(error.message);setBusy(false);return}
    if(!data){setError('The server did not return a test session. Please refresh your practice library and try again.');setBusy(false);return}
    const {data:session,error:sessionError}=await client.from('test_sessions').select('id,expires_at').eq('id',data).single();
    if(sessionError||!session?.expires_at){
      setSessionId(data);
      setBusy(false);
      setError('Your test session was created, but the server expiry could not be loaded. Refresh the library and retry; the assessment will not start with an estimated timer.');
      return;
    }
    const {data:drafts,error:draftError}=await client.rpc('k53_get_test_answer_drafts',{p_session_id:data});
    if(draftError||!Array.isArray(drafts)){
      setBusy(false);
      setError('Your existing test session was found, but saved answers could not be restored. Please retry; the same session will be reused. '+(draftError?.message||''));
      return;
    }
    const restored=Object.fromEntries(drafts.map(row=>[row.question_id,row.option_id]));
    setSessionId(data);setAnswerFeedback(null);setActiveTest({...test,expires_at:session.expires_at});setAnswers(restored);setCurrentQuestionIndex(0);setBusy(false);
  }
  async function submitTest() {
    if(!sessionId||submitting)return;
    if(answered!==orderedQuestions.length){setError('Please answer every question before submitting.');return}
    setSubmitting(true);setError('');
    const payload=orderedQuestions.map(q=>({question_id:q.id,option_id:answers[q.id]}));
    const {data,error}=await client.rpc('k53_submit_test',{p_session_id:sessionId,p_answers:payload});
    if(error){setError(error.message);setSubmitting(false);return}
    if(data?.expired){
      setSessionId(null);setActiveTest(null);setAnswers({});
      setError('This test session has expired. Your unfinished attempt did not use a test credit.');
      setSubmitting(false);refresh();return;
    }
    const {data:reviewData,error:reviewError}=await client.rpc('k53_get_test_review',{p_session_id:sessionId});
    if(reviewError||!Array.isArray(reviewData)){
      setError('Your result was saved, but answer review could not be loaded. Select Finish and submit again to safely retrieve the saved result and retry the review.');
      setSubmitting(false);
      return;
    }
    setReview(reviewData);setResult({...data,total_marks:activeTest?.total_marks||data.total_questions});setSubmitting(false);setSessionId(null);setActiveTest(null);refresh();
  }
  function leaveTest(){setSessionId(null);setActiveTest(null);setAnswers({});setResult(null);setError('Your test was not submitted, so it has not used a test credit.')}
  if(busy&&!entitlement&&!activeTest)return <div className="learner-loading">Loading your K53 workspace…</div>;

  return <div className="learner-shell" style={branding?{"--school-primary":branding.primary_color,"--school-secondary":branding.secondary_color,"--school-accent":branding.accent_color}:undefined}>
    <header className="learner-header"><div className="learner-brand"><span className="brand-mark small">{branding?.logo_url?<img src={branding.logo_url} alt="" />:(branding?.school_name||"E").slice(0,1)}</span><span><b>{branding?.school_name||"EKHAYA K53"}</b><small>LEARNER SPACE</small></span></div><div className="learner-account"><span className="avatar">{(user.email||'L')[0].toUpperCase()}</span><span>{profile?.full_name||user.email}</span><button className="secondary small-button" onClick={onSignOut}><LogOut size={15}/> Sign out</button></div></header>
    <main className="learner-main">
      {!activeTest&&!result&&<><div className="learner-welcome"><div><p className="eyebrow">YOUR LEARNING JOURNEY</p><h1>Ready to practise?</h1><p className="muted">Build your confidence one question at a time.</p></div><div className="learner-shield"><ShieldCheck size={25}/><span>Account protected</span></div></div>
        <section className="surface learner-profile"><div className="section-heading"><div><p className="eyebrow">ACCOUNT SETTINGS</p><h2>Learner profile</h2><p className="muted">Keep your learner name up to date.</p></div><button className="secondary small-button" type="button" onClick={()=>{setProfileEditing(v=>!v);setProfileMessage('');setError('')}}>{profileEditing?'Cancel':'Edit profile'}</button></div>{profileMessage&&<div className="notice success">{profileMessage}</div>}{profileEditing&&<form className="stack" onSubmit={saveProfile}><label>Full name<input required maxLength={120} value={profileName} onChange={e=>setProfileName(e.target.value)} placeholder="Your full name"/></label><button className="primary" disabled={profileSaving}>{profileSaving?'Saving…':'Save profile'}</button></form>}</section>
        <section className="learner-quota"><div className="quota-icon"><Activity size={20}/></div><div><small>YOUR TEST ALLOWANCE</small><b>{left==='Unlimited'?'Unlimited tests':left+' tests remaining'}</b><span>{entitlement?.plan_code==='free'?'Free plan · three once-off completed tests':(entitlement?.plan_code||'Free').replace('_',' ')+' plan'}</span></div><span className="quota-pill">{entitlement?.entitlement_status||'active'}</span></section>
        {error&&<div className="notice error">{error}</div>}
        <section className="surface learner-progress"><div className="section-heading"><div><p className="eyebrow">LEARNING PROGRESS</p><h2>Your performance</h2><p className="muted">A quick summary of your completed practice tests.</p></div></div>{history.length===0?<p className="muted">Complete your first practice test to see your progress summary.</p>:<div className="learner-quota"><div><small>AVERAGE SCORE</small><b>{(history.reduce((sum,item)=>sum+Number(item.score_percent||0),0)/history.length).toFixed(0)}%</b></div><div><small>TESTS PASSED</small><b>{history.filter(item=>item.passed).length} / {history.length}</b></div><div><small>BEST SCORE</small><b>{Math.max(...history.map(item=>Number(item.score_percent||0))).toFixed(0)}%</b></div></div>}</section>

        {branding?.school_id&&studyManuals.length>0&&<section className="surface learner-progress study-centre"><div className="section-heading"><div><p className="eyebrow">YOUR STUDY CENTRE</p><h2>Assigned study manuals</h2><p className="muted">Read your school's assigned chapters and mark your learning progress.</p></div><span className="tag">{studyManuals.length} manuals</span></div>
          {studyManuals.map(manual=><div className="study-manual" key={manual.id}><h3><BookOpen size={18}/> {manual.title} <small>v{manual.version}</small></h3>{manual.description&&<p className="muted">{manual.description}</p>}
            <div className="study-chapter-list">{studyChapters.filter(ch=>ch.manual_id===manual.id).map(ch=>{const progress=studyProgress.find(x=>x.chapter_id===ch.id);return <article className="study-chapter" key={ch.id}><div><b>{ch.title}</b><small>{ch.summary||ch.topic_code||'Study chapter'} · {progress?.status==='completed'?'Completed':progress?.status==='in_progress'?'In progress':'Not started'}</small></div><button className="secondary small-button" onClick={()=>setActiveChapter(ch)}>{activeChapter?.id===ch.id?'Hide chapter':'Read chapter'}</button></article>})}</div>
          </div>)}
          {activeChapter&&<article className="study-chapter-reader"><div className="section-heading"><div><h3>{activeChapter.title}</h3><p className="muted">{activeChapter.summary||''}</p></div><button className="secondary small-button" onClick={()=>setActiveChapter(null)}>Close</button></div><div className="study-body" style={{whiteSpace:'pre-wrap',lineHeight:1.75}}>{activeChapter.body_markdown}</div><button className="primary" onClick={async()=>{const current=studyProgress.find(x=>x.chapter_id===activeChapter.id);const status=current?.status==='completed'?'in_progress':'completed';const {error}=await client.from('learner_study_progress').upsert({school_id:branding.school_id,learner_user_id:user.id,chapter_id:activeChapter.id,status,completed_at:status==='completed'?new Date().toISOString():null,updated_at:new Date().toISOString()},{onConflict:'school_id,learner_user_id,chapter_id'});if(error)setError(error.message);else{setStudyProgress(old=>[...old.filter(x=>x.chapter_id!==activeChapter.id),{chapter_id:activeChapter.id,status,completed_at:status==='completed'?new Date().toISOString():null}]);setActiveChapter(null)}}}>{studyProgress.find(x=>x.chapter_id===activeChapter.id)?.status==='completed'?'Mark as in progress':'Mark chapter complete'}</button></article>}
        </section>}
        <div className="learner-section-title"><div><p className="eyebrow">PRACTICE LIBRARY</p><h2>Available practice tests</h2></div><span className="tag">{tests.length} available</span></div>
        {tests.length===0?<div className="learner-empty"><BookOpen size={26}/><h3>Practice tests are being prepared</h3><p>There are no published tests yet. Your learning library will appear here when Ekhaya publishes the first verified K53 content release.</p></div>:<div className="test-grid">{tests.map(test=><article className="test-card" key={test.id}><div className="test-card-icon"><GraduationCap size={21}/></div><span className="tag green">Practice test</span><h3>{test.title}</h3><p>{test.description||'Prepare with a structured K53 practice assessment.'}</p><div className="test-meta"><span><BookOpen size={14}/>{test.test_template_questions.length} questions</span><span><Clock3 size={14}/>{test.duration_minutes} min</span><span>{test.total_marks||test.test_template_questions.length} marks</span></div><button className="primary full" disabled={busy||left===0} onClick={()=>startTest(test)}>Start practice test <ArrowRight size={16}/></button></article>)}</div>}
        <section className="surface table-surface learner-history"><div className="section-heading"><div><p className="eyebrow">YOUR PROGRESS</p><h2>Test history</h2><p className="muted">Your latest completed practice assessments and results.</p></div><span className="tag">{history.length} completed</span></div>{history.length===0?<p className="muted">Your completed tests and scores will appear here.</p>:<div className="table-wrap"><table><thead><tr><th>Practice test</th><th>Date</th><th>Score</th><th>Correct</th><th>Outcome</th></tr></thead><tbody>{history.map(item=><tr key={item.id}><td>{item.test_sessions?.test_templates?.title||'K53 practice test'}</td><td>{item.completed_at?new Date(item.completed_at).toLocaleDateString():'—'}</td><td><b>{Number(item.score_percent||0).toFixed(0)}%</b></td><td>{item.correct_answers}/{item.total_questions}</td><td><span className={'tag '+(item.passed?'green':'amber')}>{item.passed?'Passed':'Keep practising'}</span></td></tr>)}</tbody></table></div>}</section>
        <div className="learner-footnote"><ShieldCheck size={16}/> Your completed-test allowance is checked and updated securely by the Ekhaya server. Leaving a test unfinished does not use a credit.</div>
      </>}
      {activeTest&&!result&&<section className="test-player"><div className="test-player-head"><div><p className="eyebrow">PRACTICE ASSESSMENT</p><h1>{activeTest.title}</h1><p className="muted">Question {currentQuestionIndex+1} of {orderedQuestions.length} · {answered} answered · {activeTest.total_marks||orderedQuestions.length} marks</p></div><div className={'timer '+(remaining<60?'urgent':'')}><Clock3 size={18}/>{formatTime(remaining)}</div></div><div className="progress-track"><span style={{width:(answered/Math.max(orderedQuestions.length,1)*100)+'%'}}/></div>
        {error&&<div className="notice error">{error}</div>}
        {currentQuestion&&<article className="question-card single-question-card" key={currentQuestion.id}><div className="question-number">QUESTION {currentQuestionIndex+1} / {orderedQuestions.length}</div><h2>{currentQuestion.prompt}</h2>
          {(currentQuestion.question_media||[]).length>0&&<div className="question-illustrations">{currentQuestion.question_media.slice().sort((a,b)=>(a.display_order||0)-(b.display_order||0)).map(media=><figure key={media.id}><img src={media.display_url||''} alt={media.alt_text||'Question illustration'} style={{width:(media.display_width||100)+'%',maxWidth:'100%',height:media.display_height?media.display_height+'px':'auto',objectFit:'contain'}}/>{media.caption&&<figcaption>{media.caption}</figcaption>}</figure>)}</div>}
          <div className="answer-options">{(currentQuestion.question_options||[]).slice().sort((a,b)=>a.option_key.localeCompare(b.option_key)).map(opt=><button key={opt.id} className={'answer-option '+(answers[currentQuestion.id]===opt.id?'selected':'')} disabled={remaining<=0||savingAnswer} onClick={async()=>{if(savingAnswer)return;const previous=answers[currentQuestion.id];setSavingAnswer(true);setAnswerFeedback(null);setAnswers(a=>({...a,[currentQuestion.id]:opt.id}));const {error:saveError}=await client.rpc('k53_save_test_answer_draft',{p_session_id:sessionId,p_question_id:currentQuestion.id,p_option_id:opt.id});if(saveError){setAnswers(a=>({...a,[currentQuestion.id]:previous}));setError('Your answer could not be saved. Please try again: '+saveError.message);}else if(branding?.school_id&&branding?.answer_feedback_mode==='immediate'){const {data:feedback,error:feedbackError}=await client.rpc('k53_get_immediate_answer_feedback',{p_session_id:sessionId,p_question_id:currentQuestion.id});if(feedbackError)setError('Answer saved, but immediate feedback could not be loaded: '+feedbackError.message);else setAnswerFeedback(feedback);}else setAnswerFeedback(null);setSavingAnswer(false);}}><span className="option-key">{opt.option_key}</span><span>{opt.option_text}{(opt.question_media||[]).length>0&&<span className="option-illustrations">{opt.question_media.slice().sort((a,b)=>(a.display_order||0)-(b.display_order||0)).map(media=><figure key={media.id}><img src={media.display_url||""} alt={media.alt_text||"Answer option illustration"}/>{media.caption&&<small>{media.caption}</small>}</figure>)}</span>}</span>{answers[currentQuestion.id]===opt.id&&<CheckCircle2 size={17}/>}</button>)}</div>
          {branding?.school_id&&branding?.answer_feedback_mode==='immediate'&&answerFeedback&&<div className={'notice '+(answerFeedback.is_correct?'success':'error')+' answer-feedback'} role="status"><b>{answerFeedback.is_correct?'Correct answer':'Not quite — review the correct answer'}</b><p><span>Your answer: </span>{answerFeedback.selected_option||'Not available'}</p>{!answerFeedback.is_correct&&<p><span>Correct answer: </span>{answerFeedback.correct_option||'Not available'}</p>}{answerFeedback.explanation&&<p className="review-explanation">{answerFeedback.explanation}</p>}</div>}
        </article>}
        <div className="test-actions">{savingAnswer&&<span className="muted">Saving answer…</span>}<button className="secondary" disabled={savingAnswer||submitting} onClick={leaveTest}>Return to practice tests</button><div className="button-row"><button className="secondary" disabled={currentQuestionIndex===0} onClick={()=>{setAnswerFeedback(null);setCurrentQuestionIndex(i=>Math.max(0,i-1));}}>Previous</button>{currentQuestionIndex<orderedQuestions.length-1?<button className="primary" disabled={!currentQuestion||!answers[currentQuestion.id]||remaining<=0} onClick={()=>{setAnswerFeedback(null);setCurrentQuestionIndex(i=>Math.min(orderedQuestions.length-1,i+1));}}>Next question <ArrowRight size={16}/></button>:<button className="primary" disabled={submitting||savingAnswer||remaining<=0||answered!==orderedQuestions.length} onClick={submitTest}>{submitting?'Submitting…':'Finish and submit'} <ArrowRight size={16}/></button>}</div></div>
      </section>}
      {result&&<section className="result-card"><div className="result-icon"><CheckCircle2 size={28}/></div><p className="eyebrow">TEST COMPLETED</p><h1>{result.passed?'Well done!':'Keep practising.'}</h1><div className="result-score">{Number(result.score_percent).toFixed(0)}<small>%</small></div><p className="muted">You answered {result.correct_answers} out of {result.total_questions} questions correctly · {Math.round(Number(result.score_percent)/100*Number(result.total_marks||result.total_questions))} / {result.total_marks||result.total_questions} marks.</p><span className={'tag '+(result.passed?'green':'amber')}>{result.passed?'Passed':'Not passed'}</span><div className="result-actions"><button className="primary" onClick={()=>{setResult(null);setReview([]);setAnswers({});refresh()}}>Back to practice tests <ArrowRight size={16}/></button><button className="secondary" onClick={()=>{setResult(null);setAnswers({});refresh()}}><RotateCcw size={15}/> Review library</button></div><div className="review-list"><h2>Answer review</h2>{review.map((item,i)=><article className="review-item" key={item.question_id}><div className="review-item-head"><b>Question {i+1}</b><span className={'tag '+(item.is_correct?'green':'amber')}>{item.is_correct?'Correct':'Incorrect'}</span></div><p>{item.prompt}</p><div className="review-answer"><small>Your answer</small><b>{item.selected_option||'Not answered'}</b></div>{!item.is_correct&&<div className="review-answer correct"><small>Correct answer</small><b>{item.correct_option||'Not available'}</b></div>}{item.explanation&&<p className="review-explanation">{item.explanation}</p>}</article>)}</div><p className="fine-print">Your result has been saved to your learner account.</p></section>}
    </main>
  </div>;
}
