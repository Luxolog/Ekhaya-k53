import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const hex=(bytes:Uint8Array)=>Array.from(bytes).map(b=>b.toString(16).padStart(2,"0")).join("");
async function digest(value:string){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))))}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");if(!auth?.startsWith("Bearer "))return reply({error:"Authentication required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return reply({error:"Server configuration is incomplete"},500);
 const user=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user:actor},error:authError}=await user.auth.getUser();if(authError||!actor)return reply({error:"Session expired"},401);
 let body:any;try{body=await req.json()}catch{return reply({error:"Invalid JSON"},400)}
 if(body.action==="create"){
  const schoolId=body.school_id,email=String(body.email||"").trim().toLowerCase(),role=body.role;
  if(!/^[0-9a-f-]{36}$/i.test(schoolId||"")||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!["school_admin","instructor","learner"].includes(role))return reply({error:"Enter a valid email, school and permitted role"},400);
  const [{data:member},{data:platform}]=await Promise.all([
   user.from("school_memberships").select("role").eq("school_id",schoolId).eq("user_id",actor.id).eq("status","active").maybeSingle(),
   user.from("platform_user_roles").select("role").eq("user_id",actor.id)
  ]);
  const allowed=["school_owner","school_admin"].includes(member?.role||"")||(platform||[]).some((r:any)=>["platform_owner","content_admin","support_admin"].includes(r.role));
  if(!allowed)return reply({error:"Only school managers can invite members"},403);
  const {data:school}=await user.from("schools").select("id,status").eq("id",schoolId).maybeSingle();
  if(!school||school.status!=="active")return reply({error:"School workspace must be active before invitations can be issued"},409);
  const {data:existing}=await admin.from("school_memberships").select("id").eq("school_id",schoolId).eq("status","active");
  const {data:pending}=await admin.from("school_invitations").select("id").eq("school_id",schoolId).eq("email",email).eq("status","pending").gt("expires_at",new Date().toISOString()).maybeSingle();
  if(pending)return reply({error:"An active invitation already exists for this email address"},409);
  const token=hex(crypto.getRandomValues(new Uint8Array(32))),tokenHash=await digest(token);
  const {data:invite,error}=await admin.from("school_invitations").insert({school_id:schoolId,email,role,token_hash:tokenHash,created_by:actor.id}).select("id,email,role,expires_at").single();
  if(error)return reply({error:error.message},500);
  const origin=String(body.origin||"").replace(/\/$/,"");
  if(!/^https?:\/\//i.test(origin))return reply({error:"A valid application origin is required"},400);
  return reply({invitation:invite,invite_url:origin+"/?invite="+encodeURIComponent(token),delivery:"link_only",message:"Invitation created. Share the secure link with the invited person; email delivery is not configured in this workflow."});
 }
 if(body.action==="accept"){
  const token=String(body.token||"").trim();if(!/^[a-f0-9]{64}$/i.test(token))return reply({error:"Invitation link is invalid"},400);
  if(!actor.email_confirmed_at)return reply({error:"Verify your email address before accepting this invitation"},403);
  const tokenHash=await digest(token);
  const {data:invite,error}=await admin.from("school_invitations").select("id,school_id,email,role,status,expires_at").eq("token_hash",tokenHash).maybeSingle();
  if(error||!invite)return reply({error:"Invitation not found or already used"},404);
  if(invite.email!==actor.email?.toLowerCase())return reply({error:"Sign in with the exact email address this invitation was sent to"},403);
  if(invite.status!=="pending")return reply({error:"This invitation is no longer active"},409);
  if(new Date(invite.expires_at).getTime()<=Date.now()){await admin.from("school_invitations").update({status:"expired"}).eq("id",invite.id);return reply({error:"This invitation has expired. Ask the school to send a new one."},410)}
  const {data:school}=await admin.from("schools").select("id,status").eq("id",invite.school_id).maybeSingle();
  if(!school||school.status!=="active")return reply({error:"This school workspace is not currently accepting members"},409);
  const {data:existing}=await admin.from("school_memberships").select("id,role,status").eq("school_id",invite.school_id).eq("user_id",actor.id).maybeSingle();
  if(existing&&existing.status==="active")return reply({error:"Your account is already an active member of this school"},409);
  if(existing){return reply({error:"An existing school membership needs administrator review before this invitation can be accepted"},409)}
  const {error:insertError}=await admin.from("school_memberships").insert({school_id:invite.school_id,user_id:actor.id,role:invite.role,status:"active"});
  if(insertError)return reply({error:"Could not create school membership: "+insertError.message},500);
  const {error:usedError}=await admin.from("school_invitations").update({status:"accepted",accepted_at:new Date().toISOString()}).eq("id",invite.id).eq("status","pending");
  if(usedError){await admin.from("school_memberships").delete().eq("school_id",invite.school_id).eq("user_id",actor.id);return reply({error:"Could not complete invitation acceptance. Please retry."},500)}
  return reply({accepted:true,school_id:invite.school_id,role:invite.role,message:"Invitation accepted. Your school workspace access is active."});
 }
 if(body.action==="revoke"){
  const id=body.invitation_id;if(!/^[0-9a-f-]{36}$/i.test(id||""))return reply({error:"Invalid invitation"},400);
  const {data:inv}=await user.from("school_invitations").select("id,school_id,status").eq("id",id).maybeSingle();
  if(!inv)return reply({error:"Invitation not found"},404);
  const [{data:member},{data:roles}]=await Promise.all([
   user.from("school_memberships").select("role").eq("school_id",inv.school_id).eq("user_id",actor.id).eq("status","active").maybeSingle(),
   user.from("platform_user_roles").select("role").eq("user_id",actor.id)
  ]);
  if(!["school_owner","school_admin"].includes(member?.role||"")&&!(roles||[]).some((r:any)=>["platform_owner","content_admin","support_admin"].includes(r.role)))return reply({error:"Not permitted"},403);
  if(inv.status!=="pending")return reply({error:"Only pending invitations can be revoked"},409);
  const {error}=await admin.from("school_invitations").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("id",id).eq("status","pending");
  if(error)return reply({error:error.message},500);
  return reply({revoked:true});
 }
 return reply({error:"Unknown action"},400);
});
