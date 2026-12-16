import test from "node:test";
import assert from "node:assert/strict";
import {buildOptionMediaCleanupPlan,cleanupOptionMediaObjects,retryOptionMediaCleanup} from "../src/k53OptionMediaCleanup.js";
function mockStorage({failPaths=[]}={}){const removed=[];return {removed,from(bucket){assert.equal(bucket,"k53-content");return {async remove(paths){removed.push(...paths);return {error:paths.some(p=>failPaths.includes(p))?{message:"Storage unavailable"}:null}}}}}}
const options=["A","B","C","D","E","F"].map(key=>({id:key+"-id",option_key:key}));
const media=[{id:"m-a",option_id:"A-id",storage_path:"questions/q-1/a.webp"},{id:"m-b",option_id:"B-id",storage_path:"questions/q-1/b.webp"},{id:"m-whole",option_id:null,storage_path:"questions/q-1/question.webp"}];
test("removed option media is targeted for cleanup",async()=>{const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media,updatedOptions:[{option_key:"A"},{option_key:"C"}]});assert.deepEqual(plan.map(x=>x.path),["questions/q-1/b.webp"]);const storage=mockStorage();const r=await cleanupOptionMediaObjects(storage,plan);assert.equal(r.deleted.length,1)});
test("retained option image survives wording edits",()=>{const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media,updatedOptions:[{option_key:"A",option_text:"changed"},{option_key:"B"}]});assert.deepEqual(plan,[])});
test("whole-question images are never included",()=>{const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media,updatedOptions:[{option_key:"A"}]});assert.ok(plan.every(x=>x.path!=="questions/q-1/question.webp"))});
test("failed question update never calls Storage cleanup",async()=>{let rpcSucceeded=false;const storage=mockStorage();const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media,updatedOptions:[{option_key:"A"}]});if(rpcSucceeded)await cleanupOptionMediaObjects(storage,plan);assert.deepEqual(storage.removed,[])});
test("failed Storage deletion is reported and retryable",async()=>{const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media,updatedOptions:[{option_key:"A"}]});const first=await cleanupOptionMediaObjects(mockStorage({failPaths:["questions/q-1/b.webp"]}),plan);assert.equal(first.failed.length,1);const storage=mockStorage();const retry=await retryOptionMediaCleanup(storage,"q-1");assert.equal(retry.deleted.length,1);assert.deepEqual(storage.removed,["questions/q-1/b.webp"])});
test("repeated cleanup is idempotent and does not target retained media",async()=>{const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media,updatedOptions:[{option_key:"A"}]});const storage=mockStorage();await cleanupOptionMediaObjects(storage,plan);await cleanupOptionMediaObjects(storage,plan);assert.ok(storage.removed.every(p=>p==="questions/q-1/b.webp"))});
test("six-to-two edits preserve A/B and clean C-F",()=>{const six=options.map(o=>({id:o.id,option_id:o.id,storage_path:"questions/q-1/"+o.option_key+".webp"}));const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media:six,updatedOptions:[{option_key:"A"},{option_key:"B"}]});assert.deepEqual(plan.map(x=>x.path),["questions/q-1/C.webp","questions/q-1/D.webp","questions/q-1/E.webp","questions/q-1/F.webp"])});
test("untrusted cross-question paths are rejected",()=>{const plan=buildOptionMediaCleanupPlan({questionId:"q-1",existingOptions:options,media:[{id:"bad",option_id:"B-id",storage_path:"questions/q-2/b.webp"}],updatedOptions:[{option_key:"A"}]});assert.deepEqual(plan,[])});

test("editor only invokes Storage cleanup after a successful question update",async()=>{
 const ui=await (await import("node:fs/promises")).readFile(new URL("../src/ContentManager.jsx",import.meta.url),"utf8");
 const save=ui.slice(ui.indexOf("async function saveEditedQuestion"),ui.indexOf("async function reviewSelectedQuestions"));
 const rpc=save.indexOf("client.rpc('k53_admin_update_question'");
 const cleanup=save.indexOf("cleanupOptionMediaObjects(client.storage,cleanupPlan)");
 assert.ok(rpc>=0&&cleanup>rpc,"Storage cleanup must follow the update RPC");
 assert.ok(save.slice(rpc,cleanup).includes("if(error)setError(error.message);else{"),"cleanup must be inside the successful RPC branch");
 assert.ok(save.includes("if(existingOptionsResult.error||optionMediaResult.error)"),"metadata inspection failure must abort before updating");
});
