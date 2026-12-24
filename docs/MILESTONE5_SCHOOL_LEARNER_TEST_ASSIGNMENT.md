# Ekhaya K53 — Milestone 5: School / Learner Test Assignment

**Milestone status: CLOSED — IMPLEMENTATION COMPLETE; STAGING ACCEPTANCE TEST PENDING.**

Scope delivered:
- [x] School operator context is selected through the existing school dashboard and school-scoped builder.
- [x] Operator can choose an existing published school test and one active learner in that school, then assign through the authenticated server RPC.
- [x] Learner school library fetches test IDs from the learner's own assignment rows (school + authenticated learner), not the school's general test list.
- [x] Existing RLS and assignment RPC validate manager authority, active school, active learner membership, test publication, and school/test ownership.
- [x] Generic session-start RPC rejects unassigned school tests; school-scoped test visibility is guarded by assignment, school lifecycle, and active membership.
- [x] Disposable SQL acceptance script checks that an unassigned learner cannot see/read/start a published test; after assignment, the learner sees it and can proceed through the test journey.
- [x] Contract tests cover assignment UI, learner-specific library query, assignment RPC/RLS constraints, and unassigned session-start rejection.
- [x] Full K53 CI push workflow passed on implementation head commit `f2e3cc699be1adab019ad02ca16e0ab933cacbdb`.

Pending staging acceptance only:
- [ ] In authenticated staging, select school + learner and assign a published test.
- [ ] Sign in as that learner and verify the assigned test is visible and openable.
- [ ] Verify a second/unassigned learner cannot see or start that test.
- [ ] User acceptance sign-off.

**No staging deployment, live migration, production deployment, merge, or live data change has been performed.** The assignment migrations remain branch SQL pending live schema/security reconciliation and explicit release approval.

PR: https://github.com/Luxolog/Ekhaya-k53/pull/6
Passing CI: https://github.com/Luxolog/Ekhaya-k53/actions/runs/51541895882

Files:
- UI assignment: `src/SchoolTestBuilder.jsx`
- Learner assigned-test library: `src/LearnerPortal.jsx`
- Assignment/RLS migrations: `supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql`, `supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql`
- SQL end-to-end acceptance: `supabase/tests/k53_first_school_first_student_test_acceptance.sql`
- Contract tests: `tests/k53-milestone5-school-learner-assignment.test.js`
