import React,{useEffect,useState} from "react";
import {exchangeForRenderQaSession,isRenderQaEnabled,renderQaRequest,clearRenderQaSession} from "./renderQaClient";
import {LogOut,RefreshCw,ShieldCheck} from "lucide-react";

export default function RenderQAPortal({supabase,user,onSignOut}){
 const [status,setStatus]=useState("connecting"),[error,setError]=useState(""),[schools,setSchools]=useState(null),[busy,setBusy]=useState(false);
 async function connect(){
  setBusy(true);setError("");setStatus("connecting");
  try{
   const identity=await exchangeForRenderQaSession(supabase);
   setStatus("authenticated");
   // School list is a secondary check; keep auth success distinct from endpoint readiness.
   try{const data=await renderQaRequest("/api/schools");setSchools(data?.schools||data||[])}
   catch(e){setError("Render identity verified. School API check: "+e.message)}
   return identity;
  }catch(e){setStatus("failed");setError(e.message||"Render QA identity exchange failed.")}
  finally{setBusy(false)}
 }
 useEffect(()=>{if(isRenderQaEnabled())connect();else{setStatus("disabled");setError("Enable VITE_RENDER_QA_ENABLED=true and set the Render QA API URL to use this isolated portal.")}},[]);
 return <main className="pending-shell"><section className="pending-card" style={{maxWidth:720}}>
  <div className="brand-mark">E</div><p className="eyebrow">EKHAYA K53 · ISOLATED QA</p><h1>Render QA workspace</h1>
  <p className="muted">Signed in as <b>{user?.email}</b>. This portal uses the Render QA API only; the existing Supabase application workspace remains the default path.</p>
  <div className="notice">{status==="authenticated"?"Identity exchange completed.":status==="connecting"?"Verifying identity and opening the QA session…":status==="failed"?"QA identity exchange failed.":"QA frontend is disabled."}</div>
  {error&&<div className="notice error">{error}</div>}
  <div className="check-row"><ShieldCheck size={18}/><span>Verified Supabase identity</span><small>{status==="authenticated"?"Confirmed":"Pending"}</small></div>
  <div className="check-row"><ShieldCheck size={18}/><span>Render QA session</span><small>{status==="authenticated"?"Issued":"Pending"}</small></div>
  <div className="form-actions" style={{marginTop:20}}><button className="primary" disabled={busy||!isRenderQaEnabled()} onClick={connect}><RefreshCw size={16}/>{busy?"Connecting…":"Retry QA connection"}</button><button className="secondary" onClick={()=>{clearRenderQaSession();onSignOut()}}><LogOut size={16}/> Sign out</button></div>
  <p className="fine-print">QA only. No production database, live deployment, or Supabase schema change is performed by this portal.</p>
 </section></main>;
}
