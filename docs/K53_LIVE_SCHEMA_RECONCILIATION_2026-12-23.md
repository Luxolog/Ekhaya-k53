# K53 Live Schema Reconciliation — 2026-12-23

Repo: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live project: `uokpkonbobxsmhfkdxug`
Inspection: read-only Supabase migration ledger, verbose public table catalog, and read-only PostgreSQL catalog query. No live changes.

## Confirmed live state

- `schools`, `school_memberships`, `test_templates.school_id`, `questions.school_id`, and `test_sessions.school_id` exist.
- `content_versions.school_id` is absent from live.
- `public.school_test_learner_assignments` is absent from live (to_regclass returned NULL).
- Live `questions.school_id` and `test_templates.school_id` are nullable.
- Live test templates/questions link to content versions via FKs; existing live content versions have no canonical school-owner column.
- School memberships, status, role constraints and school owner FK are present.
- The live catalog contains current K53 SECURITY DEFINER authoring/admin/status/review/publish RPCs. Their full ACL/policy parity must be checked before applying replacements.
- Read-only grant snapshot shows anon/authenticated have non-DML structural privileges such as TRUNCATE, REFERENCES and TRIGGER on selected public K53 tables; direct authenticated DML grants also appear on some tables. Requires exact object/role/operation review, not blind revocation.
- Live ledger is 17 entries; assignment table and canonical content-version owner are absent.

## Object-level status matrix

| Object/effect | Live | Branch target | Status / risk |
|---|---|---|---|
| `content_versions.school_id` | absent | canonical ownership migration adds nullable school FK and marker backfill | Missing; ownership enforcement blocker |
| `school_test_learner_assignments` | absent | assignment migration creates per-learner school test assignment | Missing; individual assignment path unavailable live |
| Template/content-version owner parity | no canonical version owner field | migration adds preflight mismatch abort | Must preflight against legacy markers and row links |
| Question/version owner parity | question school_id exists; version lacks school_id | canonical migration checks owner consistency including NULL mismatches | Needs data preflight and forward migration |
| Generic test start assignment enforcement | legacy RPC exists | branch replaces with active school/member/assignment checks | Security-sensitive function parity gap |
| Published school content RLS | legacy policies | branch uses canonical owner and assignment predicates, restrictive guards | Policy composition and cross-school checks required |
| School invitations/roles | live school and membership schema exists | branch invitation/member workflows and role limits | Real Auth/email behavior not proven by disposable CI |
| Function grants/table ACLs | broad grants observed | branch security contracts/expected least privilege | Full per-role matrix still required |

## Reconciliation decision

Do not blindly replay the branch's 31 branch-only migrations or apply the candidate live-only migration under a different version. Build a forward-only correction bundle only after:
1. source/effects recovery for live-only migration gaps;
2. complete per-object catalog and dependency comparison;
3. ownership-marker and cross-link preflight using live rows;
4. exact policy/function/grant review;
5. faithful disposable baseline replay plus positive/negative tenant-isolation tests;
6. reviewed rollback and approval plan.

No live DDL/DML, migration ledger edit, Auth/configuration change, or deployment was performed.
