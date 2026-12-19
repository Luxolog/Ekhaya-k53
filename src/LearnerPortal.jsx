import React, { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, BookOpen, CheckCircle2, Clock3, GraduationCap, LogOut, RotateCcw, ShieldCheck } from 'lucide-react';

function formatTime(seconds) {
  const m=Math.floor(seconds/60).toString().padStart(2,'0');
  const s=(seconds%60).toString().padStart(2,'0');
  return m+':'+s;
}

export default function LearnerPortal({ client, user, onSignOut, branding, membershipConfirmed = false }) {
  const [profile,setProfile]=useState(null);
  const [entitlement,setEntitlement]=useState(null);
  const [tests,setTests]=useState([]);
  const [studyLessons,setStudyLessons]=useState([]);
  const [activeStudyLesson,setActiveStudyLesson]=useState(null);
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
  const [currentQuestionIndex,setCurrentQuestionIndex]=useState(0);
  const [profileEditing,setProfileEditing]=useState(false);
  const [profileName,setProfileName]=useState('');
  const [profileSaving,setProfileSaving]=useState(false);
  const [profileMessage,setProfileMessage]=useState('');
  const [studySession,setStudySession]=useState(null);
  const [studyRemaining,setStudyRemaining]=useState(0);
  const [studyTimerBusy,setStudyTimerBusy]=useState(false);

  async function refresh() {
    setBusy(true);setError('');
    // Existing active memberships are already authenticated and scoped by the parent
    // workspace selector. Domain joining is only for a learner arriving without one.
    const joinResult=branding?.school_id && !membershipConfirmed
      ? await client.rpc('k53_join_school_by_domain',{p_domain:window.location.hostname})
      : null;
    if(joinResult?.error)setError(joinResult.error.message);
    const assignedResult=branding?.school_id
      ? await client.from('school_test_templates').select('test_template_id').eq('school_id',branding.school_id)
      : null;
    const assignedIds=(assignedResult?.data||[]).map(row=>row.test_template_id);
    const testQuery=branding?.school_id
      ? (assignedIds.length
        ? client.from('test_templates').select('id,code,title,description,duration_minutes,pass_mark_percent,test_template_questions(question_id,display_order,questions(id,prompt,explanation,question_options(id,option_key,option_text,question_media!question_media_question_option_fkey(id,storage_path,alt_text,caption,media_type,display_order,option_id)),question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id)))').eq('status','published').in('id',assignedIds).order('title')
        : Promise.resolve({data:[],error:null}))
      : client.from('test_templates').select('id,code,title,description,duration_minutes,pass_mark_percent,test_template_questions(question_id,display_order,questions(id,prompt,explanation,question_options(id,option_key,option_text,question_media!question_media_question_option_fkey(id,storage_path,alt_text,caption,media_type,display_order,option_id)),question_media(id,storage_path,alt_text,caption,media_type,display_order,option_id)))').eq('status','published').order('title');
    const [p,e,t,h]=await Promise.all([
      client.from('profiles').select('full_name').eq('id',user.id).maybeSingle(),
      client.from('learner_entitlements').select('plan_code,free_tests_granted,free_tests_used,paid_tests_quota,paid_tests_used,billing_period_end,entitlement_status').eq('user_id',user.id).maybeSingle(),
      testQuery,
      client.from('test_submissions').select('id,test_template_id,total_questions,correct_answers,score_percent,passed,completed_at,test_templates(title)').eq('learner_user_id',user.id).order('completed_at',{ascending:false}).limit(20)
    ]);
    if(assignedResult?.error)setError(assignedResult.error.message);
    if(p.error||e.error||t.error||h.error)setError(p.error?.message||e.error?.message||t.error?.message||h.error?.message||'Unable to load your learning workspace.');
    const {data:publishedLessons,error:studyError}=await client.from('k53_learning_materials').select('id,title,slug,category,summary,lesson_body,learning_objectives,image_storage_path,image_alt_text,image_caption,image_explanation,image_fit,image_position,published_at,sort_order').eq('school_id',null).eq('status','published').order('sort_order').order('category').order('title');
    if(studyError)setError(studyError.message);
    const preparedLessons=await Promise.all((publishedLessons||[]).map(async lesson=>{
      if(!lesson.image_storage_path)return {...lesson,image_url:''};
      const {data:signed,error:signedError}=await client.storage.from('k53-learning-materials').createSignedUrl(lesson.image_storage_path,3600);
      if(signedError)setError('A published lesson loaded, but its image could not be opened: '+signedError.message);
      return {...lesson,image_url:signed?.signedUrl||''};
    }));
    setStudyLessons(preparedLessons);
    setProfile(p.data);setProfileName(p.data?.full_name||'');setEntitlement(e.data);setHistory(h.data||[]);
    if(branding?.school_id){const {data:activeStudy}=await client.from('k53_study_sessions').select('id').eq('school_id',branding.school_id).eq('learner_user_id',user.id).eq('session_status','active').order('started_at',{ascending:false}).limit(1).maybeSingle();if(activeStudy){const {data:time,error:timeError}=await client.rpc('k53_heartbeat_study_session',{p_session_id:activeStudy.id});if(!timeError&&time?.active){setStudySession(activeStudy.id);setStudyRemaining(Number(time.remaining_seconds||0));}else{setStudySession(null);setStudyRemaining(0);}}}
    const preparedTests=await Promise.all((t.data||[]).filter(x=>(x.test_template_questions||[]).length>0).map(async test=>{
      const ordered=[...test.test_template_questions].sort((a,b)=>a.display_order-b.display_order);
      const preparedQuestions=await Promise.all(ordered.map(async row=>{
        const q=row.questions;
        if(!q)return row;
        const signMedia=async item=>{
          const {data:signed}=await client.storage.from('k53-content').createSignedUrl(item.storage_path,3600);
          return {...item,display_url:signed?.signedUrl||''};
        };
        const media=await Promise.all((q.question_media||[]).filter(item=>!item.option_id).map(signMedia));
        const options=await Promise.all((q.question_options||[]).map(async option=>({...option,question_media:await Promise.all((option.question_media||[]).map(signMedia))})));
        return {...row,questions:{...q,question_media:media,question_options:options}};
      }));
      return {...test,test_template_questions:preparedQuestions};
    }));
    setTests(preparedTests);
    // Recover the learner's own unexpired attempt after a browser refresh.
    const {data:openSession}=await client.from('test_sessions')
      .select('id,test_template_id,expires_at,school_id')
      .eq('learner_user_id',user.id).eq('status','in_progress')
      .gt('expires_at',new Date().toISOString())
      .order('created_at',{ascending:false}).limit(1).maybeSingle();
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
    setBusy(false);
  }
  useEffect(()=>{refresh()},[branding?.school_id]);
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
    setSessionId(data);setActiveTest({...test,expires_at:session.expires_at});setAnswers(restored);setCurrentQuestionIndex(0);setBusy(false);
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
    setReview(reviewData);setResult(data);setSubmitting(false);setSessionId(null);setActiveTest(null);refresh();
  }
  function leaveTest(){setSessionId(null);setActiveTest(null);setAnswers({});setResult(null);setError('Your test was not submitted, so it has not used a test credit.')}
  if(busy&&!entitlement&&!activeTest)return <div className="learner-loading">Loading your K53 workspace…</div>;

  return <div className="learner-shell" style={branding?{"--school-primary":branding.primary_color,"--school-secondary":branding.secondary_color,"--school-accent":branding.accent_color}:undefined}>
    <header className="learner-header"><div className="learner-brand"><span className="brand-mark small">{branding?.logo_url?<img src={branding.logo_url} alt="" />:(branding?.school_name||"E").slice(0,1)}</span><span><b>{branding?.school_name||"EKHAYA K53"}</b><small>LEARNER SPACE</small></span></div><div className="learner-account"><span className="avatar">{(user.email||'L')[0].toUpperCase()}</span><span>{profile?.full_name||user.email}</span><button className="secondary small-button" onClick={onSignOut}><LogOut size={15}/> Sign out</button></div></header>
    <main className="learner-main">
      {!activeTest&&!result&&<><div className="learner-welcome"><div><p className="eyebrow">YOUR LEARNING JOURNEY</p><h1>Ready to practise?</h1><p className="muted">Build your confidence one question at a time.</p></div><div className="learner-shield"><ShieldCheck size={25}/><span>Account protected</span></div></div>
        <section className="surface learner-profile"><div className="section-heading"><div><p className="eyebrow">ACCOUNT SETTINGS</p><h2>Learner profile</h2><p className="muted">Keep your learner name up to date.</p></div><button className="secondary small-button" type="button" onClick={()=>{setProfileEditing(v=>!v);setProfileMessage('');setError('')}}>{profileEditing?'Cancel':'Edit profile'}</button></div>{profileMessage&&<div className="notice success">{profileMessage}</div>}{profileEditing&&<form className="stack" onSubmit={saveProfile}><label>Full name<input required maxLength={120} value={profileName} onChange={e=>setProfileName(e.target.value)} placeholder="Your full name"/></label><button className="primary" disabled={profileSaving}>{profileSaving?'Saving…':'Save profile'}</button></form>}</section>
        {branding?.school_id&&<section className="learner-quota"><div className="quota-icon"><Clock3 size={20}/></div><div><small>SCHOOL STUDY ALLOWANCE · MIDNIGHT RESET</small><b>{studySession?formatTime(studyRemaining):'No active study timer'}</b><span>Time is recorded by the server against your school’s daily allocation (maximum 3 hours/day).</span></div>{studySession?<button className="secondary small-button" onClick={stopStudyTimer}>Stop study</button>:<button className="primary small-button" disabled={studyTimerBusy} onClick={startStudyTimer}>{studyTimerBusy?'Starting…':'Start study time'}</button>}</section>}\n        <section className="learner-quota"><div className="quota-icon"><Activity size={20}/></div><div><small>YOUR TEST ALLOWANCE</small><b>{left==='Unlimited'?'Unlimited tests':left+' tests remaining'}</b><span>{entitlement?.plan_code==='free'?'Free plan · three once-off completed tests':(entitlement?.plan_code||'Free').replace('_',' ')+' plan'}</span></div><span className="quota-pill">{entitlement?.entitlement_status||'active'}</span></section>
        {error&&<div className="notice error">{error}</div>}
        <section className="surface learner-progress"><div className="section-heading"><div><p className="eyebrow">LEARNING PROGRESS</p><h2>Your performance</h2><p className="muted">A quick summary of your completed practice tests.</p></div></div>{history.length===0?<p className="muted">Complete your first practice test to see your progress summary.</p>:<div className="learner-quota"><div><small>AVERAGE SCORE</small><b>{(history.reduce((sum,item)=>sum+Number(item.score_percent||0),0)/history.length).toFixed(0)}%</b></div><div><small>TESTS PASSED</small><b>{history.filter(item=>item.passed).length} / {history.length}</b></div><div><small>BEST SCORE</small><b>{Math.max(...history.map(item=>Number(item.score_percent||0))).toFixed(0)}%</b></div></div>}</section>
        <div className="learner-section-title"><div><p className="eyebrow">VISUAL STUDY LIBRARY</p><h2>Study lessons</h2></div><span className="tag">{studyLessons.length} published</span></div>
        {activeStudyLesson?<section className="surface lesson-preview learner-study-detail"><div className="section-heading"><div><p className="eyebrow">{activeStudyLesson.category||'K53 STUDY'}</p><h2>{activeStudyLesson.title}</h2></div><button className="secondary small-button" onClick={()=>setActiveStudyLesson(null)}>Back to lessons</button></div><p>{activeStudyLesson.summary}</p>{activeStudyLesson.image_url&&<figure className="learner-study-image"><img src={activeStudyLesson.image_url} alt={activeStudyLesson.image_alt_text||activeStudyLesson.title} style={{objectFit:activeStudyLesson.image_fit||'contain',objectPosition:activeStudyLesson.image_position||'50% 50%'}}/>{activeStudyLesson.image_caption&&<figcaption>{activeStudyLesson.image_caption}</figcaption>}{activeStudyLesson.image_explanation&&<p className="muted">{activeStudyLesson.image_explanation}</p>}</figure>}<div className="learner-study-body" style={{whiteSpace:'pre-wrap'}}>{activeStudyLesson.lesson_body}</div>{activeStudyLesson.learning_objectives?.length>0&&<div><h3>What you will learn</h3><ul>{activeStudyLesson.learning_objectives.map((objective,i)=><li key={i}>{objective}</li>)}</ul></div>}</section>:studyLessons.length===0?<div className="learner-empty"><BookOpen size={26}/><h3>Visual study lessons coming soon</h3><p>Published K53 study lessons, diagrams and explanations will appear here.</p></div>:<div className="test-grid learner-study-grid">{studyLessons.map(lesson=><article className="test-card" key={lesson.id}><div className="test-card-icon"><BookOpen size={21}/></div><span className="tag green">{lesson.category||'K53 study'}</span><h3>{lesson.title}</h3><p>{lesson.summary||'Open this lesson to study the topic.'}</p><button className="primary full" onClick={()=>setActiveStudyLesson(lesson)}>Read lesson <ArrowRight size={16}/></button></article>)}</div>}
        <div className="learner-section-title"><div><p className="eyebrow">PRACTICE LIBRARY</p><h2>Available practice tests</h2></div><span className="tag">{tests.length} available</span></div>
        {tests.length===0?<div className="learner-empty"><BookOpen size={26}/><h3>Practice tests are being prepared</h3><p>There are no published tests yet. Your learning library will appear here when Ekhaya publishes the first verified K53 content release.</p></div>:<div className="test-grid">{tests.map(test=><article className="test-card" key={test.id}><div className="test-card-icon"><GraduationCap size={21}/></div><span className="tag green">Practice test</span><h3>{test.title}</h3><p>{test.description||'Prepare with a structured K53 practice assessment.'}</p><div className="test-meta"><span><BookOpen size={14}/>{test.test_template_questions.length} questions</span><span><Clock3 size={14}/>{test.duration_minutes} min</span></div><button className="primary full" disabled={busy||left===0} onClick={()=>startTest(test)}>Start practice test <ArrowRight size={16}/></button></article>)}</div>}
        <section className="surface table-surface learner-history"><div className="section-heading"><div><p className="eyebrow">YOUR PROGRESS</p><h2>Test history</h2><p className="muted">Your latest completed practice assessments and results.</p></div><span className="tag">{history.length} completed</span></div>{history.length===0?<p className="muted">Your completed tests and scores will appear here.</p>:<div className="table-wrap"><table><thead><tr><th>Practice test</th><th>Date</th><th>Score</th><th>Correct</th><th>Outcome</th></tr></thead><tbody>{history.map(item=><tr key={item.id}><td>{item.test_templates?.title||'K53 practice test'}</td><td>{item.completed_at?new Date(item.completed_at).toLocaleDateString():'—'}</td><td><b>{Number(item.score_percent||0).toFixed(0)}%</b></td><td>{item.correct_answers}/{item.total_questions}</td><td><span className={'tag '+(item.passed?'green':'amber')}>{item.passed?'Passed':'Keep practising'}</span></td></tr>)}</tbody></table></div>}</section>
        <div className="learner-footnote"><ShieldCheck size={16}/> Your completed-test allowance is checked and updated securely by the Ekhaya server. Leaving a test unfinished does not use a credit.</div>
      </>}
      {activeTest&&!result&&<section className="test-player"><div className="test-player-head"><div><p className="eyebrow">PRACTICE ASSESSMENT</p><h1>{activeTest.title}</h1><p className="muted">Question {currentQuestionIndex+1} of {orderedQuestions.length} · {answered} answered</p></div><div className={'timer '+(remaining<60?'urgent':'')}><Clock3 size={18}/>{formatTime(remaining)}</div></div><div className="progress-track"><span style={{width:(answered/Math.max(orderedQuestions.length,1)*100)+'%'}}/></div>
        {error&&<div className="notice error">{error}</div>}
        {currentQuestion&&<article className="question-card single-question-card" key={currentQuestion.id}><div className="question-number">QUESTION {currentQuestionIndex+1} / {orderedQuestions.length}</div><h2>{currentQuestion.prompt}</h2>
          {(currentQuestion.question_media||[]).length>0&&<div className="question-illustrations">{currentQuestion.question_media.slice().sort((a,b)=>(a.display_order||0)-(b.display_order||0)).map(media=><figure key={media.id}><img src={media.display_url||''} alt={media.alt_text||'Question illustration'}/>{media.caption&&<figcaption>{media.caption}</figcaption>}</figure>)}</div>}
          <div className="answer-options">{(currentQuestion.question_options||[]).slice().sort((a,b)=>a.option_key.localeCompare(b.option_key)).map(opt=><button key={opt.id} className={'answer-option '+(answers[currentQuestion.id]===opt.id?'selected':'')} disabled={remaining<=0||savingAnswer} onClick={async()=>{if(savingAnswer)return;const previous=answers[currentQuestion.id];setSavingAnswer(true);setAnswers(a=>({...a,[currentQuestion.id]:opt.id}));const {error:saveError}=await client.rpc('k53_save_test_answer_draft',{p_session_id:sessionId,p_question_id:currentQuestion.id,p_option_id:opt.id});if(saveError){setAnswers(a=>({...a,[currentQuestion.id]:previous}));setError('Your answer could not be saved. Please try again: '+saveError.message);}setSavingAnswer(false);}}><span className="option-key">{opt.option_key}</span><span>{opt.option_text}{(opt.question_media||[]).length>0&&<span className="option-illustrations">{opt.question_media.slice().sort((a,b)=>(a.display_order||0)-(b.display_order||0)).map(media=><figure key={media.id}><img src={media.display_url||""} alt={media.alt_text||"Answer option illustration"}/>{media.caption&&<small>{media.caption}</small>}</figure>)}</span>}</span>{answers[currentQuestion.id]===opt.id&&<CheckCircle2 size={17}/>}</button>)}</div>
        </article>}
        <div className="test-actions">{savingAnswer&&<span className="muted">Saving answer…</span>}<button className="secondary" disabled={savingAnswer||submitting} onClick={leaveTest}>Return to practice tests</button><div className="button-row"><button className="secondary" disabled={currentQuestionIndex===0} onClick={()=>setCurrentQuestionIndex(i=>Math.max(0,i-1))}>Previous</button>{currentQuestionIndex<orderedQuestions.length-1?<button className="primary" disabled={!currentQuestion||!answers[currentQuestion.id]||remaining<=0} onClick={()=>setCurrentQuestionIndex(i=>Math.min(orderedQuestions.length-1,i+1))}>Next question <ArrowRight size={16}/></button>:<button className="primary" disabled={submitting||savingAnswer||remaining<=0||answered!==orderedQuestions.length} onClick={submitTest}>{submitting?'Submitting…':'Finish and submit'} <ArrowRight size={16}/></button>}</div></div>
      </section>}
      {result&&<section className="result-card"><div className="result-icon"><CheckCircle2 size={28}/></div><p className="eyebrow">TEST COMPLETED</p><h1>{result.passed?'Well done!':'Keep practising.'}</h1><div className="result-score">{Number(result.score_percent).toFixed(0)}<small>%</small></div><p className="muted">You answered {result.correct_answers} out of {result.total_questions} questions correctly.</p><span className={'tag '+(result.passed?'green':'amber')}>{result.passed?'Passed':'Not passed'}</span><div className="result-actions"><button className="primary" onClick={()=>{setResult(null);setReview([]);setAnswers({});refresh()}}>Back to practice tests <ArrowRight size={16}/></button><button className="secondary" onClick={()=>{setResult(null);setAnswers({});refresh()}}><RotateCcw size={15}/> Review library</button></div><div className="review-list"><h2>Answer review</h2>{review.map((item,i)=><article className="review-item" key={item.question_id}><div className="review-item-head"><b>Question {i+1}</b><span className={'tag '+(item.is_correct?'green':'amber')}>{item.is_correct?'Correct':'Incorrect'}</span></div><p>{item.prompt}</p><div className="review-answer"><small>Your answer</small><b>{item.selected_option||'Not answered'}</b></div>{!item.is_correct&&<div className="review-answer correct"><small>Correct answer</small><b>{item.correct_option||'Not available'}</b></div>}{item.explanation&&<p className="review-explanation">{item.explanation}</p>}</article>)}</div><p className="fine-print">Your result has been saved to your learner account.</p></section>}
    </main>
  </div>;
}
