# K53 Supabase Security and Performance Advisor Review

Audit date: 2026-12-15  
Project: `uokpkonbobxsmhfkdxug`  
Account: Ekhaya Central Platform

## Advisor status

Supabase project checks completed for security, performance and health. The current advisor response reported no critical findings. It returned the following warnings and informational findings.

## Security findings

### 1. Leaked password protection disabled

- Severity: Warning.
- Finding: Supabase Auth is not currently checking new passwords against known compromised-password lists.
- Action: Enable leaked-password protection in Supabase Auth settings after owner review. This setting was not changed during this audit.

### 2. Authenticated SECURITY DEFINER RPCs

- Severity: Warning.
- Affected count: 12 public functions.
- The 12 functions are application RPCs used for administrative content management or learner test workflows.
- Database inspection found that each listed SECURITY DEFINER function pins an explicit search path (normally empty); the listed functions are not executable by `anon`.
- Administrative RPC definitions inspected include explicit `auth.uid()` and `private.is_platform_admin()` checks.
- Learner-facing RPCs inspected enforce authentication and learner/session ownership before returning or changing assessment data.
- These warnings are not resolved by blanket revocation: the application currently calls these RPCs through the authenticated Supabase client. Keep them as an explicit reviewed allowlist, preserve their authorization checks, and add regression coverage for every privileged RPC. Revoke execution only from functions that are not required by the frontend.

### 3. Private answer-key table has RLS enabled with no policies

- Severity: Informational.
- This is intentional: `private.question_answer_keys` is not intended for direct client access. Access is mediated through tightly checked database functions.
- Do not add a broad authenticated SELECT policy to silence the advisor.

## Performance findings

- Supabase reported 18 unused indexes.
- The project currently has very little real assessment activity (one question and zero test sessions at audit time), so these indexes may simply not have been exercised yet.
- Do not remove indexes solely to clear the warning. Reassess after representative pilot traffic and query-plan evidence.

## Related live security issue

The live database still has broad UPDATE privileges on `schools` and `school_memberships` that the development migration `20261216181000_k53_school_membership_role_hardening.sql` is designed to narrow. That migration remains pending and requires explicit approval before application. The additional instructor assessment visibility correction is in `20261216183000_k53_instructor_assessment_scope_hardening.sql`, also pending.

## Conclusion

The current warnings have been classified rather than blindly suppressed. The main external Auth setting remains outstanding. The live school status/role escalation permissions remain a release blocker until the pending hardening migration is reviewed and applied. No advisor remediation, database mutation, migration, or deployment was performed during this review.
