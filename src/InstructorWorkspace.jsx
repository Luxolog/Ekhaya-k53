import React,{useEffect,useState} from 'react';
import {Activity,BookOpen,RefreshCw,Users} from 'lucide-react';

export default function InstructorWorkspace({client,school,user}){
 const [assignments,setAssignments]=useState([]),[results,setResults]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{const {data:a,error:ae}=await client.from('school_instructor_learners').select('id,learner_user_id,created_at').eq('school_id',school.id).eq('instructor_user_id',user.id).order('created_at',{ascending:false});if(ae)throw ae;
  const rows=a||[];let names=new Map();if(rows.length){const {data:p,error:pe}=await client.from('profiles').select('id,full_name').in('id',rows.map(x=>x.learner_user_id));if(pe)throw pe;names=new Map((p||[]).map(x=>[x.id,x.full_name]))}
  setAssignments(rows.map(x=>({...x,full_name:names.get(x.learner_user_id)||'Learner'})));const ids=rows.map(x=>x.learner_user_id);
  if(ids.length){const {data:r,error:re}=await client.from('test_submissions').select('id,learner_user_id,total_questions,correct_answers,score_percent,passed,completed_at,test_sessions!inner(school_id)').in('learner_user_id',ids).eq('test_sessions.school_id',school.id).order('completed_at',{ascending:false}).limit(200);if(re)throw re;setResults(r||[])}else setResults([])
  }catch(e){setError(e?.message||'Could not load instructor workspace. Please refresh and try again.')}
  finally{setLoading(false)}
 }
 useEffect(()=>{load()},[school.id,user.id]);
 const average=results.length?Math.round(results.reduce((sum,r)=>sum+Number(r.score_percent||0),0)/results.length):0;
 const readinessFor=(own)=>{if(own.length<3)return {label:'Not assessed',tone:'',detail:`${own.length}/3 tests completed`};const recent=own.slice(0,3).map(r=>Number(r.score_percent||0));const mean=recent.reduce((sum,n)=>sum+n,0)/recent.length;if(mean>=75&&recent.every(n=>n>=60))return {label:'Green · Ready',tone:'green',detail:`Last 3 test average ${Math.round(mean)}%`};if(mean>=50)return {label:'Amber · Needs practice',tone:'amber',detail:`Last 3 test average ${Math.round(mean)}%`};return {label:'Red · Struggling',tone:'red',detail:`Last 3 test average ${Math.round(mean)}%`};};
 return <div className="page-content">
  <div className="page-title"><div><p className="eyebrow">INSTRUCTOR WORKSPACE</p><h1>{school.name}</h1><p className="muted">Your assigned learners and their K53 practice progress.</p></div><button className="secondary" onClick={load}><RefreshCw size={15}/> Refresh</button></div>
  {error&&<div className="notice error">{error}</div>}
  <div className="mini-stats school-dash-stats"><div><b>{assignments.length}</b><span><Users size={13}/> Assigned learners</span></div><div><b>{results.length}</b><span><BookOpen size={13}/> Completed tests</span></div><div><b>{average}%</b><span><Activity size={13}/> Average score</span></div><div><b>{results.filter(r=>r.passed).length}</b><span><Activity size={13}/> Tests passed</span></div></div>
  <section className="surface table-surface"><div className="section-heading"><div><h2>My learners</h2><p className="muted">Only learners assigned to your instructor account appear here.</p></div><span className="tag">{assignments.length}</span></div>
  {loading?<p className="muted">Loading assigned learners…</p>:assignments.length===0?<div className="empty-state"><h3>No learners assigned yet</h3><p>Ask your school owner or administrator to assign learners to your instructor account.</p></div>:<div className="table-wrap"><table><thead><tr><th>Learner</th><th>Assigned</th><th>Tests completed</th><th>Latest score</th><th>Readiness (after 3 tests)</th></tr></thead><tbody>{assignments.map(a=>{const own=results.filter(r=>r.learner_user_id===a.learner_user_id);const latest=own[0];return <tr key={a.id}><td>{a.full_name}</td><td>{new Date(a.created_at).toLocaleDateString()}</td><td>{own.length}</td><td>{latest?Number(latest.score_percent).toFixed(0)+'%':'—'}</td><td><span className={'tag '+readinessFor(own).tone}>{readinessFor(own).label}</span><small>{readinessFor(own).detail}</small></td></tr>})}</tbody></table></div>}
  </section>
  <section className="surface table-surface"><div className="section-heading"><div><h2>Recent test activity</h2><p className="muted">Results for your assigned learners only.</p></div><span className="tag">{results.length}</span></div>
  {results.length===0?<p className="muted">No test results available yet.</p>:<div className="table-wrap"><table><thead><tr><th>Date</th><th>Learner</th><th>Score</th><th>Correct</th><th>Result</th></tr></thead><tbody>{results.slice(0,20).map(r=><tr key={r.id}><td>{new Date(r.completed_at).toLocaleString()}</td><td>{assignments.find(a=>a.learner_user_id===r.learner_user_id)?.full_name||'Learner'}</td><td><b>{Number(r.score_percent).toFixed(0)}%</b></td><td>{r.correct_answers}/{r.total_questions}</td><td><span className={'tag '+(r.passed?'green':'amber')}>{r.passed?'Passed':'Not passed'}</span></td></tr>)}</tbody></table></div>}
  </section>
 </div>;
}
