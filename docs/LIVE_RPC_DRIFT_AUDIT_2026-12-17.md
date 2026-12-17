# K53 — Read-only live RPC snapshot and branch drift register

Audit date: 2026-12-17
Repository: Luxolog/Ekhaya-k53
Branch: foundation/supabase-central-k53
Supabase project: uokpkonbobxsmhfkdxug (Ekhaya Central Platform)

## Scope and method

Read-only PostgreSQL catalog query retrieved the complete current definitions, identity arguments, SECURITY DEFINER flag and function-level settings for public/private functions whose names match `k53_%`. No DDL, data mutation, migration-history edit, Auth change, or deployment was performed.

This is a current live snapshot and targeted contract-drift audit. It is not a byte-for-byte reconstruction of the original applied migration SQL, and does not resolve the live-only migration `20261215175029 restrict_platform_owner_bootstrap`.

## Confirmed live contracts

The live public RPC inventory includes:
- `k53_admin_create_question`
- `k53_admin_create_test_template`
- `k53_admin_find_question_duplicates`
- `k53_admin_get_question_answer_key`
- `k53_admin_publish_content_version`
- `k53_admin_publish_test_template`
- `k53_admin_record_question_import`
- `k53_admin_review_question`
- `k53_admin_update_question`
- `k53_get_test_review`
- `k53_start_test_session`
- `k53_submit_test`

The inspected functions are SECURITY DEFINER and pin an empty search_path. Administrative authoring/review/publish/import functions check authenticated identity and platform-admin status. Learner-facing session/submission/review functions check authenticated identity and session ownership, with submission locking and an idempotent already-submitted result path.

## Confirmed live-to-branch drift

1. **Question option count**
   - Live `k53_admin_create_question` accepts 2–6 options.
   - Live `k53_admin_update_question` still requires exactly four options with labels A–D.
   - Live `k53_admin_publish_content_version` still rejects any question whose option count is not exactly four.
   - Branch migration `20261216184000_k53_variable_question_option_counts.sql` replaces these fixed-four contracts with 2–6 sequential A–F options and one verified answer key.
   - Disposition: confirmed live drift; the branch correction is pending migration approval/application.

2. **Test-template question count**
   - Live `k53_admin_create_test_template` requires at least one selected question and rejects duplicate IDs, but the inspected body has no 70-question maximum.
   - Live `k53_admin_publish_test_template` checks non-empty membership and approved questions/answer keys, but has no 1–70 boundary.
   - Branch migration `20261216190000_k53_test_template_question_count_range.sql` supplies the 1–70 inclusive create/publish boundary.
   - Disposition: confirmed live drift; branch correction is pending migration approval/application.

3. **Question editing answer-key contract**
   - Live `k53_admin_update_question` accepts the old fixed-four-option payload and updates existing option rows/answer keys.
   - Branch work adds answer-key upsert support for imported drafts and then supersedes earlier fixed-four-option validation in the variable-option migration.
   - Disposition: branch UI/RPC contract must not be released against the older live definition before the matching reviewed migration chain is applied.

## Release blockers unchanged

- Live-only `20261215175029 restrict_platform_owner_bootstrap` source/effect is not recovered from an authoritative artifact.
- Foundation migration effect mapping is substantially corroborated but not fully source-byte reconciled.
- Pending school membership role-escalation and instructor assignment-scope hardening remain unapplied.
- All branch-only school onboarding/import/media/assessment migrations remain unreleased.
- Authentic K53 content still requires source provenance, reuse permission and human-verified answer keys.
- Real-account pilot acceptance remains a later gate.

## Next safe action

Recover the original `restrict_platform_owner_bootstrap` SQL/effect from an authoritative developer checkout, backup, deployment archive or database migration source bundle. Until then, preserve the live migration ledger and do not run `supabase db push` or apply migrations. A read-only function snapshot does not authorize any production change.

## Guardrails

No live database writes, migration pushes/history repairs, Auth changes, Edge Function deployments, preview/production deployments, DNS changes or branch merges occurred in this audit.
