# Ekhaya K53 — Milestone 5: School / Learner Test Assignment

**Status: IMPLEMENTED IN DEVELOPMENT — AUTOMATED AND STAGING ACCEPTANCE PENDING.**

Scope:
- [x] School operator context is selected through the existing school dashboard and school-scoped builder.
- [x] Operator can choose an existing published school test and one active learner in that school, then assign through the authenticated server RPC.
- [x] Learner school library now fetches test IDs from the learner's own assignment rows (school + authenticated learner), not the school's general test list.
- [x] Existing RLS and assignment RPC validate manager authority, active school, active learner membership, test publication, and school/test ownership.
- [x] Generic session-start RPC rejects unassigned school tests; school-scoped test visibility is guarded by assignment, school lifecycle, and active membership.
- [x] Disposable SQL acceptance script checks that unassigned learner cannot see/read/start a published test; after assignment, the learner sees it and can proceed through the test journey.
- [x] Contract tests cover assignment UI, learner-specific library query, assignment RPC/RLS constraints, and unassigned session-start rejection.

Remaining verification:
- [ ] CI run passes on this Milestone 5 branch.
- [ ] Authenticated staging school-owner flow: select school, select learner, assign a published test.
- [ ] Sign in as that learner and verify assigned test is visible/openable.
- [ ] Verify a second/unassigned learner cannot see or start that test.
- [ ] User acceptance.

**No staging deployment, live migration, production deployment, merge, or live data change has been performed.** The assignment migrations are branch SQL only pending the existing live schema/security reconciliation and explicit release approval.

Files:
- UI assignment: `src/SchoolTestBuilder.jsx`
- Learner assigned-test library: `src/LearnerPortal.jsx`
- Assignment/RLS migrations: `supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql`, `supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql`
- SQL end-to-end acceptance: `supabase/tests/k53_first_school_first_student_test_acceptance.sql`
- Contract tests: `tests/k53-milestone5-school-learner-assignment.test.js`
