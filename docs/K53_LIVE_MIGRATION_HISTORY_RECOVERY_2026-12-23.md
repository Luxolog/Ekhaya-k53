# K53 Live Migration History Recovery — 2026-12-23

Repo: `Luxolog/Ekhaya-k53`
Branch: `feature/first-school-first-student-test-20261219`
Live Supabase project: `uokpkonbobxsmhfkdxug`
Scope: read-only migration ledger and catalog evidence. No live writes.

## Verified live migration ledger

Read-only Supabase connector returned 17 entries:
- 15 entries with versions from `20261215174942` through `20261215184240`;
- live-only `20261215175029 restrict_platform_owner_bootstrap`;
- live-only `20261219183232 k53_school_scoped_content_and_school_status_rpc`.

Prior repository reconciliation records 45 migration files and 31 branch-only versions; revalidate the complete current branch inventory before treating this as a final count. Ledger differences alone do not prove effect absence.

## Historical source recovery

### `20261215175029 restrict_platform_owner_bootstrap`
Original SQL remains unrecovered from repository source, PR patch, and searchable history. Current live role policy/helper state partly corroborates a no-self-promotion posture, but this is **effect evidence, not source recovery**. Catalog state cannot prove original complete object list, intent, or protections. Do not recreate or ledger-repair by guessing.

### `20261219183232 k53_school_scoped_content_and_school_status_rpc`
Candidate source exists at:
`supabase/migrations/20261217120000_k53_school_scoped_content_and_school_status_rpc.sql`
Recovered from PR #1. It creates school columns/indexes, manager policies, published-content policies and platform-admin school status RPC. The filename/version differs from live ledger. Exact object-effect/dependency equivalence is not yet proven.

### Version/name discrepancy
Live version `20261215175005` is named `k53_rls_policy_lint_cleanup`; branch source uses `k53_policy_hardening`. Treat as unresolved effect comparison, not naming-only, until exact live/branch policy, function ACL and dependency effects are compared.

## Current decision

History recovery is **PARTIAL**:
- Live ledger captured.
- Candidate source recovered for the school-scoped/status migration.
- Bootstrap original source not recovered.
- Same-version policy migration equivalence unresolved.

No historical migration ledger entries were changed.
