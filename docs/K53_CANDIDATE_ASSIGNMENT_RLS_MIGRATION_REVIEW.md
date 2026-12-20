# K53 Candidate Assignment/RLS Migration Review — Read-only

**Repository:** `Luxolog/Ekhaya-k53`  
**Branch:** `feature/first-school-first-student-test-20261219`  
**Review date:** 2026-12-20  
**Scope:** Static review of the two candidate learner-assignment migrations against the live catalog findings already recorded in the reconciliation docs.  
**Safety:** Documentation only. No live Supabase changes, migration execution, data edits, merge, or deployment.

## Decision

The candidate migrations are directionally aligned with the intended learner assignment boundary, but they are **not production-ready as-is**. Keep them as candidate SQL until the blockers below are resolved and tested against a disposable replay of the actual live baseline.

## Candidate migration A: learner assignment table and RPCs

File: `supabase/migrations/20261219190000_k53_school_individual_test_assignments.sql`

### Confirmed design elements
- Uses existing `test_templates.school_id` and avoids the absent `school_test_templates` dependency.
- Assignment uniqueness is scoped to school, template, and learner.
- Insert policy checks manager/platform-admin, assigner identity, active learner membership, and published school-owned template.
- Assignment RPC independently checks active school, active learner membership, published template, and manager permission.
- Existing generic start RPC adds a school-test assignment check to avoid a legacy RPC bypass.
- SECURITY DEFINER functions set an empty search path and narrow EXECUTE grants to authenticated callers.

### Blocking checks / risks
1. **Assignment table FK and deletion behavior:** validate all referenced columns, role/status values, cascade behavior, and whether deleting a membership should invalidate or preserve historic assignment records.
2. **Manager helper semantics:** `private.can_manage_school` and `private.is_platform_admin` need exact live body and role behavior verified, not inferred from their names.
3. **Generic start RPC replacement:** candidate migration replaces the live `k53_start_test_session(uuid)` body. Confirm it preserves all current entitlement, content, question, session-status, duration, and concurrency behavior exactly; regression-test the original contract.
4. **School session attribution:** `k53_start_school_test_session` calls the generic RPC then updates `test_sessions.school_id`. Verify transaction/error behavior, row update grants/function ownership, and that no race or alternate path can create an unscoped session.
5. **Assignment mutation lifecycle:** confirm reassignment upsert timestamp/assigner behavior, duplicate handling, revoke/unassign flow, and what happens to an in-progress session after assignment removal.
6. **RPC ACL and direct table paths:** verify table grants plus RLS prevent learner inserts/deletes and prevent manager assignment to another school; test both direct SQL API paths and RPC paths.

## Candidate migration B: assignment-aware content RLS

File: `supabase/migrations/20261219191000_k53_school_content_individual_assignment_rls.sql`

### Confirmed intended boundary
- Shared published content remains available to authenticated learners.
- School-scoped content is manager-visible or assignment-linked for learner access.
- Questions, options, media, templates and content versions are joined back to learner assignment.

### Blocking checks / risks
1. **School content tagging via `content_versions.notes`:** the policy depends on a string marker `School-scoped practice content; school_id=<uuid>`. Confirm live and app code use this convention consistently; metadata strings are brittle authorization inputs.
2. **Assignment-to-question coverage:** questions are granted through any assigned template's question join. Verify every question belongs to the template's expected content version and school, and that cross-school/shared question linking cannot widen access.
3. **Policy composition:** PostgreSQL permissive policies OR together. Inventory every SELECT policy on all five tables, including live-only migration effects, and check no remaining permissive policy bypasses the new assignment predicate.
4. **Template visibility vs start permission:** read policy and start RPC must agree; test published school templates are invisible to unassigned learners and cannot be started through any existing or alternate RPC.
5. **Content-version leakage:** test learner access to version metadata and related category/content tables, not only question rows. Verify options/media and any nested API endpoint don't expose unassigned school material.
6. **Policy dependencies:** ensure referenced assignment table, helper functions, auth.uid(), and join columns exist in the actual live baseline before execution.

## Required disposable acceptance cases

### Allowed
- School owner/authorized manager assigns a published school test to an active learner of that same school.
- Assigned learner can list/open the test, read its exact linked questions/options/media, start a session, submit answers and receive server-scored result.
- School manager can view assignment records for their own school; learner sees only their own assignment.
- Shared published content remains accessible under the shared-content rule.

### Denied
- Non-manager assigns; manager from School A assigns in School B.
- Inactive, wrong-school, or non-learner member receives assignment.
- Unpublished or not-school-owned template is assigned.
- Unassigned learner reads template/version/questions/options/media or starts via generic or school-specific RPC.
- Learner directly inserts/deletes assignments or alters `assigned_by`.
- Assignment removal or membership deactivation permits continued access contrary to the chosen lifecycle rule.
- Cross-school question/template linkage exposes another tenant's content.

## Production gate

Do not run these files against live Supabase or include them in a production reconciliation bundle yet. First recover/verify the live-only migration effects and same-version migration name discrepancy, capture exact live helper/RPC/policy definitions, replay the candidate SQL on a disposable copy of the live schema, and pass the allowed/denied cases above. Production migration, merge, and deployment remain separately approval-gated.

## Follow-up: exact live helper/RPC body inspection

A read-only catalog query against live project `uokpkonbobxsmhfkdxug` on 2026-12-20 returned:

- `private.can_manage_school(uuid)` is SECURITY DEFINER with empty search_path. It returns true for the school owner in `schools.owner_user_id` or for `private.has_school_role(school_id, ['school_owner','school_admin'])`.
- `private.is_platform_admin()` is SECURITY DEFINER with empty search_path. It checks `platform_user_roles` for `platform_owner`, `content_admin`, or `support_admin`.
- Live `public.k53_start_test_session(uuid)` is SECURITY DEFINER with empty search_path. It checks auth, published template and content version, at least one approved question in the same content version, locks/creates the learner entitlement row, enforces free/premium/premium-plus allowance rules, and inserts an in-progress session with a deadline derived from template duration.

**Important review refinement:** candidate migration A replaces this live RPC body. The candidate SQL appears to retain the listed entitlement/content/session checks, but this is a source-to-source review only; verify behavior on disposable replay with concurrency and exception rollback tests before production. The live helper bodies are now recovered, but the two live-only migration effects and version-name mismatch remain unresolved, so this does not clear the production gate.

No live data, DDL, grants, migration ledger, or settings were changed by this catalog query.
