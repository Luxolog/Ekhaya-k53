const STORAGE_BUCKET='k53-content';
const PENDING_KEY='k53:pending-option-media-cleanup:v1';
let fallbackQueue=[];
function readQueue(){try{const raw=globalThis.localStorage?.getItem(PENDING_KEY);if(raw!==undefined&&raw!==null){const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed.filter(x=>x&&typeof x.questionId==='string'&&typeof x.path==='string'):[]}}catch{}return fallbackQueue}
function writeQueue(items){try{if(globalThis.localStorage){globalThis.localStorage.setItem(PENDING_KEY,JSON.stringify(items));return true}}catch{}fallbackQueue=items;return true}
function trustedPath(questionId,path){return typeof questionId==='string'&&typeof path==='string'&&path.startsWith('questions/'+questionId+'/')&&!path.includes('..')&&!path.startsWith('/')}
export function buildOptionMediaCleanupPlan({questionId,existingOptions=[],media=[],updatedOptions=[]}){
 const retained=new Set(updatedOptions.map(o=>String(o.option_key||'').toUpperCase()));
 const keys=new Map(existingOptions.map(o=>[o.id,String(o.option_key||'').toUpperCase()]));
 return media.filter(m=>keys.has(m.option_id)&&!retained.has(keys.get(m.option_id))&&trustedPath(questionId,m.storage_path)).map(m=>({id:m.id,questionId,path:m.storage_path}));
}
export function getPendingOptionMediaCleanup(questionId){return readQueue().filter(x=>x.questionId===questionId)}
function enqueue(items){const all=readQueue(),map=new Map(all.map(x=>[x.questionId+'|'+x.path,x]));for(const item of items)map.set(item.questionId+'|'+item.path,{questionId:item.questionId,path:item.path,queuedAt:new Date().toISOString()});return writeQueue([...map.values()])}
async function removeObjects(storage,items){
 const deleted=[],failed=[];
 for(const item of items){if(!trustedPath(item.questionId,item.path)){failed.push({...item,error:'Untrusted Storage path rejected'});continue}
  const {error}=await storage.from(STORAGE_BUCKET).remove([item.path]);
  if(error)failed.push({...item,error:error.message||'Storage deletion failed'});else deleted.push(item);
 }
 return {deleted,failed};
}
export async function cleanupOptionMediaObjects(storage,plan){const result=await removeObjects(storage,plan);if(result.failed.length&&!enqueue(result.failed))result.queueError='Could not persist retry queue in this browser.';return result}
export async function retryOptionMediaCleanup(storage,questionId){
 const pending=getPendingOptionMediaCleanup(questionId),result=await removeObjects(storage,pending),failed=new Set(result.failed.map(x=>x.questionId+'|'+x.path));
 const remaining=readQueue().filter(x=>!pending.some(p=>p.questionId===x.questionId&&p.path===x.path)||failed.has(x.questionId+'|'+x.path));
 if(!writeQueue(remaining))result.queueError='Could not update the local retry queue.';
 return result;
}
