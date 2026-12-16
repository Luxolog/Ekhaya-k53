begin;
create table if not exists public.k53_question_import_batches (
 id uuid primary key default gen_random_uuid(),
 imported_by uuid not null references auth.users(id) on delete restrict,
 file_name text not null,
 total_rows integer not null check(total_rows>=0),
 valid_rows integer not null check(valid_rows>=0),
 imported_rows integer not null check(imported_rows>=0),
 failed_rows integer not null check(failed_rows>=0),
 failures jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now(),
 check(imported_rows+failed_rows<=total_rows)
);
create index if not exists idx_k53_question_import_batches_created on public.k53_question_import_batches(created_at desc);
alter table public.k53_question_import_batches enable row level security;
create policy k53_question_import_batches_admin_read on public.k53_question_import_batches
for select to authenticated using(private.is_platform_admin());
revoke all on public.k53_question_import_batches from anon,authenticated;
grant select on public.k53_question_import_batches to authenticated;

create or replace function public.k53_admin_record_question_import(
 p_file_name text,p_total_rows integer,p_valid_rows integer,p_imported_rows integer,
 p_failed_rows integer,p_failures jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_id uuid;
begin
 if auth.uid() is null or not private.is_platform_admin() then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 if nullif(trim(p_file_name),'') is null or p_total_rows<0 or p_valid_rows<0
   or p_imported_rows<0 or p_failed_rows<0 or p_imported_rows+p_failed_rows>p_total_rows
   or jsonb_typeof(p_failures)<>'array' then
  raise exception 'Invalid import history details';
 end if;
 insert into public.k53_question_import_batches(imported_by,file_name,total_rows,valid_rows,imported_rows,failed_rows,failures)
 values(auth.uid(),trim(p_file_name),p_total_rows,p_valid_rows,p_imported_rows,p_failed_rows,p_failures)
 returning id into v_id;
 return v_id;
end;
$$;
revoke all on function public.k53_admin_record_question_import(text,integer,integer,integer,integer,jsonb) from public,anon;
grant execute on function public.k53_admin_record_question_import(text,integer,integer,integer,integer,jsonb) to authenticated;
commit;