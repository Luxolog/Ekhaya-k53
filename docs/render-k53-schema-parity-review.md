# Ekhaya K53 — Render QA schema parity review

**Review date:** 2026-12-31  
**Target:** Render PostgreSQL 17 QA only  
**Current branch:** `migration/render-postgres-k53-only-20261230`  
**Current status:** NOT READY for schema apply or app cutover

## Verified checkpoint

- CI commit `12264290db2e7861abe78942e2ef9f11258924ab` (`Verify import answer-key gating and source regeneration instructions`) completed successfully on 2026-12-31. K53 CI and Ekhaya Security Scanning both reported success.
- Render QA database was queried read-only. No non-system tables were present; schema remains empty.
- Supabase remains the active application backend and rollback. No migration or production/live deployment was performed in this review.

## Render migration bundle observed

The draft Render SQL bundle has 11 numbered migration areas:
1. Builder domain schema
2. Identity and school sessions
3. Learner assignments
4. Learner attempts
5. Attempt answer integrity
6. Published test and assignment history lock
7. School content scope and categories
8. Immutable test release snapshots
9. Assignment/attempt release binding
10. Attempt submission scoring lock
11. Immutable learner result history

These are important foundations, but the presence of these SQL files is not proof of complete Supabase parity.

## Supabase feature families requiring explicit parity mapping

The current Supabase migration history includes substantial capabilities beyond the 11 Render draft areas. Before apply, each item below needs a source migration → Render schema/API implementation → automated verification mapping:

- **Platform and access control:** platform foundation, policy hardening, protected answer keys, admin grants, school membership roles, role elevation hardening, tenant isolation, domain/table grants, owner/instructor visibility, and equivalent authorization enforcement without Supabase RLS.
- **School identity and onboarding:** school email identity, invitation creation/search, exact-email binding, token hash privacy, atomic invitation acceptance, school status, white label/domain settings, and school role/seat limits.
- **Question bank and authoring:** admin content/question editing RPCs, answer-key read/update controls, category/status indexes, paginated/fast-path/summary question bank queries, imported question drafts, source/import history, quality gates, provenance, editable saved questions, and publish count/range validation.
- **Question/media storage:** question and option images, captions, display dimensions, storage cleanup queue, byte/metadata validation, secure object paths, upload/download authorization, and media transfer/URL strategy. Render SQL alone does not establish a replacement for Supabase Storage.
- **Test lifecycle and assignments:** independent test library, templates, school-scoped and individual assignments, central test assignment, assignment policy, publish/release snapshots, school-owned content, and learner start/session behavior.
- **Learner experience and session integrity:** saved answer drafts, recovery after interruption, structured expiry results, one-answer-per-question validation, immediate feedback rules, study-time enforcement, single-device/session lease guards, login activity, and attempt history.
- **Scoring and reporting:** answer-key secrecy, trusted scoring, immutable result history, marks, expiry handling, learner results, school/instructor/owner reports, and durable audit trail.
- **Import pipeline:** document/PDF/CSV parsing and review, image import, source/page provenance, answer-key verification/gating, regeneration instructions, and batch failure/quality reporting.

## Blockers / exit criteria

1. Complete the parity matrix against **every** Supabase migration and app contract, not a partial sample.
2. Decide and document the target authentication/session model and school invitation lifecycle; the staging app currently uses Supabase client/auth contracts.
3. Specify the PostgreSQL API boundary (server/API or equivalent). Do not assume direct browser access is secure merely because SQL tables exist.
4. Define and test authorization equivalents for each Supabase RLS policy and privileged RPC.
5. Define storage migration, object ownership, image delivery, and secure upload contracts.
6. Add parity tests that compare required tables, columns, indexes, constraints, triggers, functions, grants, and policy/API behavior.
7. Run the complete SQL bundle against a disposable PostgreSQL instance, then run contract tests. Use Render QA dry-run and verified controlled apply only after all gates pass.
8. Validate end-to-end in QA: create/name test → add/edit bank questions and images → correct answer → preview/audit → publish → assign to school → add learner → learner login → attempt/submit → score/result/history and school progress verification.

## Decision

**Do not apply the current Render schema bundle yet.** The database is empty and safe, but feature parity, Supabase Auth replacement, authorization equivalence, storage handling, and the full school-to-learner workflow remain unverified. Keep Supabase untouched as rollback.