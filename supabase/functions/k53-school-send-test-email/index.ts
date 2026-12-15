import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeadersFor, rejectDisallowedOrigin } from "../_shared/cors.ts";

const json = (req: Request, body: unknown, status=200) => new Response(JSON.stringify(body),{status,headers:{...corsHeadersFor(req),"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(rejectDisallowedOrigin(req))return json(req,{error:"Origin is not allowed"},403);
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeadersFor(req)});
 if(req.method!=="POST")return json(req,{error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");
 if(!auth?.startsWith("Bearer "))return json(req, {error:"Authentication required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),resendKey=Deno.env.get("RESEND_API_KEY");
 if(!url||!anon||!service)return json(req, {error:"Server configuration is incomplete"},500);
 if(!resendKey)return json(req, {error:"School email delivery is not configured yet. The platform email provider key must be added to Supabase Edge Function secrets."},503);
 const user=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
 const admin=createClient(url,service,{auth:{persistSession:false}});
 const {data:authData,error:authError}=await user.auth.getUser();
 if(authError||!authData.user)return json(req, {error:"Session is invalid or expired"},401);
 let body:{settings_id?:string};try{body=await req.json(), )}catch{return json(req, {error:"Invalid request body"},400)}
 if(!body.settings_id||!/^[0-9a-f-]{36}$/i.test(body.settings_id))return json(req, {error:"A valid email settings record is required"},400);
 const {data:row,error}=await user.from("school_email_settings").select("id,school_id,sender_name,sender_email,reply_to_email,domain_verified_at").eq("id",body.settings_id).maybeSingle();
 if(error||!row)return json(req, {error:"Email settings not found or access denied"},404);
 const [{data:membership},{data:roles}]=await Promise.all([
  user.from("school_memberships").select("role").eq("school_id",row.school_id).eq("user_id",authData.user.id).eq("status","active").maybeSingle(),
  user.from("platform_user_roles").select("role").eq("user_id",authData.user.id)
 ]);
 const allowed=["school_owner","school_admin"].includes(membership?.role||"")||(roles||[]).some((r:{role:string})=>["platform_owner","content_admin","support_admin"].includes(r.role));
 if(!allowed)return json(req, {error:"Only school managers or platform administrators can send a test email."},403);
 if(!row.domain_verified_at)return json(req, {error:"Verify ownership of the sender domain first."},409);
 const domain=row.sender_email.split("@")[1]?.toLowerCase();
 let domainsResponse:Response;
 try{domainsResponse=await fetch("https://api.resend.com/domains",{headers:{Authorization:"Bearer "+resendKey}})}catch{return json(req, {error:"Could not reach the email provider. Try again later."},502)}
 if(!domainsResponse.ok)return json(req, {error:"The email provider rejected its API credentials or request. Check the RESEND_API_KEY secret."},502);
 const domainsPayload=await domainsResponse.json(req, { error: "Invalid request body" }, 400);
 const verified=(domainsPayload.data||[]).some((d:{name?:string,status?:string})=>d.name?.toLowerCase()===domain&&d.status==="verified");
 if(!verified)return json(req, {error:"The sender domain is not yet verified by the email provider. Add the provider's SPF/DKIM DNS records and verify it in Resend first."},409);
 const from=row.sender_name+" <"+row.sender_email+">";
 let sendResponse:Response;
 try{
  sendResponse=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+resendKey,"Content-Type":"application/json"},body:JSON.stringify({
   from,to:[row.sender_email],reply_to:row.reply_to_email||row.sender_email,
   subject:"Your "+row.sender_name+" email is connected",
   html:"<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#17283e\"><h2>Email setup successful</h2><p>This is a test message confirming that <strong>"+row.sender_name.replace(/[&<>"]/g,"")+" </strong> can send from "+row.sender_email.replace(/[&<>"]/g,"")+".</p><p>Your school can now use this verified sender identity for supported school communications.</p><p style=\"color:#718096;font-size:12px\">Powered by Ekhaya K53.</p></div>"
  })});
 }catch{return json(req, {error:"Could not contact the email provider. Please retry."},502)}
 const sendPayload=await sendResponse.json(req, { error: "Invalid request body" }, 400).catch(()=>({}));
 if(!sendResponse.ok)return json(req, {error:sendPayload.message||"The provider could not send the test email."},502);
 const now=new Date().toISOString();
 const {error:saveError}=await admin.from("school_email_settings").update({provider_status:"connected",updated_at:now}).eq("id",row.id).eq("school_id",row.school_id);
 if(saveError)return json(req, {sent:true,warning:"Test email was accepted by the provider, but connection status could not be saved."});
 return json(req, {sent:true,message:"Test email accepted by the provider and sent to "+row.sender_email+".",provider_message_id:sendPayload.id||null});
});
