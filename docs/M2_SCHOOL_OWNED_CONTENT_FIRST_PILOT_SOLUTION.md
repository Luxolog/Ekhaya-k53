# M2 Solution: School-owned K53 question banks and first pilot test

Branch: foundation/supabase-central-k53
Goal: deliver one real school-specific authored test, learner attempt, and dashboard result without weakening tenant security or deploying without approval.

## Verified current gap
- SchoolDashboard.jsx explicitly tells school managers that Ekhaya centrally authors all questions and tests.
- ContentManager.jsx uses platform-admin question creation RPCs and shared content versions/categories.
- TestTemplateManager.jsx uses platform-admin test-template RPCs and selects approved shared questions.
- LearnerPortal.jsx already filters published tests assigned through school_test_templates and starts a school-scoped session.
- Thus the learner/session/results foundation exists; school-owned content authoring and school test assembly are the missing link.

## Recommended implementation (do not patch live DB until migration is validated)
1. Extend content ownership model consistently. Questions and test_templates need school_id; content_versions/categories must either support tenant ownership or use a safe school-specific namespace. Do not let school content enter the central/public bank by default.
2. Use authenticated, SECURITY DEFINER RPCs for school-manager question creation/editing, question option management, image metadata, review/publish, test creation and publishing. Each RPC must verify auth.uid(), active school membership and role, active school status, and that every referenced question/version belongs to that school. Avoid client-side trust and avoid relying on RLS alone for multi-table writes.
3. School dashboard gains a “My school content” section. Manual form: question text/code, 2–6 answer choices, correct-answer checkbox, optional image upload, draft/save. School owner/admin can review and publish their own content. Keep central platform content separate.
4. School test builder filters exclusively by current school_id and lets manager choose their own approved questions, title/code, duration and pass mark. Publishing creates school_test_templates assignment for that school. No global templates appear in a school workspace.
5. LearnerPortal must only list tests assigned to their active school membership and ensure session school_id/test school_id match. Keep answer keys private; scoring remains server-side.
6. Dashboard reads school-scoped sessions/submissions, displays learners, test activity, score, pass/fail and attempts. Add RLS/RPC and negative cross-school tests.
7. Verify using disposable PostgreSQL/browser tests: school A creates question/test; school A learner can take it and result appears; school B cannot read/edit/use A's content or sessions; platform admin retains central management. Run npm test/build and CI.
8. Apply migration only after reviewing existing policies/functions and live-only migration history. No Vercel preview or production deploy unless user explicitly says APPROVE.

## Immediate implementation order
A. Inspect all related table constraints, RLS policies, admin RPCs, school_test_templates assignment RPCs and live migration ledger.
B. Write a single coherent tenant-content migration and school content manager UI using authenticated RPCs.
C. Wire school dashboard/test builder and learner assignment.
D. Add isolation tests, build, commit, report exact checks.
E. Apply live migration / run first authenticated pilot only after readiness and explicit production approval where required.

## Acceptance criteria
- School owner/admin manually creates questions and checks correct answer; optional image upload supported.
- Content belongs to exactly one school and cannot leak into central or other-school bank.
- School manager assembles/publishes own test from own approved questions.
- Assigned learner can take test, server calculates result, school dashboard displays score and outcome.
- Security tests prove cross-school denial; no fake learner/results or bypassed admin.
