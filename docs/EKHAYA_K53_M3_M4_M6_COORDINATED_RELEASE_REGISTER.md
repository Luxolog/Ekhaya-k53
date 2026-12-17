# Ekhaya K53 — Coordinated M3/M4/M6 Go-Live Work Register

Updated: 2026-12-17
Repository: Luxolog/Ekhaya-k53
Branch: foundation/supabase-central-k53

This register coordinates parallel milestone work without treating branch code or passing contract tests as proof of production readiness. All changes remain branch-only until separately reviewed and explicitly approved.

## M3 — Platform administration and content release

### Verified in branch
- Platform-admin role gating and protected school activation RPC contracts.
- Content authoring/import with source references and draft status.
- Variable option counts (2–6), sequential A–F option labels, private answer keys and publish-time quality checks.
- Duplicate question/code checks and provenance-aware imports.
- Bulk question review continues after an individual RPC failure and reports partial failures.
- UI hardening ensures single question review, content version publishing, test creation and test publishing release busy state on thrown errors.

### Remaining acceptance gates
- Run CI and security scan against latest coordinated commits; fix any regressions.
- Verify full admin flow in isolated test environment: create version/category → create/import draft → validate source → assign reviewed answer key → review/approve → publish version → create and publish assessment.
- Verify rejected/incomplete/imported questions cannot leak private answer keys or be included in published tests.
- Human-review all official K53 wording, diagrams, options, explanations and correct answers. Synthetic data is for acceptance only.

## M4 — Coki driving school pilot tenant

### Verified in branch
- School workspace registration remains pending until platform activation.
- School owner branding/contact settings.
- Multiple school workspace selection.
- Invitation acceptance is verified-email gated and transactional; token hashes stored, pending invitations can be revoked, and manual-link fallback is supported when email delivery is unavailable.
- Instructor learner visibility is assignment-scoped in branch contracts.
- School dashboard reports tenant-scoped learner results and status metrics.
- School managers cannot self-promote to school_admin or modify owner membership through ordinary role management.

### Remaining acceptance gates
- End-to-end synthetic pilot: register pending Coki tenant → platform-admin activation → owner setup → invite school admin/instructor/learner → accept verified invitations → assign learners/instructors/tests → run learner assessment → inspect school metrics.
- Negative tenant tests: same-school unassigned learner privacy, cross-school session/answer privacy, owner/admin role escalation, inactive/suspended school access and expired/revoked invitation behavior.
- Confirm real mail sender/domain settings and deliverability without changing production Auth settings during branch work.
- Resolve live-vs-branch RLS/RPC drift before release; branch migrations are not yet applied.

## M6 — Commercial and release readiness

### Known blockers
- Live migration ledger/source reconciliation is incomplete; the live-only migration 20261215175029 restrict_platform_owner_bootstrap has not been recovered from authoritative SQL.
- Live RPC drift exists for variable question option counts and test-template question limits.
- Live school membership/role and instructor assessment RLS differ from hardened branch contracts.
- Authentic reviewed K53 content is not yet established.
- Real-account pilot acceptance and production email delivery are outstanding.
- Billing/payment integration, production hosting/domain, backups, monitoring and operational runbooks must be verified before launch.

### Release gates (must all pass)
- [ ] Recover authoritative missing migration source/effect; reconcile applied migration history.
- [ ] Review and test complete migration sequence in isolated project, including rollback/recovery approach.
- [ ] Approve exact live schema/RLS/RPC change set; do not run migrations against live without explicit approval.
- [ ] Run role/tenant negative tests and learner answer-key confidentiality tests against release candidate.
- [ ] Verify signup, verification, resend, login, reset, assessment, submission, review and history with real pilot accounts.
- [ ] Verify email delivery and correct callback/domain configuration.
- [ ] Confirm free allowance, payment entitlement and billing behavior; no untested paid checkout.
- [ ] Configure hosting/domain, TLS, secrets, backups, restore test, monitoring, incident contact and privacy/data-retention notices.
- [ ] Confirm accessibility/mobile acceptance, content provenance and human-reviewed official question bank.
- [ ] Produce release candidate report with CI/security evidence and explicit owner approval.

## Operating rules
- Branch-only commits and synthetic acceptance data during this work.
- No live migrations, data writes, Auth changes, Edge Function deployment, preview/production deployment, DNS change, merge/release or paid infrastructure without explicit approval.
- Work in parallel on independent UI contracts, pilot tenant flows and release audit; sequence database changes only after migration/source reconciliation.
