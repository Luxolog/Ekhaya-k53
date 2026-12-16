-- M2 invitation acceptance runtime tests against disposable PostgreSQL.
-- These tests exercise the actual service-role-only RPC and never touch live Supabase.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values
 ('11000000-0000-4000-8000-000000000001','m2-owner@example.invalid',now(),'{"full_name":"M2 Synthetic Owner"}'::jsonb),
 ('11000000-0000-4000-8000-000000000002','target@example.invalid',now(),'{"full_name":"M2 Intended Invitee"}'::jsonb),
 ('11000000-0000-4000-8000-000000000003','other@example.invalid',now(),'{"full_name":"M2 Wrong Invitee"}'::jsonb),
 ('11000000-0000-4000-8000-000000000004','unverified@example.invalid',null,'{"full_name":"M2 Unverified Invitee"}'::jsonb),
 ('11000000-0000-4000-8000-000000000005','expired@example.invalid',now(),'{"full_name":"M2 Expired Invitee"}'::jsonb),
 ('11000000-0000-4000-8000-000000000006','revoked@example.invalid',now(),'{"full_name":"M2 Revoked Invitee"}'::jsonb),
 ('11000000-0000-4000-8000-000000000007','suspended@example.invalid',now(),'{"full_name":"M2 Suspended School Invitee"}'::jsonb),
 ('11000000-0000-4000-8000-000000000008','existing@example.invalid',now(),'{"full_name":"M2 Existing Member"}'::jsonb);

insert into public.schools(id,name,slug,status,owner_user_id,branding)
values
 ('71000000-0000-4000-8000-000000000001','M2 Active Test School','m2-active-test-school','active',
  '11000000-0000-4000-8000-000000000001','{}'::jsonb),
 ('71000000-0000-4000-8000-000000000002','M2 Suspended Test School','m2-suspended-test-school','suspended',
  '11000000-0000-4000-8000-000000000001','{}'::jsonb);

insert into public.school_memberships(school_id,user_id,role,status)
values ('71000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000008','learner','active');

insert into public.school_invitations(id,school_id,email,role,token_hash,status,expires_at,created_by)
values
 ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','target@example.invalid','learner',repeat('a',64),'pending',now()+interval '7 days','11000000-0000-4000-8000-000000000001'),
 ('72000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001','unverified@example.invalid','learner',repeat('b',64),'pending',now()+interval '7 days','11000000-0000-4000-8000-000000000001'),
 ('72000000-0000-4000-8000-000000000003','71000000-0000-4000-8000-000000000001','expired@example.invalid','learner',repeat('c',64),'pending',now()-interval '1 minute','11000000-0000-4000-8000-000000000001'),
 ('72000000-0000-4000-8000-000000000004','71000000-0000-4000-8000-000000000001','revoked@example.invalid','learner',repeat('d',64),'revoked',now()+interval '7 days','11000000-0000-4000-8000-000000000001'),
 ('72000000-0000-4000-8000-000000000005','71000000-0000-4000-8000-000000000002','suspended@example.invalid','learner',repeat('e',64),'pending',now()+interval '7 days','11000000-0000-4000-8000-000000000001'),
 ('72000000-0000-4000-8000-000000000006','71000000-0000-4000-8000-000000000001','existing@example.invalid','learner',repeat('f',64),'pending',now()+interval '7 days','11000000-0000-4000-8000-000000000001');

set local role service_role;
do $block$
declare
  v_result jsonb;
  v_count integer;
  v_status text;
begin
  -- A forwarded token cannot be claimed by another verified email account.
  v_result:=public.k53_accept_school_invitation(repeat('a',64),
    '11000000-0000-4000-8000-000000000003','other@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>403 then
    raise exception 'FAIL: invitation accepted by a different verified email: %',v_result;
  end if;
  select count(*) into v_count from public.school_memberships
  where school_id='71000000-0000-4000-8000-000000000001' and user_id='11000000-0000-4000-8000-000000000003';
  if v_count<>0 then raise exception 'FAIL: wrong-email user received a school membership'; end if;
  select status into v_status from public.school_invitations where id='72000000-0000-4000-8000-000000000001';
  if v_status<>'pending' then raise exception 'FAIL: mismatched attempt consumed the invitation'; end if;

  -- Only the intended, verified email can accept the invitation.
  v_result:=public.k53_accept_school_invitation(repeat('a',64),
    '11000000-0000-4000-8000-000000000002','TARGET@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,false) is not true
     or v_result->>'school_id'<>'71000000-0000-4000-8000-000000000001'
     or v_result->>'role'<>'learner' then
    raise exception 'FAIL: intended verified invitee could not accept: %',v_result;
  end if;
  select count(*) into v_count from public.school_memberships
  where school_id='71000000-0000-4000-8000-000000000001' and user_id='11000000-0000-4000-8000-000000000002' and role='learner' and status='active';
  if v_count<>1 then raise exception 'FAIL: accepted invitation did not create exactly one membership'; end if;

  -- A used token cannot be replayed.
  v_result:=public.k53_accept_school_invitation(repeat('a',64),
    '11000000-0000-4000-8000-000000000002','target@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>409 then
    raise exception 'FAIL: accepted invitation token was reusable: %',v_result;
  end if;

  -- Email verification is mandatory.
  v_result:=public.k53_accept_school_invitation(repeat('b',64),
    '11000000-0000-4000-8000-000000000004','unverified@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>403 then
    raise exception 'FAIL: unverified account accepted an invitation: %',v_result;
  end if;

  -- Expired invitations are marked expired and rejected.
  v_result:=public.k53_accept_school_invitation(repeat('c',64),
    '11000000-0000-4000-8000-000000000005','expired@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>410 then
    raise exception 'FAIL: expired invitation was accepted: %',v_result;
  end if;
  select status into v_status from public.school_invitations where id='72000000-0000-4000-8000-000000000003';
  if v_status<>'expired' then raise exception 'FAIL: expired invitation status was not persisted'; end if;

  -- Revoked invitations, suspended schools and existing memberships are rejected.
  v_result:=public.k53_accept_school_invitation(repeat('d',64),
    '11000000-0000-4000-8000-000000000006','revoked@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>409 then
    raise exception 'FAIL: revoked invitation was accepted: %',v_result;
  end if;

  v_result:=public.k53_accept_school_invitation(repeat('e',64),
    '11000000-0000-4000-8000-000000000007','suspended@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>409 then
    raise exception 'FAIL: suspended-school invitation was accepted: %',v_result;
  end if;

  v_result:=public.k53_accept_school_invitation(repeat('f',64),
    '11000000-0000-4000-8000-000000000008','existing@example.invalid');
  if coalesce((v_result->>'accepted')::boolean,true) or (v_result->>'status')::integer<>409 then
    raise exception 'FAIL: duplicate membership invitation was accepted: %',v_result;
  end if;
end;
$block$;
reset role;

rollback;
