# Authenticated First-Test-to-Learner QA Runbook

## Purpose
Verify the real application and Supabase persistence across platform admin, school manager, and learner roles. This is a staging/QA run only. Do not run against production or apply migrations.

## Required staging setup
- A QA Supabase project with the branch's required schema/RPCs already applied.
- A configured staging app URL and valid publishable key.
- Three verified, distinct test accounts: platform owner/admin, school owner, and learner.
- One active test school with active owner membership.
- At least 65 approved, complete questions with exactly one private answer key each, and a published content version.
- A test school and learner that contain no real customer data.

Never place credentials, service-role keys, access tokens, learner PII, or private answer keys in this runbook, browser logs, screenshots, or Git commits.

## Admin: create and publish
1. Sign in as platform admin and open **Test Builder**.
2. Enter a human-selected test title, duration and pass mark.
3. Select 65–70 approved questions; confirm selected count is shown and no duplicates appear.
4. Review the selected questions and answer-key validity. The admin preview may show the correct key; learner-facing preview must hide it.
5. Save draft. Verify the saved test appears after reloading the page.
6. Publish the content version first if required, then publish the test.
7. Verify status is **published** after a full page refresh. If publish is blocked, capture the exact UI error and corresponding Supabase RPC error without secrets.

## Admin: assign to school
1. In Saved tests, select the published test and active school.
2. Assign it and verify success message.
3. Reload the app and confirm the assignment still appears.
4. Confirm a second assignment attempt is handled idempotently (no duplicate row).

## School owner: assign to learner
1. Sign in using the school-owner account.
2. Verify only the owner's own school workspace and active learner memberships are visible.
3. Use the existing school test assignment/learner-management interface to assign the published test to the QA learner (if this control is available in the current UI).
4. Verify the learner assignment persists after refresh.
5. If no test-to-learner assignment control exists, mark this checkpoint **BLOCKED**; do not substitute instructor assignment for test assignment.

## Learner: start, answer, resume and submit
1. Sign in as the learner and verify the assigned published test is visible in the learner practice library.
2. Verify an unassigned test is not listed and cannot be started by direct navigation/RPC.
3. Start the assigned test. Confirm a server-backed session is created and the learner sees questions/options but not private answer keys.
4. Answer several questions, refresh or navigate away and return. Verify session state and saved answers recover as designed; document any unsupported resume behavior.
5. Submit once. Verify the server accepts submission, score/result displays and the session is no longer active.
6. Refresh and verify result/history remains present; a repeated submission must not double-consume allowance or create a second result.
7. Verify school dashboard/instructor reporting shows only authorized school learners and the saved result.

## Evidence and outcome
For every checkpoint record: PASS / FAIL / BLOCKED, timestamp, role used, sanitized screenshot or UI message, and relevant request/RPC name. Never attach passwords, JWTs, private answer keys, or real learner data.

A passing QA run requires every checkpoint above to pass on the same QA environment. Unit tests, SQL fixture tests, or a successful Vite build alone do not constitute end-to-end acceptance.
