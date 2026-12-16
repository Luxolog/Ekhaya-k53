import test from "node:test";
import assert from "node:assert/strict";
import {processPendingOptionMediaCleanup} from "../src/k53OptionMediaCleanup.js";

function mockClient({storageFailures=[],listError=null,completeError=null}={}){
 const queue=[{id:"q1",question_id:"question-1",storage_path:"questions/question-1/option-b.webp"}];
 const calls=[];const client={
  calls,
  async rpc(name,args){calls.push({type:"rpc",name,args});if(name==="k53_admin_list_pending_option_media_cleanup")return listError?{data:null,error:{message:listError}}:{data:queue,error:null};if(name==="k53_admin_complete_option_media_cleanup")return completeError?{error:{message:completeError}}:{error:null};return {error:null}},
  storage:{from(bucket){assert.equal(bucket,"k53-content");return {async remove(paths){calls.push({type:"remove",paths});return storageFailures.includes(paths[0])?{error:{message:"Storage unavailable"}}:{error:null}}}}}
 };return client;
}
test("pending server queue objects are removed and acknowledged after successful Storage deletion",async()=>{const c=mockClient();const r=await processPendingOptionMediaCleanup(c,"question-1");assert.equal(r.deleted.length,1);assert.deepEqual(c.calls.map(x=>x.type),["rpc","remove","rpc"])});
test("failed Storage deletion is visible and leaves the server queue item pending",async()=>{const c=mockClient({storageFailures:["questions/question-1/option-b.webp"]});const r=await processPendingOptionMediaCleanup(c,"question-1");assert.equal(r.failed.length,1);assert.equal(r.pending,1);assert.equal(c.calls.filter(x=>x.name==="k53_admin_complete_option_media_cleanup").length,0)});
test("failed queue acknowledgement is visible so a repeat cleanup can safely retry",async()=>{const c=mockClient({completeError:"database unavailable"});const r=await processPendingOptionMediaCleanup(c,"question-1");assert.equal(r.failed.length,1);assert.match(r.failed[0].error,/acknowledgement failed/)});
test("queue read failure never attempts Storage deletion",async()=>{const c=mockClient({listError:"permission denied"});const r=await processPendingOptionMediaCleanup(c,"question-1");assert.equal(r.failed.length,1);assert.equal(c.calls.filter(x=>x.type==="remove").length,0)});
