# Ekhaya K53 — Pilot Release Configuration Checklist

This checklist is preparation only. It does not authorise a deployment, migration or school activation.

## Supabase
- [ ] Reconcile 16 applied migration versions with repository migration history.
- [ ] Review all pending migrations and their order.
- [ ] Obtain explicit approval before applying migrations.
- [ ] Verify RLS and grants after migrations.
- [ ] Enable leaked-password protection after owner review.
- [ ] Confirm storage buckets and policies.

## Edge Functions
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
