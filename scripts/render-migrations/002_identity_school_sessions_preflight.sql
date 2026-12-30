-- QA read-only check for account and tenant security invariants.
-- Run after migration 002 has been applied.
select
  (select count(*) from information_schema.tables
    where table_schema='k53_app'
      and table_name in ('users','auth_identities','sessions','schools','school_memberships','invitations','audit_events')) as expected_table_count,
  (select count(*) from pg_constraint c
    join pg_class t on t.oid=c.conrelid
    join pg_namespace n on n.oid=t.relnamespace
    where n.nspname='k53_app'
      and t.relname in ('users','auth_identities','sessions','schools','school_memberships','invitations')
      and c.contype in ('f','u','c','p')) as security_constraint_count,
  (select count(*) from pg_indexes
    where schemaname='k53_app'
      and indexname in ('sessions_active_token_idx','school_memberships_user_status_idx','school_memberships_school_role_idx','invitations_school_email_idx')) as expected_security_index_count;
