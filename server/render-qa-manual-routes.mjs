import express from "express";
import { requireRenderQaSession, requireSchoolRole } from "./render-qa-authz.mjs";

export function createRenderQaManualRouter(pool) {
 const router=express.Router();
 router.use(requireRenderQaSession(pool));
 router.get("/:schoolId",requireSchoolRole(pool,["owner","admin","instructor","learner"]),async(req,res)=>{
  try {
   const manager=["owner","admin","instructor"].includes(req.k53SchoolMembership.role);
   const result=await pool.query(
    `select id,title,body,display_order,is_published,created_at,updated_at
       from k53_app.school_study_manual
      where school_id=$1 and ($2::boolean or is_published=true)
      order by display_order,id`,[req.params.schoolId,manager]);
   return res.json({chapters:result.rows});
  } catch { return res.status(503).json({error:"study_manual_unavailable"}); }
 });
 router.post("/:schoolId",requireSchoolRole(pool,["owner","admin","instructor"]),async(req,res)=>{
  const title=typeof req.body?.title==="string"?req.body.title.trim():"";
  const body=typeof req.body?.body==="string"?req.body.body.trim():"";
  const order=Number.isInteger(req.body?.displayOrder)?req.body.displayOrder:0;
  if(!title||title.length>180||!body||body.length>50000)return res.status(400).json({error:"valid_title_and_body_required"});
  try {
   const result=await pool.query(
    `insert into k53_app.school_study_manual(school_id,title,body,display_order,is_published,created_by)
     values($1,$2,$3,$4,$5,$6)
     returning id,title,body,display_order,is_published,created_at,updated_at`,
    [req.params.schoolId,title,body,order,req.body?.isPublished===true,req.k53Actor.userId]);
   return res.status(201).json({chapter:result.rows[0]});
  } catch { return res.status(503).json({error:"study_manual_create_unavailable"}); }
 });
 router.patch("/:schoolId/:chapterId",requireSchoolRole(pool,["owner","admin","instructor"]),async(req,res)=>{
  if(!/^[0-9a-f-]{36}$/i.test(req.params.chapterId))return res.status(400).json({error:"invalid_chapter_id"});
  const title=typeof req.body?.title==="string"?req.body.title.trim():null;
  const body=typeof req.body?.body==="string"?req.body.body.trim():null;
  const order=Number.isInteger(req.body?.displayOrder)?req.body.displayOrder:null;
  const published=typeof req.body?.isPublished==="boolean"?req.body.isPublished:null;
  if(title===null&&body===null&&order===null&&published===null)return res.status(400).json({error:"no_changes"});
  if(title!==null&&(!title||title.length>180)||body!==null&&(!body||body.length>50000))return res.status(400).json({error:"invalid_chapter_content"});
  try {
   const result=await pool.query(
    `update k53_app.school_study_manual set title=coalesce($1,title),body=coalesce($2,body),
      display_order=coalesce($3,display_order),is_published=coalesce($4,is_published),updated_at=now()
      where school_id=$5 and id=$6
      returning id,title,body,display_order,is_published,created_at,updated_at`,
    [title,body,order,published,req.params.schoolId,req.params.chapterId]);
   if(!result.rowCount)return res.status(404).json({error:"chapter_not_found"});
   return res.json({chapter:result.rows[0]});
  } catch { return res.status(503).json({error:"study_manual_update_unavailable"}); }
 });
 router.delete("/:schoolId/:chapterId",requireSchoolRole(pool,["owner","admin"]),async(req,res)=>{
  try {
   const result=await pool.query("delete from k53_app.school_study_manual where school_id=$1 and id=$2 returning id",[req.params.schoolId,req.params.chapterId]);
   if(!result.rowCount)return res.status(404).json({error:"chapter_not_found"});
   return res.json({deleted:true});
  } catch { return res.status(503).json({error:"study_manual_delete_unavailable"}); }
 });
 return router;
}
