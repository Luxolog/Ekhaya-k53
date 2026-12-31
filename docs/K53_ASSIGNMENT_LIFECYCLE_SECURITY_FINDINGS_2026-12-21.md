# K53 Learner Assignment Migration — Follow-up Security Findings

**Review date:** 2026-12-21  
**Branch:** `feature/first-school-first-student-test-20261219`  
**Files reviewed:**  
- `supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql`  
- `supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql`  
**Method:** Static source review against previously captured read-only live catalog evidence.  
**Safety:** No live Supabase changes, migration execution, data edits, merge, or deployment.

## Decision

The assignment/RLS migrations are **not ready for a live reconciliation bundle**. The earlier review already identified broader policy-composition and version-marker risks. This pass finds additional authorization lifecycle gaps that should be fixed and covered by disposable PostgreSQL negative tests before proposing production SQL.

## Findings

### F1 — Generic session-start RPC bypasses school active-state and membership checks

The candidate replacement for `public.k53_start_test_session(uuid)` checks that a school-owned template has a learner assignment, but does not check that the corresponding school is active or that the learner still has an active membership in that school.

The school-specific RPC `k53_start_school_test_session(uuid,uuid)` does perform both checks, but a client can call the generic RPC directly. Therefore school suspension or membership deactivation may not block session creation while an assignment row remains.

**Required fix:** Make the shared generic start path enforce active school + active learner membership whenever `test_templates.school_id` is non-null; keep the school-specific RPC as a validating wrapper, not the only enforcement point.

**Negative tests:** assigned learner cannot start through either RPC when school is suspended; cannot start after membership is inactive; shared (school_id NULL) test start remains unaffected.

### F2 — Assignment-based content SELECT policies do not revalidate active school or membership

Migration B grants learner visibility based on an assignment row joined to a template. The assignment predicates do not require the school's status to be active or the learner's school membership to remain active.

If assignment rows are retained after suspension/deactivation, an assigned learner may continue reading the school's version/template/questions/options/media even though session-start policy should deny them.

**Required fix:** Define the intended suspension/deactivation semantics explicitly. If they revoke access, add active-school and active-membership predicates consistently to the assignment-based policies, or centralize authorization in a stable helper. Apply the same rule across content_versions, test_templates, questions, question_options, and question_media.

**Negative tests:** suspension and membership deactivation remove read visibility for school-scoped content; reactivation restores it only if assignment remains valid and product policy intends that.

### F3 — Direct assignment INSERT policy does not require school active status

The table's INSERT RLS policy verifies manager/platform admin, assigner identity, active learner membership, and published school-owned template, but not active school status. The SECURITY DEFINER assignment RPC checks school active status; direct authenticated table INSERT remains a separate API path and may bypass that check if the manager still has permission while the school is pending/suspended.

**Required fix:** Add school active-state validation to the INSERT policy itself, or revoke direct INSERT and require the hardened RPC to be the sole assignment write path. Choose one pattern and test both REST/table and RPC routes.

**Negative tests:** direct insert and RPC assignment are denied for pending/suspended/closed schools; platform-admin exception, if intended, is explicitly specified and tested rather than accidental.

### F4 — SECURITY DEFINER school-start RPC updates session attribution after calling generic start

The school-specific RPC calls the generic session-start function, then updates the created session's `school_id`. This depends on the generic function's side effects and the outer function's transaction semantics/ownership/grants.

**Required fix:** Prefer one authoritative session creation implementation that validates tenant/assignment/entitlement and inserts a school-stamped session in one function/transaction. If retaining the wrapper, assert that any attribution update failure rolls back session creation and entitlement effects, and test concurrency/idempotency.

## Required disposable acceptance matrix

| Scenario | Expected |
|---|---|
| Active school + active member + assignment | Start/read allowed |
| Suspended school + retained assignment | Start/read denied if suspension revokes access |
| Active school + inactive membership + retained assignment | Start/read denied if deactivation revokes access |
| Pending/closed school manager direct assignment insert | Denied |
| Pending/closed school manager assignment RPC | Denied |
| Learner calls generic start for school test | Same tenant/status/member checks as school RPC |
| Shared public practice test (`school_id NULL`) | Existing entitlement behavior preserved |
| Assignment removed during in-progress session | Explicitly defined behavior; no accidental continued access |
| Concurrent start/submit | No duplicate entitlement debit or multiple conflicting sessions |

## Release gate

Do not apply either migration to live Supabase yet. First:
1. Fix the enforcement gaps in branch SQL and add the negative tests above.
2. Replay against a disposable PostgreSQL database using the actual candidate migration order.
3. Run the full K53 CI suite and security scan.
4. Recover or authoritatively specify the missing live-only bootstrap migration and reconcile the migration-name discrepancy.
5. Compare all live policies/ACLs/functions against the reviewed desired state.
6. Obtain explicit approval before any live DDL, migration ledger change, merge, or deployment.

This review is static evidence only. It does not establish live behavior or Supabase Auth parity.
