# K53 Multi-School Pilot Readiness — Enforcement Gap Audit

Audit date: 2026-12-22  
Repository: `Luxolog/Ekhaya-k53`  
Branch: `feature/first-school-first-student-test-20261219`  
Audited commit: `f9cf4ccc6696559827670bce380572cf1dce4e6c`  
Status: source review only; no live database changes, deployment, PR merge, or paid plan upgrade.

## Verified automated acceptance

- CI run #827 passed the five configured jobs, including the disposable browser → PostgREST → PostgreSQL learner assessment journey.
- The journey verifies server-side saved result and one entitlement debit in the isolated fixture.
- School lifecycle regression coverage now rejects test access when school or learner membership is no longer active.
- Existing invitation implementation enforces active-school status, manager authorization, verified account, exact invited-email binding, token expiry and single-use acceptance.

## Requirements not verified in source

The following requirements were not located in the reviewed implementation and must not be reported as complete:

1. Enforced maximum of one school owner and two instructors, with any additional staff handled as a paid entitlement.
2. One active device/session per account, including server-side revocation or rejection of a second device.
3. School-configured weekly study allocation and daily limit, midnight reset, configurable start/end dates, and hard maximum of three hours/day.
4. Automatic learner readiness status after test three, with green/amber/red criteria grounded in the agreed scoring policy.

## Next implementation sequence

1. Define enforcement semantics and edge cases (owner/instructor caps, paid extra-member entitlement, device replacement/logout behavior, time-zone/reset rules, and readiness thresholds) in a reviewable spec.
2. Implement enforcement at trusted server/database boundaries; client-only checks are insufficient for authorization, device/session controls or study limits.
3. Add disposable PostgreSQL contract tests for cap bypass, concurrent invitation/role changes, tenant isolation, session/device replacement, time-window boundaries and readiness transitions.
4. Add UI feedback and admin workflows only after server-side rules are established.
5. Run CI, review the branch diff and test evidence; keep PR #5 open and unmerged pending owner review.
6. Separately resolve live migration drift and real Auth/email/content approval before declaring pilot-ready.

## Safety / exclusions

- This document records source-audit findings; it does not change schema or runtime behavior.
- Do not apply migrations to the live Supabase project, deploy Edge Functions or app, merge PR #5, or incur Supabase plan costs without the required explicit approval.
- CI fixtures use synthetic data and are not approved official K53 question content.
- The successful CI run does not establish live Auth/email delivery or real-school readiness.
