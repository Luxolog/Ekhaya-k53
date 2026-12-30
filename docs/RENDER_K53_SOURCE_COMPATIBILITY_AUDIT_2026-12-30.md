# Render K53 Migration — Source Compatibility Audit

Date: 2026-12-30
Branch: migration/render-postgres-k53-only-20261230
Scope: Ekhaya K53 staging only

## Result

The repository contains a long, incremental Supabase migration history, including migrations for school/learner assignment, tenant isolation, RLS, SECURITY DEFINER RPCs, test-builder question authoring, answer-key selection, private learner image delivery, scoring/submission integrity, and learner activity. The latest test-builder changes are represented by:

- 202612300001_simple_test_builder_question_bank.sql
- 202612300002_builder_correct_answer.sql
- 202612300003_builder_edit_question.sql
- 202612300004_builder_publish_learner_images.sql

This source history is the right schema/effect baseline to audit. It is not yet a safe Render migration bundle.

## Compatibility blockers identified

1. **Supabase Auth coupling** — app identity and access rules use Supabase Auth IDs and helpers such as auth.uid(). Render PostgreSQL alone does not provide the Auth service, email verification, password reset, or session lifecycle.
2. **Supabase Storage coupling** — question and learner images are in a private bucket and depend on signed URL delivery. PostgreSQL migration does not copy the private objects or preserve their authorization model.
3. **RLS / PostgREST behavior** — policies, grants, RPC entrypoints and request JWT context are part of the security model. A plain Render connection from a new backend would bypass these unless the API explicitly reimplements authorization and tenant boundaries.
4. **RPC dependency graph** — app workflows rely on database functions and transaction boundaries for test creation/editing/publishing, assignment, scoring, submissions, and security checks. Porting only tables would break workflow behavior and could weaken security.
5. **Migration drift history** — existing project records have previously shown source/live migration-ledger differences and policy drift. Replaying all source migrations blindly or marking them applied by name is unsafe.
6. **Auth/private data transfer** — identity records, password hashes, membership mappings, and private media require separate handling and verification; they must not be copied into a public/client environment or exposed in chat.
7. **Render free DB expiry** — QA instance is free and expires 2027-01-28; staging verification must be completed with that limit in mind.

## Required order before any app connection

- Produce a disposable Render-compatible schema/effect bundle from reviewed migrations and Supabase catalog evidence.
- Reconcile Supabase-managed schemas/functions and replace them with explicit staging equivalents only where needed.
- Install schema using a write-capable server-side migration runner; verify object counts, constraints, indexes, and function signatures.
- Transfer ordinary K53 data in dependency order, then separately map identities and private media.
- Implement server-side API/auth/storage replacements; never expose Render DB credentials in Vite/client code.
- Run the existing database contract, security-denial, test-builder, school assignment, learner journey, image delivery, scoring, and result tests against Render.
- Keep Supabase available as rollback; staging only until end-to-end parity is proven.

## Status

- Render DB provisioned and reachable for read-only inspection.
- Migration branch and plan exist.
- Bootstrap marker SQL exists but has not been applied.
- No schema installation, data import, Auth transfer, Storage transfer, app API replacement, or deployment has occurred.
- This audit does not authorize production/live changes.
