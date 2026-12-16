const STORAGE_BUCKET='k53-content';

export async function processPendingOptionMediaCleanup(client,questionId){
  const listed=await client.rpc('k53_admin_list_pending_option_media_cleanup',{p_question_id:questionId});
  if(listed.error)return {deleted:[],failed:[{error:listed.error.message}],pending:[]};
  const deleted=[],failed=[];
  for(const item of listed.data||[]){
    // The path is read from the protected server-side queue, never supplied by the browser.
    const removed=await client.storage.from(STORAGE_BUCKET).remove([item.storage_path]);
    if(removed.error){failed.push({id:item.id,path:item.storage_path,error:removed.error.message||'Storage deletion failed'});continue;}
    const completed=await client.rpc('k53_admin_complete_option_media_cleanup',{p_cleanup_id:item.id});
    if(completed.error)failed.push({id:item.id,path:item.storage_path,error:'Storage object removed but queue acknowledgement failed: '+completed.error.message});
    else deleted.push(item);
  }
  return {deleted,failed,pending:(listed.data||[]).length-deleted.length};
}
