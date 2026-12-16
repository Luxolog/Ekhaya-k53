-- Bind a single-use invitation to the exact verified account email.
-- The original acceptance RPC verified the caller's email but did not compare it
-- with the invitation's target email, allowing a forwarded link to be claimed.
begin;

create or replace function public.k53_accept_school_invitation(
  p_token_hash text,
  p_user_id uuid,
  p_user_email text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_invitation public.school_invitations%rowtype;
  v_school_status text;
  v_existing public.school_memberships%rowtype;
  v_user_email text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_user_id is null or p_user_email is null then
    return jsonb_build_object('accepted',false,'status',400,'message','Invalid invitation details.');
  end if;

  select lower(email) into v_user_email
  from auth.users
  where id = p_user_id and email_confirmed_at is not null;

  if v_user_email is null or v_user_email <> lower(trim(p_user_email)) then
    return jsonb_build_object('accepted',false,'status',403,'message','Verify your email and sign in with the invited email address.');
  end if;

  select * into v_invitation
  from public.school_invitations
  where token_hash = p_token_hash
  for update;

  if not found then
    return jsonb_build_object('accepted',false,'status',404,'message','Invitation not found or already used.');
  end if;

  if v_invitation.email <> v_user_email then
    return jsonb_build_object('accepted',false,'status',403,'message','This invitation was issued to a different email address.');
  end if;

  if v_invitation.status <> 'pending' then
    return jsonb_build_object('accepted',false,'status',409,'message','This invitation is no longer active.');
  end if;

  if v_invitation.expires_at <= pg_catalog.now() then
    update public.school_invitations set status='expired' where id=v_invitation.id;
    return jsonb_build_object('accepted',false,'status',410,'message','This invitation has expired. Ask the school to send a new one.');
  end if;

  select status into v_school_status
  from public.schools
  where id=v_invitation.school_id;

  if v_school_status is distinct from 'active' then
    return jsonb_build_object('accepted',false,'status',409,'message','This school workspace is not currently accepting members.');
  end if;

  select * into v_existing
  from public.school_memberships
  where school_id=v_invitation.school_id and user_id=p_user_id
  for update;

  if found then
    return jsonb_build_object('accepted',false,'status',409,'message','An existing school membership needs administrator review before this invitation can be accepted.');
  end if;

  insert into public.school_memberships(school_id,user_id,role,status)
  values(v_invitation.school_id,p_user_id,v_invitation.role,'active');

  update public.school_invitations
  set status='accepted',accepted_at=pg_catalog.now()
  where id=v_invitation.id;

  return jsonb_build_object('accepted',true,'school_id',v_invitation.school_id,'role',v_invitation.role);
end;
$function$;

revoke all on function public.k53_accept_school_invitation(text,uuid,text) from public, anon, authenticated;
grant execute on function public.k53_accept_school_invitation(text,uuid,text) to service_role;

commit;
