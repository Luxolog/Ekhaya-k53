# K53 Canonical School Ownership Migration Review — 2026-12-23

Repo: `Luxolog/Ekhaya-k53`
Branch/PR head reviewed: `4a95fb45c3826184e595f639d474aab840a9b5fe` (PR #5, open/unmerged)
Source: `supabase/migrations/20261223100000_k53_canonical_school_content_ownership.sql`
Scope: source-level migration review only. No live writes, deployment, merge, or migration execution.

## Positive correction

The canonical ownership migration introduces `content_versions.school_id` as the real tenant key and states that `notes` is descriptive metadata, not an authorization boundary. It:
- adds a nullable school FK to content versions;
- detects malformed and orphaned school ownership markers before backfill;
- backfills legacy marker values into the new column;
- checks that non-null question school ownership matches its content version;
- replaces notes-derived published-content policies with school_id/assignment predicates;
- reasserts school-authoring RPCs and a trigger that derives session school scope from the selected published template.

This is an improvement over the earlier migrations whose RLS decisions depended on parsing `content_versions.notes`.

## Remaining migration preflight gaps (review findings)

1. **Marker/canonical-column disagreement is not rejected.** The preflight validates malformed/orphaned markers and question/version ownership, but does not detect a valid notes marker naming School A while an already-populated `content_versions.school_id` names School B. Backfill only updates rows where `school_id IS NULL`; such conflicting rows remain ambiguous. Add a preflight that compares parsed marker owner with existing non-null canonical owner and aborts on disagreement, or explicitly document a reviewed reconciliation rule.

2. **Template/version ownership consistency needs explicit preflight.** The migration's later RPCs expect school templates to reference versions owned by the same school. Before policy/function replacement, check all existing `test_templates` rows for `school_id` vs `content_versions.school_id` agreement, including NULL/central combinations and published rows. Do not silently reassign historical templates.

3. **Assignment and template tenant-key consistency needs preflight.** Verify every assignment's school matches its referenced template's school, and its learner has the expected active learner membership; report orphaned/inconsistent rows before relying on assignment RLS or the test-start RPC.

4. **Question ownership is checked only for non-null question.school_id.** A school-owned content version with a question whose `school_id IS NULL` is not caught by the current mismatch check. The school-authoring RPC creates both consistently, but legacy/manual rows could violate that invariant. Add a bidirectional consistency query: school version requires same-school question; central version requires central question (unless a documented exception exists).

5. **Trigger and function replacement need an end-to-end disposable replay.** The session trigger derives school_id from a published template; verify behavior with central templates, school templates, missing/unpublished templates, caller-supplied school_id, and existing session policies. Ensure all insert paths and test-start RPCs behave consistently.

## Required tests

- Baseline with marker-only legacy school versions, canonical-only versions, both matching, both conflicting, malformed marker, orphaned marker.
- Template school/version owner matching and mismatching, central/school cross-link cases.
- Question school/version owner matrix including NULL-on-one-side cases.
- Assignment school/template/member mismatches and inactive/suspended cases.
- Direct PostgREST SELECT for versions, templates, questions, options and media as central learner, assigned learner, unassigned learner, another school learner, owner/admin.
- Session insertion through generic and school RPCs; assert school_id always derives from template and no cross-school access.
- Confirm central published content remains accessible while school content remains assignment/manager scoped.
- Replay all migrations in order against a disposable baseline approximating live catalog/policies, not an empty-only schema.

## Decision

This source review identifies concrete preflight checks to add before a reviewed reconciliation bundle. It does not establish live readiness. Live schema/policy/grant drift, historical migration source recovery, Auth/email invitation acceptance, reliable K53 question content and staging pilot validation remain separate gates. No live change was made.

## Branch follow-up and read-only live snapshot

A follow-up branch edit in commit `77f3d942fd2338d804460b5ba2604eae8d8d197f` adds abort-on-conflict checks for legacy marker vs canonical owner and expands ownership consistency to NULL mismatches, template/version links, assignment/template links, and assignment learner membership.

Read-only live Supabase snapshot on 2026-12-23 confirms:
- `content_versions.school_id` is not present yet in live; live ownership is still represented by legacy `notes` markers.
- `school_test_learner_assignments` is absent live, so assignment consistency cannot be queried against live until the reviewed schema reconciliation is staged.
- Current live rows show 0 question-to-marker and 0 template-to-marker mismatches under the legacy marker convention. This is a limited snapshot; it does not validate branch-only canonical columns, assignment schema, future migration execution, RLS, or live Auth.

The new branch commit's CI was not yet visible at the time of this report update. Do not treat source edits or this read-only count as migration acceptance.
