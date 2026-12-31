# K53 Migration Object Reconciliation Matrix

**Repository:** Luxolog/Ekhaya-k53  
**Branch:** feature/first-school-first-student-test-20261219  
**Date:** 2026-12-20  
**Purpose:** Turn the known migration ledger drift into an auditable object/effect inventory and define what evidence is needed before preparing a production reconciliation bundle.  
**Execution status:** Planning/documentation only. No live writes, migration execution, ledger edits, merge, or deployment.

## Important interpretation

Migration ledger presence/absence is not proof that a migration's effects are present/absent. Every effect must be compared against live catalog state and the intended application behavior. This matrix is deliberately marked incomplete where the source or catalog evidence is insufficient.

## Effect inventory

| Area / candidate effect | Branch source or evidence | Live observation in prior read-only audit | Classification | Evidence needed / next test |
|---|---|---|---|---|
| Learner-specific school test assignment table | `20261219190000_k53_school_individual_test_assignments.sql` | `public.school_test_learner_assignments` absent | Missing | Verify exact columns/types, FK targets/on-delete rules, uniqueness, indexes, RLS enabled/forced status, grants, and existing learner/membership/template key semantics |
| Assignment create/delete/read RPCs and policies | Same assignment migration | Candidate branch RPCs absent from live | Missing | Compare full signatures, SECURITY DEFINER/INVOKER, owner, search_path, EXECUTE ACL, authorization predicates, error behavior, transaction boundaries |
| Generic test-start assignment gate | Assignment migration plus acceptance test | Captured live `k53_start_test_session(uuid)` does not enforce assignment for school tests | Divergent / security-sensitive | Compare full live and branch function bodies; test assigned, unassigned, wrong-school, inactive learner, unpublished test, missing linked content, duplicate/retry and concurrency cases |
| School content version scope | `20261219191000_k53_school_content_individual_assignment_rls.sql` | Captured live content policies do not include branch assignment/version restrictions | Divergent | Inspect every permissive/restrictive policy on versions, templates, questions, options, media; test school-scoped and shared records, NULL school IDs, linked child rows and direct API reads |
| Question/options/media visibility | Same content RLS migration | Broad published-content predicates observed; full relationship-level effects not established | Unknown / likely divergent | Map question → option/media/template/version FKs; test direct access to child rows when parent is assigned/unassigned and shared/school scoped |
| School membership role escalation | Branch policy hardening and security contract | Live update policy lacks explicit branch self-role/owner protections in captured predicate | Divergent | Capture complete USING and WITH CHECK expressions plus column-level/table grants; test owner, instructor, learner, self-change, owner-target and cross-tenant attempts |
| Instructor session/result scope | Branch candidate policies and security review | Live session/submission SELECT policies observed as school-wide for instructors | Divergent | Inventory all session, answer, submission, result and report policies; evaluate combined permissive/restrictive policies; test assigned and unassigned learners across schools |
| Table-level API privileges | Security-preparation docs | Broad anon/authenticated grants (TRUNCATE, TRIGGER, REFERENCES and some DML/SELECT) noted | Requires review; exact per-object scope incomplete | Export exact grants by table/sequence/column and role; identify required PostgREST/client/RPC paths; produce operation matrix before proposing any revoke |
| Function EXECUTE ACLs | Branch policy hardening and live helper/RPC review | Exact full inventory not included in summary evidence | Unknown | List all exposed functions, owners, SECURITY DEFINER flags, search_path, PUBLIC/anon/authenticated/service_role execute privileges; test invocation boundaries |
| Platform-owner bootstrap protections | Live-only `20261215175029_restrict_platform_owner_bootstrap` | Source absent from repository/history search; current catalog state cannot establish historical intent | Unknown / hard blocker | Recover exact SQL or approve reviewed desired-state specification with provenance; compare affected roles, tables, triggers, policies and bootstrap pathways |
| School-scoped content/status RPCs | Live-only `20261219183232_k53_school_scoped_content_and_school_status_rpc` | Exact source/effects not recovered | Unknown / hard blocker | Recover source or inspect all live functions/policies and produce an equivalence review; do not assume branch replacement is equivalent |
| Policy lint/cleanup version | Live ledger `20261215175005_k53_rls_policy_lint_cleanup`; branch `20261215175005_k53_policy_hardening` | Exact full effects not established | Unknown / version conflict | Recover live migration artifact; compare every policy and function ACL change; preserve original migration identity and create a separate forward correction if needed |
| Branch-only migrations overall | Branch has 45 files; live ledger 17 records | Object-level effect coverage incomplete | Mixed / unknown | For each migration, list all DDL/DML, function/policy/grant effects and dependencies; classify each effect independently as present, missing, divergent, superseded or unknown |

## Object comparison checklist

For each table/view/materialized view:
- existence, schema, owner, columns, data types, defaults, nullability
- primary/unique/check/exclusion constraints
- FK targets and delete/update actions
- indexes and partial predicates
- triggers and trigger function definitions
- RLS enabled/forced state
- every policy's command, role list, USING and WITH CHECK, and permissive/restrictive mode
- table, column, sequence and related object grants

For each function/procedure:
- exact schema/name/argument types/return type
- language, owner, SECURITY DEFINER/INVOKER
- volatility, strictness, parallel setting
- exact body, search_path and other configuration
- EXECUTE grants and callers/dependencies
- transaction/error/concurrency behavior where relevant

For migration ledger:
- exact version, name, checksum if available, execution metadata
- source artifact provenance
- catalog effects independently verified
- whether any forward correction is required (never rewrite history casually)

## Proposed reviewable reconciliation stages

1. **R0 Evidence freeze:** collect trusted live catalog exports and original migration artifacts; store sensitive exports securely, never commit credentials or personal data.
2. **R1 Effect diff:** complete this matrix for every branch/live-only migration, with reviewer and evidence links.
3. **R2 Desired state:** document approved intended security behavior for any missing source; distinguish original historical intent from current desired state.
4. **R3 Forward bundle:** create a separate reconciliation branch with ordered, idempotence-conscious migration units and explicit data-preservation notes.
5. **R4 Disposable replay:** replay from a faithful baseline including live-only effects; run all positive and negative security contracts and full application CI.
6. **R5 Live preflight:** read-only drift comparison immediately before change; produce exact change list, rollback limits, monitoring and recovery plan.
7. **R6 Approval gate:** obtain explicit authorization before live migration, privilege changes, merge, deployment or pilot activation.

## Current blockers

- Authoritative source or approved replacement specification for platform-owner bootstrap.
- Source/effect recovery for live-only school-content/status RPC migration.
- Exact same-version migration effect comparison.
- Complete live object-level inventory and branch dependency/effect map.
- Verified disposable replay against a faithful live baseline.
- Real Auth/email and approved content validation for pilot.

**Current decision:** Do not create or apply a production reconciliation SQL bundle until R0–R2 are complete. This document itself makes no production change.
