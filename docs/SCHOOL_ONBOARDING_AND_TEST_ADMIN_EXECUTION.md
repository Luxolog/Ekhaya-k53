# Ekhaya K53 — School Onboarding and Test Administration Execution Slice

**Date:** 2026-12-19  
**Repository:** Luxolog/Ekhaya-k53  
**Base branch:** foundation/supabase-central-k53  
**Execution branch:** work/school-onboarding-and-test-admin-20261219  
**Database:** Existing Ekhaya K53 Supabase project only; no live changes authorized by this plan  
**Priority:** School onboarding and central test administration first; learner portal completion second

## Decision

Proceed with a staged release path. Do not start a separate application, fork Coki, migrate K53 into Ekhaya Hub, or discard existing staging/data.

## Phase 1 — School administration and centrally managed tests (target: 3–5 focused working days)

### Deliverable
Platform owner can onboard/configure driving schools, maintain a reviewed question bank, create and publish practice tests, assign tests to schools, and confirm school-level access is tenant-scoped. Student self-service portal is not a launch dependency for this first phase.

### Work sequence
1. **Baseline and safe test environment**
   - Inspect current app routes, role gates, Supabase migrations and CI acceptance tests on this branch.
   - Reconcile repository migrations against the live migration history and schema object-by-object.
   - Preserve live records and staging. No blanket migration push, destructive reset, or live DDL without separate explicit approval.
   - Confirm a safe test environment and synthetic school/users.

2. **Platform-owner school management**
   - Verify the existing admin school list/create/edit/activate/suspend flows.
   - Confirm school profile, logo/brand settings and status persistence.
   - Confirm duplicate school handling and clear pending/active/suspended states.
   - Add/fix missing admin UI only after inspecting existing routes and data model.

3. **Question bank and content controls**
   - Verify question creation/editing, category and content-version assignment, draft/review/approved/published lifecycle, answer-key privacy and media handling.
   - Add or repair CSV/PDF intake only where it safely preserves source/page provenance and flags imported items as drafts.
   - Do not invent questions, answer keys, explanations or road-sign artwork.
   - Use only rights-cleared source material; manually review every question and answer before publication.
   - Keep previously flagged editorial questions Q55, Q63, Q85 and Q106 on hold until independently resolved.

4. **Test authoring and school assignment**
   - Verify template creation from approved questions, timing, scoring, pass criteria, publishing and version snapshots.
   - Confirm centrally published tests can be assigned to a school and appear only in that school's permitted library.
   - Ensure a school cannot modify central answer keys or publish unreviewed content.
   - Test timed session creation, expiry, server-side scoring, idempotent submission and post-submit answer review.

5. **Security and acceptance**
   - Validate school membership, role boundaries, active/suspended status, admin-only actions and tenant isolation using at least two synthetic schools.
   - Verify school A cannot enumerate, view, update or score school B's learner records, sessions, assignments or results.
   - Re-run build, unit/contract, PostgreSQL migration, browser-to-PostgREST-to-PostgreSQL learner journey, E2E and security scan workflows.
   - Capture commit SHA, workflow URLs, test evidence, remaining blockers and release recommendation.

### Phase 1 acceptance
- Platform admin can create/manage school workspaces without manual database edits.
- Admin can manage reviewed questions and publish a valid test.
- Test assignment is school-scoped and test sessions/results are tenant-bound.
- No private answer key leaks before submission.
- Cross-school access tests pass.
- Changes remain branch/test-environment only until separately approved for release.

## Phase 2 — Learner portal completion (target: additional 4–7 focused working days)

- Complete learner registration, email verification/resend, login/logout and password reset with real email delivery verified.
- Finish learner dashboard, school-specific test library, profile, test history, result review and progress summaries.
- Verify school learner invitations/enrolment, existing role preservation and account recovery.
- Confirm student data access is restricted to their own records and permitted school staff/instructors.
- Test mobile, tablet and desktop layouts; complete accessibility and error/loading/empty states.
- Run end-to-end tests with synthetic accounts, then document launch readiness.

## Estimated timeframe

- **School management and test administration without student portal:** 3–5 focused working days, subject to safe migration reconciliation, content review and test-environment availability.
- **Student portal and complete learner journey:** an additional 4–7 focused working days.
- **Combined branch/test readiness:** approximately 7–12 focused working days.
- These are engineering estimates, not guaranteed delivery dates. Live migration approval, verified question content, email provider configuration or unexpected defects can extend the schedule.

## Release blockers and safety rules

- Existing audit documented incomplete migration reconciliation, live-vs-branch role/RLS differences, unverified content and untested real email delivery.
- Do not run `supabase db push`, apply pending migrations, seed live questions, deploy Edge Functions, configure production domains or deploy application code without separate explicit approval for the exact action.
- Branch implementation or green CI is not proof that Supabase live schema/functions or hosted application have changed.
- No test content may be represented as official exam content unless the current specification and pass rules are verified against an authoritative source.
- Update the canonical master milestone checklist with evidence when each milestone is accepted; do not mark milestones complete from code commits alone.

## Immediate next engineering action

Inspect the current app file tree and admin routes, identify the smallest missing school-management/test-authoring workflow, and implement it on this execution branch with regression tests. Resolve migration/security blockers as a separate controlled workstream before any live environment write.
