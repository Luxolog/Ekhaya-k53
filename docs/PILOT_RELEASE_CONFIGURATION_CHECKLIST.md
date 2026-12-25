# Ekhaya K53 — Pilot Release Configuration Checklist

This checklist is preparation only. It does not authorise a deployment, migration or school activation.

## Supabase
- [ ] Reconcile the live 17-entry migration ledger against 45 branch migration files (31 branch-only, 2 live-only, and 1 same-version naming mismatch); perform object-level effect comparison before any migration.
- [ ] Recover authoritative source/effects for live-only `20261215175029_restrict_platform_owner_bootstrap` and `20261219183232_k53_school_scoped_content_and_school_status_rpc`; do not guess or replace with no-op.
- [ ] Resolve `20261215175005_k53_policy_hardening` vs live `20261215175005_k53_rls_policy_lint_cleanup` by verified effect comparison.
- [ ] Confirm live absence of `public.school_test_learner_assignments` and assignment RPCs, and reconcile policy predicates, function bodies, grants and indexes as a whole—not table-only.
- [ ] Review all pending migrations and their order.
- [ ] Obtain explicit approval before applying migrations.
- [ ] Verify RLS and grants after migrations.
- [ ] Enable leaked-password protection after owner review.
- [ ] Confirm storage buckets and policies.

## Automated branch acceptance evidence (2026-12-23)\n- [x] CI run 1023 (`51254714012`) passed: migration replay/database contracts, disposable browser → PostgREST → PostgreSQL learner flow, one saved result/entitlement debit, public practice browser E2E, learner browser E2E, Edge Function typecheck, unit tests and build.\n- [ ] Keep live Supabase/Auth/email/content readiness separate; this CI uses synthetic fixtures and does not prove live parity or official K53 content.\n\n## Edge Functions
- [ ] Confirm `K53_ALLOWED_ORIGINS` contains the exact approved app origins.
- [ ] Confirm `OPENAI_API_KEY` is configured server-side.
- [ ] Confirm `RESEND_API_KEY` is configured server-side for invitation and school email delivery.
- [ ] Verify the Resend sender domain and confirm `K53_PLATFORM_FROM_EMAIL` (default `support@ekhayatech.co.za`) is an approved sender.
- [ ] Review deployed AI draft function CORS; deployed version still differs from hardened branch source.
- [ ] Obtain explicit approval before deploying any function.
- [ ] Test each function using authorised test accounts.

## Content
- [ ] Obtain authorised K53 source material.
- [ ] Record source document and page references.
- [ ] Verify every answer key against source evidence.
- [ ] Review all AI/imported drafts manually.
- [ ] Approve content version.
- [ ] Create and publish a practice test only after validation.

## Pilot
- [ ] Select pilot school and owner.
- [ ] Obtain approval to activate school.
- [ ] Create separate admin, instructor and learner accounts.
- [ ] Assign learners to instructors.
- [ ] Assign verified practice tests.
- [ ] Complete `PILOT_E2E_TEST_MATRIX.md`.
- [ ] Record unresolved defects and rollback plan.
- [ ] Obtain explicit approval before preview or production deployment.
