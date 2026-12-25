# Ekhaya K53 — Milestone 6: Assessment Attempt, Submission, Scoring & Instructor Results

**Status: IMPLEMENTED IN DEVELOPMENT — AUTOMATED CI ACCEPTANCE PENDING; AUTHENTICATED STAGING TEST PENDING.**

## Required journey
- [x] M5 assignment-gated learner library is the entry point: a learner can start/resume only a test assigned to their active school membership.
- [x] Learner test UI loads ordered question content, options, question media and option media from the secured content tables; image media is signed from the private `k53-content` bucket and rendered with the question/option.
- [x] Start/resume session is server-controlled with an expiry; learner answer state is recovered from persisted drafts after refresh.
- [x] Learner selects answers and saves them through the protected answer-draft RPC; the UI requires all questions to be answered before final submission.
- [x] Submit sends the session ID and answer payload to server RPC `k53_submit_test`; server validates session/test ownership and calculates correctness, marks, percentage and pass/fail using protected answer keys.
- [x] Server persists the result in `test_submissions`; client then fetches the permitted review via `k53_get_test_review`. The learner's history displays saved results.
- [x] School dashboard loads results scoped to active school learners and school-stamped sessions, displaying score, correct answers, pass/fail and activity.
- [x] Instructor workspace restricts to learners assigned to that instructor in the school, shows completed tests, latest score, average/readiness and recent performance rows.
- [x] Test session and submission school scope is preserved for tenant isolation; the scoring key is not exposed to learner queries.

## Pending verification only
- [ ] Automated M6 contract and full CI pass on this branch.
- [ ] Authenticated staging learner starts an M5-assigned test, answers normal and image-based questions, refreshes/reloads drafts, and submits.
- [ ] Verify saved submission and server-calculated score/result from learner history.
- [ ] Sign in as school owner/instructor and verify learner performance appears only within that school/instructor scope.
- [ ] User acceptance.

**No staging deployment, live migration, production deployment, merge, or live data change has been performed.** Any staging acceptance requires the existing staging environment and test accounts. This closeout does not represent staging acceptance as passed.

## Implementation references
- Learner test attempt, media display, drafts, submit/result/history: `src/LearnerPortal.jsx`
- School performance dashboard: `src/SchoolDashboard.jsx`
- Instructor-only performance workspace: `src/InstructorWorkspace.jsx`
- M5 assignment and access boundary: `src/SchoolTestBuilder.jsx`, assignment migrations
- Full pilot acceptance SQL: `supabase/tests/k53_first_school_first_student_test_acceptance.sql`
- M6 contract: `tests/k53-milestone6-assessment-submit-results.test.js`
