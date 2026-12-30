# Render K53 Migration — Live QA Checkpoint

Date: 2026-12-30
Scope: Ekhaya K53 staging migration only.
Branch: `migration/render-postgres-k53-only-20261230`
Repo: `Luxolog/Ekhaya-k53`

## Live infrastructure verification

- Render QA PostgreSQL instance `dpg-dcpscf0ae00c739lf2a0-a` (`ekhaya-k53-qa-db`) is available in Frankfurt, PostgreSQL 17, Free plan.
- Read-only identity query confirmed database `ekhaya_k53_qa_db` and role `ekhaya_k53_qa_db_user`.
- Catalog query confirmed no user/application tables currently exist. Schema bundle has not been applied.
- QA database expires `2027-01-28T14:39:56Z`; plan for renewal/recreation before expiry.
- Render staging web service `srv-dcmfpv142hec73eflhlg` (`ekhaya-k53-staging`) is not suspended; auto-deploy is disabled and PR previews are off.
- Staging service currently tracks `rebuild/test-builder-clean-20261229`, not the migration branch. Do not change its branch or trigger a deploy as part of this checkpoint.

## Repository verification

- Migration branch currently points to `465a83d225e7d743b60c8052785af1f984de51c0`.
- Render-specific numbered SQL bundle 001–006 and guarded migration runner are present.
- Render QA source-check workflow for the latest commit completed successfully.
- Supabase source compatibility audit identifies Auth, Storage, RLS/PostgREST, RPC, Edge Function and data/identity migration as outstanding parity work.

## Next gate

1. Review the six Render SQL migrations and preflight/verification scripts against the complete current K53 workflow and security contracts.
2. Use a trusted write-capable runner with the Render QA connection only; run dry-run first, then apply the reviewed bundle. The available Render SQL query interface is read-only and must not be used for DDL.
3. Verify catalog object counts, migration ledger and database contracts.
4. Only then proceed to controlled data export/import, identity bridge, private media transfer and API/frontend parity.

## Safety

- No Supabase schema/data/Auth/Storage changes were made.
- No Render QA schema or data writes were made during this checkpoint.
- No staging or production deployment was triggered.
- No live pilot cutover; Supabase remains the rollback source.
