# Ekhaya K53 — Milestone 4 Assessment Builder Acceptance

This acceptance slice covers the requested administrator workflow for assembling and publishing a learner-facing test. It does not replace the master plan's multi-tenant M4 scope; this is the test-authoring/publishing milestone slice requested for current execution.

## Workflow and acceptance

- [x] Select only approved questions within the selected content version and category.
- [x] Configure test code/title, duration (1–240 minutes), pass percentage, and total marks (1–1,000).
- [x] Save test as draft with the chosen question sequence persisted as display order.
- [x] Reorder selected questions before saving.
- [x] Preview learner-facing title, description, duration, question order, media, and total marks; hide answer keys in preview.
- [x] Validate question count (1–70), duplicate selection, approved status, content version, required fields, marks/time ranges, and media metadata/accessibility text before draft creation.
- [x] Learner library fetches configured test total marks.
- [x] Publish through the existing server-side admin RPC; server gate requires published content version, approved questions and exactly one verified correct answer per question.
- [ ] Apply the new total-marks migration to an approved isolated test database.
- [ ] Run authenticated admin workflow: create draft, refresh, confirm order/marks, preview and publish.
- [ ] Verify published test appears in learner library and media loads correctly in the learner's actual test.
- [ ] User acceptance of staging workflow.

## Implementation evidence

- UI: `src/TestTemplateManager.jsx`
- Learner test library field: `src/LearnerPortal.jsx`
- Migration: `supabase/migrations/20261224120000_k53_milestone4_test_marks.sql`
- Contract test: `tests/k53-milestone4-test-builder.test.js`

**Status:** Implemented in development branch; automated CI and authenticated staging acceptance remain to be run. No migration applied and no deployment performed.
