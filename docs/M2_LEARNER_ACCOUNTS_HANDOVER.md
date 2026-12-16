# Ekhaya K53 — M2 Learner Accounts and Login Handover

Status: **PREPARED ONLY — DO NOT START IMPLEMENTATION UNTIL M1 ACCEPTANCE PASSES**

## Canonical context
- Product: Ekhaya K53 central multi-tenant platform.
- First pilot tenant: Coki Driving School.
- Repository: Luxolog/Ekhaya-k53.
- Working branch: foundation/supabase-central-k53.
- Database: Supabase.
- Do not migrate to Neon or create a separate Coki application.

## Entry criteria
M2 implementation may begin only after M1 is **VERIFIED IN ISOLATED TEST ENVIRONMENT**:
- Full synthetic learner assessment journey passes.
- Answer drafts and submission consistency pass PostgreSQL runtime tests.
- RLS and school/learner isolation pass.
- Duplicate submission and allowance accounting are proven idempotent.
- Session expiry and resume behaviour pass runtime tests.
- Migration history is reconciled, including recovery of live-only migration `20261215175029 — restrict_platform_owner_bootstrap`, before any full migration replay.

## M2 scope
1. Learner registration and account creation.
2. Email verification and verified-email enforcement.
3. Login and logout.
4. Password recovery and reset.
5. Secure authenticated session lifecycle.
6. Learner profile and account status.
7. School membership and invitation acceptance.
8. Exact invited-email matching and single-use, expiring invitation tokens.
9. School-scoped learner access and cross-school isolation.
10. Appropriate platform-admin, school-owner, school-admin, instructor and learner permissions.
11. Email delivery diagnostics and recovery UX, without changing production Auth settings absent explicit approval.

## Required M2 acceptance tests
- New learner registration.
- Duplicate email registration.
- Verification success, expiry and replay.
- Login success and invalid credentials.
- Logout invalidates local session state.
- Password recovery request and reset.
- Expired/reused recovery token rejected.
- Invitation to exact email only.
- Unverified account cannot accept invitation where policy requires verification.
- Revoked, expired and already-used invitations rejected.
- Learner cannot accept another person's invitation.
- Suspended school/member access denied.
- Cross-school membership and data isolation.
- Role escalation and self-promotion denied.
- Authenticated routes reject anonymous requests.
- No secrets or tokens in logs, URLs beyond required one-time token transport, or client-readable tables.

## Delivery requirements
- Additive migrations only; do not rewrite migration history.
- Synthetic accounts and fixtures only.
- Unit, integration and isolated PostgreSQL tests.
- CI build and security scans on exact final SHA.
- Evidence matrix with test IDs, results and blockers.
- No production migration, Auth configuration change, Edge Function deployment or website deployment without separate exact **APPROVE**.
- No new paid infrastructure without approval.

## Handover decision
M2 is scoped and ready for detailed implementation planning, but remains **BLOCKED BY M1 ACCEPTANCE**. Do not divert effort into M2 implementation while M1 runtime acceptance is unavailable.
