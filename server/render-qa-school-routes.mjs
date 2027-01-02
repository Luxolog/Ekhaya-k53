import express from "express";
import {createHash,randomBytes} from "node:crypto";
import {requireRenderQaSession,requireSchoolRole} from "./render-qa-authz.mjs";

const hashToken=value=>createHash("sha256").update(value).digest("hex");
async function sendInvitationEmail(to,schoolName,role,token){
 if(!process.env.RESEND_API_KEY||!process.env.K53_EMAIL_FROM||!process.env.K53_RENDER_QA_FRONTEND_ORIGIN)throw new Error("invitation_email_not_configured");
 const url=process.env.K53_RENDER_QA_FRONTEND_ORIGIN+"/?auth=accept-invitation&token="+encodeURIComponent(token);
 const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:process.env.K53_EMAIL_FROM,to:[to],subject:"Invitation to "+schoolName+" on Ekhaya K53",html:`<p>You have been invited to join ${schoolName} as ${role}.</p><p><a href="${url}">Accept invitation</a></p><p>This invitation expires in 7 days and can only be accepted by the invited verified email address.</p>`}),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error("invitation_email_delivery_failed");
}

export function createRenderQaSchoolRouter(pool){
 const router=express.Router();
 router.use(requireRenderQaSession(pool));
 router.get("/",async(req,res)=>{
  try{const result=await pool.query(`select s.id,s.name,s.status,m.role from k53_app.schools s join k53_app.school_memberships m on m.school_id=s.id where m.user_id=$1 and m.status='active' and s.status='active' order by s.name,s.id`,[req.k53Actor.userId]);return res.json({schools:result.rows});}
  catch{return res.status(503).json({error:"schools_unavailable"});}
 });
 router.get("/:schoolId/members",requireSchoolRole(pool,["owner","admin","instructor"]),async(req,res)=>{
  try{const result=await pool.query(`select u.id,u.email_normalized as email,u.display_name,m.role,m.status,m.created_at from k53_app.school_memberships m join k53_app.users u on u.id=m.user_id where m.school_id=$1 and m.status in ('active','invited','suspended','removed') order by m.status,m.role,u.email_normalized`,[req.params.schoolId]);return res.json({members:result.rows});}
  catch{return res.status(503).json({error:"school_members_unavailable"});}
 });
 router.post("/:schoolId/invitations",requireSchoolRole(pool,["owner","admin"]),async(req,res)=>{
  const email=String(req.body?.email||"").trim().toLowerCase(),role=req.body?.role;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!["admin","instructor","learner"].includes(role))return res.status(400).json({error:"valid_email_and_role_required"});
  const raw=randomBytes(32).toString("base64url"),tokenHash=hashToken(raw);
  let invitation;
  try{
   const school=await pool.query("select name from k53_app.schools where id=$1 and status='active'",[req.params.schoolId]);
   if(!school.rowCount)return res.status(404).json({error:"active_school_not_found"});
   const existing=await pool.query("select id from k53_app.school_memberships m join k53_app.users u on u.id=m.user_id where m.school_id=$1 and u.email_normalized=$2 and m.status='active'",[req.params.schoolId,email]);
   if(existing.rowCount)return res.status(409).json({error:"user_already_a_school_member"});
   const created=await pool.query(`insert into k53_app.invitations(school_id,email_normalized,role,token_hash,invited_by,expires_at)
    values($1,$2,$3,$4,$5,now()+interval '7 days')
    on conflict do nothing returning id,school_id,email_normalized,role,expires_at`,
    [req.params.schoolId,email,role,tokenHash,req.k53Actor.userId]);
   if(!created.rowCount)return res.status(409).json({error:"pending_invitation_already_exists"});
   invitation=created.rows[0];
   await sendInvitationEmail(email,school.rows[0].name,role,raw);
   return res.status(201).json({invitation:{id:invitation.id,email:invitation.email_normalized,role:invitation.role,expiresAt:invitation.expires_at,status:"pending"}});
  }catch{
   if(invitation)await pool.query("update k53_app.invitations set revoked_at=now() where id=$1 and accepted_at is null",[invitation.id]).catch(()=>{});
   return res.status(503).json({error:"invitation_delivery_or_creation_failed"});
  }
 });
 router.post("/invitations/accept",async(req,res)=>{
  const raw=String(req.body?.token||"");
  if(raw.length<40||raw.length>200)return res.status(400).json({error:"invalid_or_expired_invitation"});
  let client;
  try{
   client=await pool.connect();await client.query("begin");
   const result=await client.query(`select i.id,i.school_id,i.email_normalized,i.role,i.expires_at,i.accepted_at,i.revoked_at,
      u.email_normalized as account_email,u.email_verified_at,u.account_status,s.status as school_status
     from k53_app.invitations i join k53_app.users u on u.id=$2 join k53_app.schools s on s.id=i.school_id
    where i.token_hash=$1 for update of i`,[hashToken(raw),req.k53Actor.userId]);
   if(!result.rowCount){await client.query("rollback");return res.status(404).json({error:"invitation_not_found_or_used"});}
   const i=result.rows[0];
   if(!i.email_verified_at||i.account_status!=="active"||i.account_email!==i.email_normalized){await client.query("rollback");return res.status(403).json({error:"verified_invited_email_required"});}
   if(i.revoked_at||i.accepted_at){await client.query("rollback");return res.status(409).json({error:"invitation_no_longer_active"});}
   if(new Date(i.expires_at)<=new Date()){await client.query("update k53_app.invitations set revoked_at=now() where id=$1",[i.id]);await client.query("commit");return res.status(410).json({error:"invitation_expired"});}
   if(i.school_status!=="active"){await client.query("rollback");return res.status(409).json({error:"school_not_accepting_members"});}
   const member=await client.query("select 1 from k53_app.school_memberships where school_id=$1 and user_id=$2 for update",[i.school_id,req.k53Actor.userId]);
   if(member.rowCount){await client.query("rollback");return res.status(409).json({error:"existing_membership_requires_admin_review"});}
   await client.query("insert into k53_app.school_memberships(school_id,user_id,role,status) values($1,$2,$3,'active')",[i.school_id,req.k53Actor.userId,i.role]);
   await client.query("update k53_app.invitations set accepted_at=now() where id=$1",[i.id]);
   await client.query("commit");
   return res.json({accepted:true,schoolId:i.school_id,role:i.role});
  }catch{if(client)await client.query("rollback").catch(()=>{});return res.status(503).json({error:"invitation_acceptance_unavailable"});}finally{client?.release();}
 });
 router.patch("/:schoolId/members/:userId",requireSchoolRole(pool,["owner","admin"]),async(req,res)=>{
  const role=req.body?.role,status=req.body?.status;
  if(role!==undefined&&!["admin","instructor","learner"].includes(role))return res.status(400).json({error:"invalid_role"});
  if(status!==undefined&&!["active","suspended","removed"].includes(status))return res.status(400).json({error:"invalid_membership_status"});
  if(role===undefined&&status===undefined)return res.status(400).json({error:"no_changes"});
  if(req.params.userId===req.k53Actor.userId&&status!==undefined&&status!=="active")return res.status(409).json({error:"cannot_suspend_or_remove_own_membership"});
  let client;try{client=await pool.connect();await client.query("begin");await client.query("select id from k53_app.schools where id=$1 for update",[req.params.schoolId]);const current=await client.query("select role,status from k53_app.school_memberships where school_id=$1 and user_id=$2 for update",[req.params.schoolId,req.params.userId]);if(!current.rowCount||current.rows[0].role==="owner"){await client.query("rollback");return res.status(404).json({error:"membership_not_found_or_owner_protected"});}const result=await client.query("update k53_app.school_memberships set role=coalesce($1,role),status=coalesce($2,status),updated_at=now() where school_id=$3 and user_id=$4 returning school_id,user_id,role,status",[role??null,status??null,req.params.schoolId,req.params.userId]);const leadership=await client.query("select count(*)::int as active_admins from k53_app.school_memberships where school_id=$1 and status='active' and role=any(array['owner','admin']::text[])",[req.params.schoolId]);if(leadership.rows[0].active_admins<1){await client.query("rollback");return res.status(409).json({error:"school_requires_active_owner_or_admin"});}await client.query("insert into k53_app.audit_events(actor_user_id,school_id,event_type,target_type,target_id,metadata) values($1,$2,'school.membership.updated','user',$3,$4::jsonb)",[req.k53Actor.userId,req.params.schoolId,req.params.userId,JSON.stringify({role:role??null,status:status??null})]);await client.query("commit");return res.json({membership:result.rows[0]});}
  catch{if(client)await client.query("rollback").catch(()=>{});return res.status(503).json({error:"membership_update_unavailable"});}finally{client?.release();}
 });
 router.get("/:schoolId/results",requireSchoolRole(pool,["owner","admin","instructor"]),async(req,res)=>{
  const learnerId=req.query.learnerId,limit=Math.min(Math.max(Number.parseInt(req.query.limit,10)||50,1),100);
  if(learnerId!==undefined&&(typeof learnerId!=="string"||!/^[0-9a-f-]{36}$/i.test(learnerId)))return res.status(400).json({error:"invalid_learner_id"});
  try{const result=await pool.query(`select r.id,r.attempt_id,r.learner_user_id,u.display_name as learner_name,r.test_id,r.test_title_snapshot,r.release_number,r.correct_count,r.total_count,r.score_percent,r.pass_mark_percent,r.passed,r.submitted_at from k53_app.learner_test_attempt_results r join k53_app.users u on u.id=r.learner_user_id where r.school_id=$1 and ($2::uuid is null or r.learner_user_id=$2) order by r.submitted_at desc limit $3`,[req.params.schoolId,learnerId??null,limit]);return res.json({results:result.rows});}
  catch{return res.status(503).json({error:"school_results_unavailable"});}
 });
 return router;
}
