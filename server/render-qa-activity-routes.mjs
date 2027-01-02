import express from "express";
import { requireRenderQaSession, requireSchoolRole } from "./render-qa-authz.mjs";

const allowed=new Set(["dashboard_open","test_started","test_submitted","manual_open","chapter_completed"]);
export function createRenderQaActivityRouter(pool){
 const router=express.Router();
 router.use(requireRenderQaSession(pool));
 router.post("/events",async(req,res)=>{
  const eventType=req.body?.eventType,schoolId=req.body?.schoolId,metadata=req.body?.metadata??{};
  if(!allowed.has(eventType)||typeof schoolId!=="string"||!/^[0-9a-f-]{36}$/i.test(schoolId)||!metadata||typeof metadata!=="object"||Array.isArray(metadata))return res.status(400).json({error:"invalid_activity_event"});
  let serialized;
  try{serialized=JSON.stringify(metadata);}catch{return res.status(400).json({error:"invalid_activity_event"});}
  if(serialized.length>8192)return res.status(413).json({error:"activity_metadata_too_large"});
  try{
   const member=await pool.query(
    `select 1 from k53_app.school_memberships m
       join k53_app.schools s on s.id=m.school_id
       join k53_app.users u on u.id=m.user_id
      where m.school_id=$1 and m.user_id=$2 and m.role='learner'
        and m.status='active' and s.status='active' and u.account_status='active'`,
    [schoolId,req.k53Actor.userId]);
   if(!member.rowCount)return res.status(403).json({error:"active_learner_membership_required"});
   const result=await pool.query(
    "insert into k53_app.learner_activity_events(learner_user_id,school_id,event_type,metadata) values($1,$2,$3,$4::jsonb) returning id,event_type,event_at",
    [req.k53Actor.userId,schoolId,eventType,serialized]);
   return res.status(201).json({event:result.rows[0]});
  }catch{return res.status(503).json({error:"activity_record_unavailable"});}
 });
 router.get("/me",async(req,res)=>{
  const limit=Math.min(Math.max(Number.parseInt(req.query.limit,10)||50,1),100);
  try{
   const result=await pool.query(
    "select id,school_id,event_type,event_at,metadata from k53_app.learner_activity_events where learner_user_id=$1 order by event_at desc limit $2",
    [req.k53Actor.userId,limit]);
   return res.json({events:result.rows});
  }catch{return res.status(503).json({error:"activity_unavailable"});}
 });
 router.get("/schools/:schoolId/learners/:learnerId",requireSchoolRole(pool,["owner","admin","instructor"]),async(req,res)=>{
  const limit=Math.min(Math.max(Number.parseInt(req.query.limit,10)||100,1),200);
  try{
   const member=await pool.query("select 1 from k53_app.school_memberships where school_id=$1 and user_id=$2 and role='learner' and status='active'",[req.params.schoolId,req.params.learnerId]);
   if(!member.rowCount)return res.status(404).json({error:"active_learner_not_found"});
   const result=await pool.query(
    "select id,event_type,event_at,metadata from k53_app.learner_activity_events where school_id=$1 and learner_user_id=$2 order by event_at desc limit $3",
    [req.params.schoolId,req.params.learnerId,limit]);
   return res.json({events:result.rows});
  }catch{return res.status(503).json({error:"learner_activity_unavailable"});}
 });
 return router;
}
