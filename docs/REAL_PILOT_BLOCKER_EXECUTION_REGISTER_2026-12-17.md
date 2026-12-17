# K53 Real-Pilot Blocker Execution Register — 2026-12-17

Repository: `Luxolog/Ekhaya-k53`
Branch: `foundation/supabase-central-k53`
Live Supabase project: `uokpkonbobxsmhfkdxug`
Scope: remove the blockers to the first genuine Coki Driving School learner assessment. Synthetic CI/replay suites are explicitly out of scope unless a specific real-pilot defect requires a targeted regression.

## Live state rechecked 2026-12-17 (read-only)

- Applied migration ledger: 16 entries, including live-only `20261215175029 restrict_platform_owner_bootstrap`.
- `profiles`: 1; `platform_user_roles`: 1; `schools`: 2; `school_memberships`: 2.
- `questions`: 1; `question_options`: 4; `test_templates`: 0; `test_template_questions`: 0.
- `learner_entitlements`: 1; `test_sessions`: 0; `test_answers`: 0; `test_submissions`: 0.
- Existing pilot owner identity is `luxolog@ekhayatech.co.za`, documented as verified platform_owner.
- No live data/schema/history/Auth/function/deployment change was performed in this recheck.

## Critical path — only real-pilot blockers

### 1. Migration baseline must be reconciled before live schema release
- Recover authoritative original SQL for live-only `restrict_platform_owner_bootstrap` from owner/developer checkout, backup, or deployment source archive.
- Compare all 16 live migration effects against the checked-in baseline, including alias `k53_policy_hardening` ↔ `k53_rls_policy_lint_cleanup`; prepare a reviewed ledger reconciliation plan that does not re-run already-applied foundation SQL.
- Review/apply the required pending migration chain in dependency order only after the source baseline is reconciled and the owner explicitly types `APPROVE`.
- Confirmed required live security fixes include school/membership role hardening and instructor visibility restricted to assigned learners. Confirm RPC drift: variable option counts and 1–70 template bounds.
- Current status: source recovery remains the external blocker; no guessed no-op replacement or live db push.

### 2. Produce a small, genuinely usable pilot test from approved content
- Source paper draft CSV is structurally checked (125 rows, Q001–Q128 range, answer keys blank), but it is not visually reconciled against the original paper and has no verified answer keys.
- Needed input: authorised source PDF/reference plus reviewer-confirmed correct answers and content reuse permission, OR user-approved manually authored pilot questions clearly labelled as original practice content (not official K53).
- Keep known source defects/duplicate candidates on hold: Q055 image-option association; Q063 option-label issue; Q085/Q106 corrupt/truncated; Q018/Q076, Q082/Q091 and Q026/Q043 duplicate candidates.
- Import/review/publish only approved question content; create and publish one test template with chosen duration/pass threshold. No fabricated answer keys.

### 3. Live school and learner access setup
- Verify real account signup, email verification, login, password recovery and role binding in the live/approved test environment.
- Select/confirm Coki school owner and instructor; onboard one real pilot learner; assign learner to instructor and school.
- Required email provider/sender and allowed app origin must be confirmed; do not expose or request secret values in chat.

### 4. One real end-to-end assessment acceptance
Record evidence from an actual authenticated learner:
- learner sees only their assigned available test;
- start session and retrieve test content;
- save/resume answers and submit;
- server returns authoritative score/pass result;
- exactly one submission/result and correct entitlement debit;
- learner can see result and instructor can see only assigned learner's result;
- no cross-school/unassigned learner access.

## Owner approvals and external inputs
- Explicit `APPROVE` required before live migrations, Auth changes, Edge Function deployment, preview/production deployment, or other production mutation.
- Owner/developer must supply the missing authoritative migration source or archive.
- Owner/reviewer must supply authorized source/answer-key evidence or approve original pilot practice questions.
- Owner must approve Coki school activation and real learner invitation/assessment.
- No paid Supabase branch/compute assumed.

## Execution rule
Do not rerun generic synthetic tests or repeat audits for status. Resume only when an input or real-pilot blocker is resolved; report concrete change, evidence, remaining blocker, and next dependency.