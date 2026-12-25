import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeadersFor, rejectDisallowedOrigin } from "../_shared/cors.ts";
const reply=(req:Request,body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeadersFor(req),"Content-Type":"application/json"}});
const hex=(bytes:Uint8Array)=>Array.from(bytes).map(b=>b.toString(16).padStart(2,"0")).join("");
async function digest(value:string){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))))}
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,(ch)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]||ch));
Deno.serve(async(req:Request)=>{
 if(rejectDisallowedOrigin(req))return reply(req,{error:"Origin is not allowed"},403);
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeadersFor(req)});
 if(req.method!=="POST")return reply(req,{error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");if(!auth?.startsWith("Bearer "))return reply(req,{error:"Authentication required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return reply(req,{error:"Server configuration is incomplete"},500);
 const user=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user:actor},error:authError}=await user.auth.getUser();if(authError||!actor)return reply(req,{error:"Session expired"},401);
 let body:any;try{body=await req.json()}catch{return reply(req,{error:"Invalid JSON"},400)}
 if(body.action==="create"){
  const schoolId=body.school_id,email=String(body.email||"").trim().toLowerCase(),role=body.role;
  if(!/^[0-9a-f-]{36}$/i.test(schoolId||"")||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!["school_admin","instructor","learner"].includes(role))return reply(req,{error:"Enter a valid email, school and permitted role"},400);
  const [{data:member},{data:platform}]=await Promise.all([
   user.from("school_memberships").select("role").eq("school_id",schoolId).eq("user_id",actor.id).eq("status","active").maybeSingle(),
   user.from("platform_user_roles").select("role").eq("user_id",actor.id)
  ]);
  const allowed=["school_owner","school_admin"].includes(member?.role||"")||(platform||[]).some((r:any)=>["platform_owner","content_admin","support_admin"].includes(r.role));
  if(!allowed)return reply(req,{error:"Only school managers can invite members"},403);
  const {data:school}=await user.from("schools").select("id,status,name").eq("id",schoolId).maybeSingle();
  if(!school||school.status!=="active")return reply(req,{error:"School workspace must be active before invitations can be issued"},409);
   // Expire stale pending rows before checking for a duplicate; the partial unique index includes all pending rows.
  const {error:expireError}=await admin.from("school_invitations").update({status:"expired"}).eq("school_id",schoolId).eq("email",email).eq("status","pending").lte("expires_at",new Date().toISOString());
  if(expireError)return reply(req,{error:"Could not refresh invitation status. Please retry."},500);
  const {data:pending}=await admin.from("school_invitations").select("id").eq("school_id",schoolId).eq("email",email).eq("status","pending").gt("expires_at",new Date().toISOString()).maybeSingle();
  if(pending)return reply(req,{error:"An active invitation already exists for this email address"},409);
  const origin=(req.headers.get("Origin")||"").replace(/\/$/,"");
  if(!/^https:\/\//i.test(origin)&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))return reply(req,{error:"Invitation links must use the current secure application origin"},400);
  const token=hex(crypto.getRandomValues(new Uint8Array(32))),tokenHash=await digest(token);
  const {data:invite,error}=await admin.from("school_invitations").insert({school_id:schoolId,email,role,token_hash:tokenHash,created_by:actor.id}).select("id,email,role,expires_at").single();
  if(error?.code==="23505")return reply(req,{error:"An active invitation already exists for this email address"},409);
  if(error)return reply(req,{error:"Invitation could not be created. Please retry."},500);
  const inviteUrl=origin+"/?invite="+encodeURIComponent(token);
  const resendKey=Deno.env.get("RESEND_API_KEY");
  const fromEmail=Deno.env.get("K53_PLATFORM_FROM_EMAIL")||"Ekhaya Technologies <support@ekhayatech.co.za>";
  let delivery="link_only";
  let message="Invitation created. Email delivery is not configured; share the secure invitation link manually.";
  if(resendKey){
   try{
    const roleLabel=String(role).replace(/_/g," ");
    const schoolName=String(school.name||"the driving school");
    const subject=("Invitation to join "+schoolName+" on Ekhaya K53").replace(/[\\r\\n]/g," ").slice(0,180);
    const expires=new Date(invite.expires_at).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"});
    const emailResponse=await fetch("https://api.resend.com/emails",{
     method:"POST",
     headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json"},
     body:JSON.stringify({
      from:fromEmail,to:[email],subject,
      html:"<p>You have been invited to join <strong>"+escapeHtml(schoolName)+"</strong> on Ekhaya K53 as a "+escapeHtml(roleLabel)+".</p><p><a href='"+escapeHtml(inviteUrl)+"'>Accept your invitation</a></p><p>This single-use invitation expires on "+escapeHtml(expires)+". You must sign in with the invited email address and verify it before accepting.</p>",
      text:"You have been invited to join "+schoolName+" on Ekhaya K53 as a "+roleLabel+". Accept your invitation: "+inviteUrl+". This single-use invitation expires on "+expires+". Sign in with the invited email address and verify it before accepting."
     })
    });
    if(emailResponse.ok){delivery="email_sent";message="Invitation created and email sent.";}
    else{message="Invitation created, but email delivery failed. Share the secure link manually or check the Resend sender configuration.";}
   }catch(_error){
    message="Invitation created, but email delivery could not be completed. Share the secure link manually or check the Resend configuration.";
   }
  }
  return reply(req,{invitation:invite,invite_url:inviteUrl,delivery,message});
 }
 if(body.action==="reissue"){
  const id=body.invitation_id;if(!/^[0-9a-f-]{36}$/i.test(id||""))return reply(req,{error:"Invalid invitation"},400);
  const {data:inv}=await user.from("school_invitations").select("id,school_id,email,role,status").eq("id",id).maybeSingle();
  if(!inv)return reply(req,{error:"Invitation not found"},404);
  const [{data:member},{data:roles},{data:school}]=await Promise.all([
   user.from("school_memberships").select("role").eq("school_id",inv.school_id).eq("user_id",actor.id).eq("status","active").maybeSingle(),
   user.from("platform_user_roles").select("role").eq("user_id",actor.id),
   user.from("schools").select("id,status,name").eq("id",inv.school_id).maybeSingle()
  ]);
  if(!["school_owner","school_admin"].includes(member?.role||"")&&!(roles||[]).some((r:any)=>["platform_owner","content_admin","support_admin"].includes(r.role)))return reply(req,{error:"Not permitted"},403);
  if(inv.status!=="pending")return reply(req,{error:"Only pending invitations can be reissued"},409);
  if(!school||school.status!=="active")return reply(req,{error:"School workspace must be active before invitations can be reissued"},409);
  const origin=(req.headers.get("Origin")||"").replace(/\/$/,"");
  if(!/^https:\/\//i.test(origin)&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))return reply(req,{error:"Invitation links must use the current secure application origin"},400);
  // Read the current token hash with service credentials, then compare-and-swap it.
  // Concurrent reissues cannot both succeed and return links that invalidate each other.
  const {data:current,error:readError}=await admin.from("school_invitations").select("token_hash,status").eq("id",id).maybeSingle();
  if(readError||!current)return reply(req,{error:"Invitation could not be safely loaded. Please retry."},500);
  if(current.status!=="pending"||!current.token_hash)return reply(req,{error:"Invitation is no longer pending. Refresh the list and retry."},409);
  const token=hex(crypto.getRandomValues(new Uint8Array(32))),tokenHash=await digest(token),expiresAt=new Date(Date.now()+7*24*60*60*1000).toISOString();
  const {data:rotated,error:rotateError}=await admin.from("school_invitations").update({token_hash:tokenHash,expires_at:expiresAt,created_by:actor.id}).eq("id",id).eq("status","pending").eq("token_hash",current.token_hash).select("id,email,role,expires_at").maybeSingle();
  if(rotateError)return reply(req,{error:"Invitation link could not be rotated. Existing invitation remains unchanged; retry."},500);
  if(!rotated)return reply(req,{error:"Another reissue or acceptance changed this invitation. Refresh the list and retry."},409);
  const inviteUrl=origin+"/?invite="+encodeURIComponent(token);
  let delivery="link_only",message="Invitation link renewed. Share the secure link manually; email delivery is not configured.";
  const resendKey=Deno.env.get("RESEND_API_KEY"),fromEmail=Deno.env.get("K53_PLATFORM_FROM_EMAIL")||"Ekhaya Technologies <support@ekhayatech.co.za>";
  if(resendKey){
   try{
    const roleLabel=String(inv.role).replace(/_/g," "),schoolName=String(school.name||"the driving school");
    const subject=("Renewed invitation to join "+schoolName+" on Ekhaya K53").replace(/[\\r\\n]/g," ").slice(0,180);
    const expires=new Date(rotated.expires_at).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"});
    const emailResponse=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json"},body:JSON.stringify({from:fromEmail,to:[inv.email],subject,html:"<p>Your invitation to join <strong>"+escapeHtml(schoolName)+"</strong> as a "+escapeHtml(roleLabel)+" has been renewed.</p><p><a href='"+escapeHtml(inviteUrl)+"'>Accept your invitation</a></p><p>This single-use link expires on "+escapeHtml(expires)+". Sign in with the invited email address and verify it before accepting.</p>",text:"Your invitation to join "+schoolName+" as a "+roleLabel+" has been renewed. Accept: "+inviteUrl+". Expires "+expires+". Sign in with the invited email address and verify it before accepting."})});
    if(emailResponse.ok){delivery="email_sent";message="Invitation link renewed and email sent.";}else{message="Invitation link renewed, but email delivery failed. Share the secure link manually.";}
   }catch{message="Invitation link renewed, but email delivery could not be completed. Share the secure link manually.";}
  }
  return reply(req,{invitation:rotated,invite_url:inviteUrl,delivery,message});
 }
 if(body.action==="accept"){
  const token=String(body.token||"").trim();if(!/^[a-f0-9]{64}$/i.test(token))return reply(req,{error:"Invitation link is invalid"},400);
  if(!actor.email_confirmed_at)return reply(req,{error:"Verify your email address before accepting this invitation"},403);
  const tokenHash=await digest(token);
  const {data:result,error:acceptError}=await admin.rpc("k53_accept_school_invitation",{p_token_hash:tokenHash,p_user_id:actor.id,p_user_email:(actor.email||"").toLowerCase()});
  if(acceptError)return reply(req,{error:"Invitation acceptance could not be completed. Please retry or contact the school administrator."},500);
  if(!result?.accepted)return reply(req,{error:result?.message||"Invitation could not be accepted"},result?.status||409);
  return reply(req,{accepted:true,school_id:result.school_id,role:result.role,message:"Invitation accepted. Your school workspace access is active."});
 }
 if(body.action==="revoke"){
  const id=body.invitation_id;if(!/^[0-9a-f-]{36}$/i.test(id||""))return reply(req,{error:"Invalid invitation"},400);
  const {data:inv}=await user.from("school_invitations").select("id,school_id,status").eq("id",id).maybeSingle();
  if(!inv)return reply(req,{error:"Invitation not found"},404);
  const [{data:member},{data:roles}]=await Promise.all([
   user.from("school_memberships").select("role").eq("school_id",inv.school_id).eq("user_id",actor.id).eq("status","active").maybeSingle(),
   user.from("platform_user_roles").select("role").eq("user_id",actor.id)
  ]);
  if(!["school_owner","school_admin"].includes(member?.role||"")&&!(roles||[]).some((r:any)=>["platform_owner","content_admin","support_admin"].includes(r.role)))return reply(req,{error:"Not permitted"},403);
  if(inv.status!=="pending")return reply(req,{error:"Only pending invitations can be revoked"},409);
  const {data:revoked,error}=await admin.from("school_invitations").update({status:"revoked",revoked_at:new Date().toISOString()}).eq("id",id).eq("status","pending").select("id").maybeSingle();
  if(error)return reply(req,{error:"Invitation could not be revoked. Please retry."},500);
  if(!revoked)return reply(req,{error:"Invitation is no longer pending and could not be revoked."},409);
  return reply(req,{revoked:true});
 }
 return reply(req,{error:"Unknown action"},400);
});
