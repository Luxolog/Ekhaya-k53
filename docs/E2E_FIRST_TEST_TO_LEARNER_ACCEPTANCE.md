# Ekhaya K53 — First Test to Learner End-to-End Acceptance Workflow

**Purpose:** Rebuild and verify one complete assessment journey in development before considering any release.
**Target branch:** `qa/e2e-first-test-to-learner-20261229`
**Production/live:** Out of scope. No live deployment or production database changes.

## Release gate

A workflow is not "working" until every stage below is demonstrated in the application and persisted state is confirmed. A page rendering or database row existing alone is not a pass. Record PASS/FAIL, evidence, and any defect for each stage. Stop at the first blocker, fix it, then rerun from the beginning.

## Acceptance journey

1. **Admin authentication**
   - Sign in as platform administrator.
   - Verify admin-only authoring and test-management controls are visible.
   - Verify a learner/school user cannot access admin authoring APIs or screens.

2. **Create and save question-bank content**
   - Create a category and an editable draft content version.
   - Add one multiple-choice question with prompt, 3–4 options, exactly one correct answer, and optional image.
   - Save; receive a stable question ID and success confirmation.
   - Reload the page and verify question, category, options, answer key, and media persist.
   - Edit and save; reload and verify updated content persists.
   - Confirm correct answer remains private to admin/scoring, not exposed to learner question payloads.

3. **Build the first practice test**
   - Create a test with a user-entered title, duration and pass mark.
   - Select approved questions from the bank; reject drafts, duplicate question IDs, and tests over 70 questions.
   - Save the test and its ordered question links atomically or report a clear recoverable error.
   - Reload test library and verify title, settings, question count, and order.
   - Preview test as admin; verify every question and option renders correctly and no answer key is revealed.
   - Publish/activate only after validation; test remains unavailable to learners before publish/assignment.

4. **Assign to a school**
   - Select an active school and assign the published test.
   - Verify assignment persists after refresh and appears only in the selected school's learner library.
   - Verify another school and an unassigned individual learner cannot see or start this school-only test.

5. **Learner registration and access**
   - Register/sign in with a separate learner account.
   - Verify learner profile and active school membership are established correctly.
   - Verify learner sees the assigned test and correct school identity.
   - Verify learner cannot access admin, question-bank editing, answer keys, or another school's records.

6. **Start and take test**
   - Start the assigned test; backend creates a valid session and returns the ordered question set.
   - Confirm timer/duration, question navigation, option selection, and answer saving work.
   - Refresh/reopen or navigate away as supported; confirm draft answers/session state recover without duplicate sessions.
   - Confirm learner payload contains no correct-answer flags or private answer keys.

7. **Submit, score and review**
   - Submit once; backend scores using private answer keys and records completion.
   - Confirm score, pass/fail, elapsed time, and result review match the known answer set.
   - Repeat submission; verify idempotency (no double scoring, no double credit consumption, no duplicate result).
   - Confirm completed attempt appears in learner history and school/platform reporting with correct tenant scope.

8. **Failure and security checks**
   - Test empty test, missing answer, expired timer, network/API error, duplicate submit, and unauthorized school access.
   - Errors must be understandable and recoverable; no silent data loss or false success.
   - Verify RLS/RPC authorization and tenant isolation with distinct admin, school and learner accounts.

## Test data / cleanup

- Use clearly marked QA category, content version, question, test, school assignment and learner account in development only.
- Never reuse or overwrite customer/production records.
- Document cleanup IDs and remove test fixtures only after evidence is captured and cleanup is approved for the development environment.

## Evidence required

- Screenshots or short screen recording for each UI stage.
- Request/result or database evidence for saved question, test, assignment, session and submission.
- Browser console/network error details for failures.
- Build/test output and a final PASS/FAIL checklist.
- No deployment is part of this acceptance run.
