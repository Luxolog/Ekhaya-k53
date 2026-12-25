# Ekhaya K53 — Milestone-by-Milestone Execution Master Plan

**Document type:** Canonical milestone-by-milestone execution master plan  
**Product:** Ekhaya K53  
**Repository:** `Luxolog/Ekhaya-k53`  
**Active branch:** `foundation/supabase-central-k53`  
**Supabase project:** `uokpkonbobxsmhfkdxug`  
**Product owner:** Luxolo Gozongo  
**Plan status:** Active execution baseline; update this same document as milestones are delivered and verified  
**Delivery priority:** Working proof of concept in 2–3 days, followed by learner login and administrator functions.

---

## 1. Product purpose and shared platform vision

Ekhaya K53 is a **multi-tenant South African K53 learning and driving-school management platform** under the Ekhaya Technologies brand. It is a shared product with one centrally maintained application, assessment engine, content system and administration layer. Multiple driving schools use the same platform while each school operates inside its own isolated tenant workspace.

The platform serves both individual learners and driving schools. It provides K53 learning materials, practice assessments, timed examinations, learner account management, access controls, progress reporting and school administration. Platform-wide capabilities are built once and configured for each tenant; school branding and settings must not create separate, disconnected products.

**Coki's Driving School is the first pilot tenant of Ekhaya K53.** Coki is a customer/pilot school using the shared platform, not the platform itself and not a separate product architecture. The first pilot must exercise the real multi-tenant model, including school branding, learner onboarding, school administrators, instructors, learner assignments, access/payment records and school-level reporting. Other schools must be onboardable without copying or forking the Coki implementation.

## 2. Product boundaries, tenancy and independence

- This scope applies to the shared product in `Luxolog/Ekhaya-k53`.
- The active development branch is `foundation/supabase-central-k53`.
- The intended database project is `uokpkonbobxsmhfkdxug`.
- Ekhaya K53 has its own application code, migrations, authentication configuration, tenant-aware content model and release process.
- Do not move K53 into the Hub repository or make its runtime dependent on Hub or POS.
- Coki's Driving School is the first pilot tenant within Ekhaya K53. Do not build a separate Coki-only platform, fork the product, or make Coki a runtime dependency. Keep the existing Coki-specific pilot scope as a tenant configuration and acceptance checklist within this shared product.
- The platform must support multiple schools concurrently, with strict tenant isolation for users, learners, instructors, assignments, branding, payments, activity and reporting. Platform administrators may have cross-tenant oversight; school roles are restricted to their own tenant and explicit assignments.
- Shared platform content and assessment templates are centrally governed. Tenant-specific assignments, learner records, school settings and operational data remain tenant-scoped. Define explicitly which content can be customised by a school and which remains centrally controlled.
- Do not introduce Inganathi branding, package IDs, endpoints, account systems or runtime dependencies. Any source-content reuse must have its provenance and licensing/permission checked; do not depend on the source system at runtime.

## 3. Delivery strategy: prove the product first

The project is not being planned as a two-week build. The immediate objective is a **working proof of concept within 2–3 days**, then a focused follow-on phase for complete learner login and administrator workflows.

The 2–3 day target is a time-boxed proof-of-concept target, not a promise that every feature below will be production-ready. The POC must demonstrate the central learning journey end to end using a small, reviewed set of test questions and synthetic accounts.

### POC definition of done

A reviewer must be able to:

1. Open the K53 application in the agreed test environment.
2. Register or sign in using a test learner account (if authentication is included in the POC slice); otherwise use a clearly labelled temporary test access route that is not mistaken for production authentication.
3. Open an available practice assessment containing reviewed questions.
4. Answer questions and navigate through the assessment.
5. See a working countdown and be prevented from submitting an expired session.
6. Submit once and receive a server-calculated result.
7. Review their answers after submission, without being able to retrieve correct answers before submission.
8. Confirm that a repeated submission does not create a second result or consume another test credit.
9. Demonstrate the administrator's ability to prepare and approve the small POC content set, or show the existing admin workflow with the required release gates.

**POC content rule:** Use only a small question set whose wording, options, illustrations and answer keys have been independently checked. Do not use the 125-question transcription as a verified bank. Do not infer correct answers from red markings or general road-rule knowledge. Keep Q55, Q63, Q85 and Q106 on editorial hold until resolved.

**POC environment rule:** Use an isolated test environment and synthetic accounts. If the currently connected Supabase project is the only available environment, do not apply migrations or seed data there without explicit approval. Prepare the migration/release plan first and request approval for the exact action.

## 4. Intended users and roles

### 4.1 Individual learner
- Creates and verifies an account.
- Signs in and manages their profile.
- Accesses available practice content.
- Completes timed practice assessments.
- Sees scores, pass/fail outcome, explanations and answer review after submission.
- Tracks completed tests and learning progress.
- Sees remaining free allowance and any active plan entitlement.
- Can recover access through password reset.

### 4.2 Driving-school owner
- Registers a school workspace.
- Manages school profile, contact details and branding.
- Invites school administrators, instructors and learners.
- Manages team membership within permitted roles.
- Assigns instructors to learners.
- Assigns centrally published tests to the school.
- Views school learner activity and progress within the school's own tenant boundary.
- Manages supported school email and domain verification settings when those services are configured.

### 4.3 School administrator
- Manages permitted school learners and instructors.
- Issues and manages invitations.
- Assigns instructors and published learning assessments.
- Views school-level learner progress within assigned permissions.
- Cannot activate a school, promote themselves to owner, or grant platform-level privileges.

### 4.4 Instructor
- Views only explicitly assigned learners.
- Supports learners and monitors permitted assessment progress.
- Cannot view unassigned learners or unrelated schools.
- Cannot access private answer keys or change platform content.

### 4.5 Platform administrator
- Controls platform-level access and school activation/suspension.
- Manages content categories and versions.
- Creates, edits, reviews, approves and rejects questions.
- Manages question illustrations and option-specific media.
- Maintains verified answer keys in the private answer-key store.
- Creates and publishes practice tests and, after official requirements are confirmed, formal mock examinations.
- Manages schools, roles, content releases and platform audit events.
- Reviews imports, source provenance, failed imports and quality gates.

## 5. Functional scope and capability register

Status meanings:
- **Implemented in branch:** code exists; not proof of live installation or successful user journey.
- **Partially implemented:** some components exist, but workflow or release dependencies remain.
- **Outstanding:** not yet verified or implemented to acceptance standard.
- **Blocked:** cannot safely complete until a stated dependency or approval is resolved.

### A. Application foundation and security

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| A01 | Standalone K53 application | Own repository, configuration and release lifecycle | Implemented in branch |
| A02 | Supabase integration | K53 uses its designated Supabase project; no Hub/Coki database dependency | Implemented in branch; live release reconciliation outstanding |
| A03 | Authentication foundation | Email/password registration, sign-in, verification and password recovery | Implemented in branch; live end-to-end verification outstanding |
| A04 | Role-based access | Platform admin, school owner/admin, instructor and learner permissions | Partially implemented; live security release blocked by pending migrations |
| A05 | Tenant isolation | School users can access only their own school and permitted learners | Partially implemented; pending RLS/role hardening and live tests |
| A06 | Audit trail | Important platform, school and assessment actions recorded | Partially implemented; full coverage to verify |
| A07 | Secure answer keys | Correct answers inaccessible to learners before completed submission | Implemented in branch; negative live test outstanding |
| A08 | Recovery and session safety | Password recovery, expired session handling and safe retries | Partially implemented; end-to-end verification outstanding |

### B. Learner experience

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| B01 | Learner registration | Account creation and validation | Implemented in branch; live test outstanding |
| B02 | Email verification | Learner can verify email and then sign in | Implemented in branch; delivery configuration/live test outstanding |
| B03 | Learner login/logout | Authenticated learner session and protected routes | Implemented in branch; full end-to-end test outstanding |
| B04 | Password reset | Secure reset email and password change | Implemented in branch; email delivery test outstanding |
| B05 | Learner home/dashboard | Available tests, allowance and learner status | Partially implemented |
| B06 | Practice library | Published tests available to the correct learner/school | Implemented in branch; no verified published test content yet |
| B07 | Timed test player | Timer, question navigation, answer selection and progress | Implemented in branch; full test run outstanding |
| B08 | Question illustrations | Question-level and option-specific diagrams render correctly | Implemented in branch; migration and media data release pending |
| B09 | Scoring | Backend calculates result using private verified answer keys | Implemented in branch; end-to-end test outstanding |
| B10 | Answer review | Correct/selected answers and explanations shown only after submission | Implemented in branch; end-to-end test outstanding |
| B11 | Test history | Learner can view previous attempts and results | Partially implemented; expanded history outstanding |
| B12 | Progress tracking | Progress by topic/category and improvement over time | Outstanding |
| B13 | Free allowance | First three completed practice tests free; only valid final submission consumes allowance | Implemented in branch; end-to-end and abuse tests outstanding |
| B14 | Paid entitlement | Server-side subscription status and quota enforcement | Foundation implemented; commercial billing integration outstanding |
| B15 | Learner profile/settings | Profile and account settings | Partially implemented; verify full scope |

### C. Question bank and learning content

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| C01 | Content categories | Rules of the road, road signs, vehicle controls and any approved subcategories | Foundation implemented; taxonomy and mapping review outstanding |
| C02 | Content versions | Draft, review and published version lifecycle | Implemented in branch; live release pending |
| C03 | Question authoring | Create/edit prompt, options and explanation | Implemented in branch |
| C04 | Variable options | Support approved question option counts and validation | Implemented in branch; regression verification outstanding |
| C05 | Correct-answer management | Exactly one independently verified correct answer per publishable question | Implemented in branch; verification workflow outstanding |
| C06 | Media management | Upload, caption, alt text and attach media to question or individual option | Implemented in branch; migration and live media test pending |
| C07 | CSV/PDF intake | Import drafts with source filename/page, batch reference and review flags | Partially implemented; actual source pack needs editorial verification |
| C08 | Question quality gates | Block incomplete, duplicate or unverified content from approval/publication | Implemented in branch; full edge-case tests outstanding |
| C09 | Source provenance | Every question traceable to an approved source and permitted use | Partially implemented; licensing and complete source audit outstanding |
| C10 | Verified question bank | Sufficient complete, checked questions to support POC and subsequent assessments | Outstanding |
| C11 | Editorial review queue | Review, correct, approve, reject and hold questions with auditability | Partially implemented; operational workflow testing outstanding |

### D. Assessments and examinations

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| D01 | Practice test templates | Admin creates tests from approved questions | Implemented in branch; fixed 70-question constraint needs review |
| D02 | Practice test publication | Publish only when content/version/answer-key gates pass | Implemented in branch; release verification outstanding |
| D03 | Timed sessions | Server-controlled start and expiry | Implemented in branch; E2E verification outstanding |
| D04 | Secure submission | Ownership, answer membership, completeness and idempotency validated server-side | Implemented in branch; E2E verification outstanding |
| D05 | Practice scoring | Overall score and pass/fail | Implemented in branch; E2E verification outstanding |
| D06 | Practice review | Post-submission explanations and answer review | Implemented in branch; E2E verification outstanding |
| D07 | Formal mock examination | Separate assessment mode with section blueprint and section-specific pass rules | Architecture documented; implementation outstanding |
| D08 | Official exam specification | Confirm current official question allocations and pass thresholds from authoritative sources | Blocked pending documented source verification |
| D09 | Section scoring | Store immutable per-section results as well as overall score | Outstanding |
| D10 | Assessment history/reporting | Learner and permitted school staff can inspect permitted results | Partially implemented; expanded reporting outstanding |

**Important:** The previously discussed 70-question rule is an existing practice-template release constraint, not a confirmed official examination specification. The previously discussed 28/28/8 allocation and 22/23/6 section pass counts remain provisional until verified against current authoritative documents. Do not silently hard-code them.

### E. Driving-school management

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| E01 | School registration | Owner creates pending school workspace | Implemented in branch; live migration pending |
| E02 | School activation | Platform admin activates/suspends school | Implemented in branch; security migration pending |
| E03 | School profile | Contact details and school information | Partially implemented |
| E04 | School branding | Logo, colours and school identity | Implemented in branch; migration pending |
| E05 | Custom domains | Domain ownership verification and school identity lookup | Partially implemented; routing and SSL not configured |
| E06 | School team | Owner/admin/instructor/learner membership | Partially implemented; migrations and role tests pending |
| E07 | Invitations | Single-use, expiring, revocable invitation flow | Implemented in branch; migrations/Edge Function pending |
| E08 | Instructor assignments | Explicit learner assignment and scoped access | Implemented in branch; RLS migration pending |
| E09 | Test assignments | School learners see assigned published tests | Implemented in branch; migration pending |
| E10 | School email identity | Verified sender and test-send configuration | Partially implemented; provider secrets and functions not configured/deployed |
| E11 | School dashboard | Learner, instructor and assessment overview | Partially implemented; end-to-end acceptance outstanding |

### F. Platform administration

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| F01 | Platform owner bootstrap | Secure first owner; no user self-promotion | Implemented in branch; live role audit/reconciliation outstanding |
| F02 | Admin dashboard | Protected platform overview | Partially implemented; verify operational completeness |
| F03 | School management | View, activate and suspend school workspaces | Implemented in branch; release pending |
| F04 | User/role management | Manage platform and school roles within policy | Partially implemented; live security hardening pending |
| F05 | Question bank administration | Search, filter, edit, approve and reject questions | Implemented in branch |
| F06 | Media administration | Manage question and option illustrations | Implemented in branch |
| F07 | Content version control | Review and publish content versions | Implemented in branch; live release pending |
| F08 | Assessment administration | Create, validate and publish assessment templates | Partially implemented; expanded modes outstanding |
| F09 | Import audit | View import batches, errors and source references | Partially implemented |
| F10 | Platform audit reporting | Inspect sensitive administrative and learner events | Partially implemented; completeness review outstanding |

### G. Commercial, communications and release

| ID | Capability | Acceptance checklist | Baseline status |
|---|---|---|---|
| G01 | Free plan | Three completed practice tests per learner account | Implemented in branch; E2E test outstanding |
| G02 | Premium plans | Proposed R29.99/month, 20 completed tests | Proposed only; not launch-approved |
| G03 | Premium Plus | Proposed R49.99/month, unlimited practice | Proposed only; not launch-approved |
| G04 | Google Play Billing | Purchase verification, renewals, cancellation, restore and entitlement updates | Outstanding |
| G05 | Email delivery | Verification, reset and school invitations reliably delivered | Blocked pending provider/configuration and live tests |
| G06 | Android packaging | Signed Android build and device testing | Outstanding |
| G07 | Deployment | Approved hosting, domain, SSL and release process | Outstanding; requires explicit approval |
| G08 | Privacy and compliance | Privacy policy, data disclosures, retention and support processes | Outstanding |
| G09 | Monitoring and support | Error reporting, backups, operational support and incident process | Outstanding |

---

## 6. Milestone-by-milestone execution plan

The sequence below is the delivery checklist. Mark an item complete only when its acceptance evidence exists. A code commit alone does not mean the user journey is complete.

### Execution method used for every milestone

Each milestone is executed in this order:

1. **Inspect:** review the current branch, relevant application flows, migrations, database state and existing tests before changing anything.
2. **Define the slice:** identify the smallest complete user-facing workflow that satisfies the milestone objective.
3. **Implement:** make focused changes on the active development branch; avoid unrelated refactors and isolated feature branches that do not advance the shared platform.
4. **Test:** run targeted unit/contract tests, security checks and end-to-end tests appropriate to the workflow.
5. **Verify tenancy and permissions:** test both allowed and denied actions, including cross-school access where applicable.
6. **Record evidence:** update this document with changed capabilities, commit SHA, test names/results, screenshots or logs, blockers and live-versus-branch status.
7. **Gate the next step:** do not advance past a dependency or approval gate simply because code is committed.

### Milestone execution cards

| Milestone | Execution order | Required deliverables | Verification / exit gate |
|---|---|---|---|
| M0 — Baseline and release safety | Inspect repository and live schema; compare migration history; map unapplied migrations; review role/RLS risks; establish safe test environment. | Reconciled schema/migration report; security blocker list; test-environment plan; agreed baseline SHA. | No ambiguous migration history; no unresolved critical tenant privilege path; safe test environment available or exact approval requested. |
| M1 — 2–3 day learner POC | Select independently verified sample questions; prepare test content; configure a controlled test assessment; exercise learner journey; test timer, expiry, scoring, review and duplicate submission. | Small approved POC question set; one working practice assessment; POC test report with screenshots/logs; known-issues list. | A tester completes the full journey; server calculates result; answer key remains private until submission; retry is idempotent. |
| M2 — Learner accounts and login | Complete registration and verification; login/logout; password reset; protected learner routes; profile/dashboard; allowance display; test history; negative auth tests. | Complete learner account journey and learner-facing account/help states. | New learner can verify, sign in, access only learner permissions, recover account and see their own records. |
| M3 — Platform administrator | Secure owner bootstrap; admin routes; school oversight; user/role controls; content/category/version tools; question/media review; answer-key controls; test publishing; audit views. | Operational platform-admin dashboard and content administration workflows. | Admin tasks work without manual database edits; learner/school roles cannot invoke platform-only actions. |
| M4 — Coki first-tenant pilot and multi-tenant proof | Configure Coki as tenant one; apply school branding; onboard school team and learners; assign instructors and tests; configure access/time and offline payment records; test a second synthetic school. | Coki tenant configuration; school admin/instructor/learner journeys; school reports; two-tenant isolation test report. | Coki can run its agreed pilot workflow on shared capabilities; second school cannot read or change Coki data and vice versa. |
| M5 — Complete assessment capability | Separate practice from formal mock mode; confirm official assessment rules; implement section blueprint and result snapshots; expand content and scoring tests. | Flexible practice templates; formal mock engine; documented official-rule source; section-level result reporting. | Practice and formal mock rules are distinct, traceable and regression-tested; no provisional exam rules are represented as official. |
| M6 — Commercial and controlled release | Approve plans; implement billing/entitlements; Android packaging; privacy/support readiness; hosting/domain/SSL; backups/monitoring; release and rollback rehearsal. | Commercial configuration; tested purchase lifecycle; signed app package if required; release checklist and support runbook. | Security, operations, billing and product acceptance are signed off; explicit release approval obtained before deployment. |

**Parallelism rule:** Only work that does not share a risky dependency may proceed in parallel. Do not parallelise migrations that touch the same schema, multiple edits to the same file, or changes that could invalidate a shared test baseline. M1 remains the immediate priority; M2 and M3 follow as the next focused delivery sequence.


### Milestone 0 — Baseline and release safety

- [x] Dedicated repository and development branch identified.
- [x] Supabase project identified.
- [x] K53 separated from Hub, POS and Coki.
- [x] Current CI and security checks passed on commit `b89127de7ab13930e82c7f37bd9fcc1487836b4c`.
- [ ] Reconcile repository migration files with the live migration history.
- [ ] Resolve live school-role/security release blockers.
- [ ] Establish an approved isolated test environment or obtain explicit approval for exact test-environment changes.

**Exit:** We know exactly which schema/code version is being tested, and can test without risking production.

### Milestone 1 — Working K53 proof of concept (target: 2–3 days)

**Objective:** Demonstrate one complete learner assessment journey and one basic content-administration journey.

- [ ] Select a small POC question set with verified wording, options, illustrations and answer keys.
- [ ] Create or identify an isolated test content version and category.
- [ ] Prepare a single practice assessment with a deliberately small question count appropriate for the POC.
- [ ] Verify learner sign-in/test access in the approved environment.
- [ ] Verify the test library displays the POC assessment.
- [ ] Start a timed test and answer questions.
- [ ] Verify question navigation, timer and expiry.
- [ ] Submit the test and verify server-calculated scoring.
- [ ] Verify answer review is available only after submission.
- [ ] Verify duplicate submission does not create a second result or consume another credit.
- [ ] Verify private answer keys cannot be read by a learner.
- [ ] Capture screenshots/logs and record each test result.

**POC exit:** A real tester can complete a K53 practice test from start to finish and the administrator can manage the reviewed POC content. If the approved environment, verified content or migrations are not ready, record the exact blocker; do not simulate a successful live journey.

### Milestone 2 — Learner account and login readiness

- [ ] Learner registration.
- [ ] Email verification and resend.
- [ ] Learner sign-in and sign-out.
- [ ] Password reset.
- [ ] Protected learner routes and role enforcement.
- [ ] Learner dashboard and profile.
- [ ] Free-test allowance display.
- [ ] Learner test history and progress baseline.
- [ ] Negative tests: unverified account, expired link, wrong role, disabled account and session expiry.

**Exit:** A new learner can create and verify an account, sign in, access only learner functions and recover their account.

### Milestone 3 — Platform administrator readiness

- [ ] Secure platform-owner login and bootstrap verification.
- [ ] Protected administrator routes.
- [ ] User and role visibility/management.
- [ ] School list and school activation controls.
- [ ] Category and content-version management.
- [ ] Question creation/edit/review/approval.
- [ ] Question and option image management.
- [ ] Verified answer-key management.
- [ ] Practice test creation and publishing.
- [ ] Import audit and source provenance.
- [ ] Admin action audit trail.
- [ ] Negative tests proving learners, instructors and school managers cannot perform platform-admin actions.

**Exit:** The platform administrator can manage the K53 product and its content without direct database edits, while non-admin roles are denied privileged operations.

### Milestone 4 — First multi-tenant school pilot (Coki's Driving School)

**Objective:** prove Coki can operate as the first tenant on the shared Ekhaya K53 platform, while a second test school remains isolated. Do not implement a Coki-specific fork.

- [ ] School owner registration and pending activation.
- [ ] Platform-admin activation/suspension.
- [ ] School profile and branding.
- [ ] School admin/instructor/learner invitations.
- [ ] Instructor-to-learner assignments.
- [ ] School test assignments.
- [ ] School-scoped learner library.
- [ ] School dashboard and progress views.
- [ ] RLS tests across two separate schools, including attempts to read or modify another tenant's learners, memberships, assignments, payment records and reports.
- [ ] Confirm centrally managed K53 content can be assigned to a school without leaking tenant records.
- [ ] Email and domain workflows verified after provider configuration.
- [ ] Coki's agreed pilot functions demonstrated: branded learner experience; learner accounts and credential administration; digital K53 manual and road-sign illustrations; practice tests; timed examination with automatic expiry/submission; configurable daily learning-time allocation and administrator extensions; learner activity and progress reports; manual/offline payment recording and payment-status-controlled access; responsive mobile/tablet/desktop experience.

**Exit:** Coki operates as the first tenant using shared Ekhaya K53 capabilities, and a second test school proves tenant isolation. Coki's brand, settings and records are tenant configuration/data—not a separate codebase.

### Milestone 5 — Complete assessment capability

- [ ] Flexible practice templates without arbitrary fixed-count restrictions.
- [ ] Practice by topic/category and difficulty where supported by verified content.
- [ ] Confirm current official formal examination structure from authoritative sources.
- [ ] Implement separate formal mock assessment mode.
- [ ] Configure sections, question allocations and pass rules.
- [ ] Store immutable section and overall result breakdown.
- [ ] Test scoring, expiry, resubmission and entitlements.
- [ ] Verify sufficient licensed, quality-controlled content for each mode.

**Exit:** Practice and formal mock assessments operate with distinct rules and auditable results.

### Milestone 6 — Commercial and release readiness

- [ ] Approve commercial plans and prices.
- [ ] Implement Google Play Billing and server-side purchase verification.
- [ ] Verify free and paid entitlement lifecycle.
- [ ] Complete Android packaging and device QA.
- [ ] Complete privacy/security review and support processes.
- [ ] Configure approved hosting, domain and SSL.
- [ ] Complete backup, monitoring and operational checks.
- [ ] Obtain explicit deployment approval.
- [ ] Execute release checklist and rollback plan.

**Exit:** The product is ready for controlled pilot/launch with support, security and commercial workflows verified.

---

## 7. What is deliberately not required for the 2–3 day POC

These are not allowed to delay the first working proof of concept unless a dependency directly blocks the learner test journey:

- Google Play Billing and final subscription pricing.
- Full Android packaging and store publication.
- Every question from the source paper.
- Full school custom-domain routing and SSL.
- Automated school email sender setup.
- Full analytics/reporting suite.
- Every formal examination section and official exam simulation.
- Bulk migration of the full historical question bank.

Do not cut security, answer-key integrity, source accuracy or server-side scoring to meet the POC date.

## 8. Immediate blockers and risks

1. **Migration reconciliation:** the live Supabase history and repository migration versions are not yet safely reconciled. Do not run a blanket migration push.
2. **Live security hardening:** branch migrations are prepared for school membership/role controls and instructor scope, but have not been applied.
3. **Content readiness:** 125 questions are draft transcriptions, not a verified question bank. Q55, Q63, Q85 and Q106 require special review.
4. **Test data:** the last recorded live audit showed one question, four options, no test templates and no learner test sessions/submissions. Recheck before any approved test setup.
5. **Email:** provider secrets and delivery have not been verified; do not claim email verification/reset is operational until tested.
6. **Assessment specification:** formal examination counts and section thresholds must be verified before implementation as official rules.
7. **Environment:** branch code and green CI do not mean pending migrations, Edge Functions or features are installed in the connected Supabase project.

## 9. Non-negotiable execution rules

- No production or preview deployment without Luxolo's explicit approval.
- No Supabase migration, schema change or live data import without explicit approval for the exact action.
- No live question import before source review and answer-key verification.
- No invented or inferred correct answers.
- No publishing draft/unverified questions.
- No use of real learner personal data for destructive tests.
- Do not build or maintain a separate Coki application. Coki-specific work belongs in the shared Ekhaya K53 product as its first pilot tenant; any pilot activation or external release still follows the explicit approval gates.
- Do not merge unrelated projects or introduce unnecessary migrations.
- Every milestone report must include commit SHA, exact tests run, CI/security status, live-vs-branch distinction, blockers and next acceptance criteria.

## 10. Milestone tracking format

Update this document after each milestone. Use the following statuses consistently:

- `NOT STARTED`
- `IN PROGRESS`
- `IMPLEMENTED IN BRANCH`
- `BLOCKED`
- `VERIFIED IN TEST ENVIRONMENT`
- `APPROVED FOR RELEASE`
- `RELEASED`

A milestone is complete only when its exit criteria are met and evidence is recorded. Never change an item to complete solely because code was committed.

### Milestone evidence log

| Date | Milestone / capability | Status | Commit SHA | Test evidence / link | Blocker / approval |
|---|---|---|---|---|---|
| 2026-12-16 | Repository foundation, learner assessment and content-authoring baseline | Implemented in branch; live release and E2E verification outstanding | `b89127de7ab13930e82c7f37bd9fcc1487836b4c` | CI and security scan passed on this SHA | Live migration reconciliation and verified content remain outstanding |
| 2026-12-16 | Assessment engine architecture plan | Documented in branch; implementation outstanding | `60059b64f64e9beb3782bb26fb20ae8af2ea61e5` | Architecture plan committed | No live schema changes authorised |
| 2026-12-16 | Full milestone audit against fixed execution plan | M0 in progress/blocked; M1 outstanding; M2–M3 partially implemented but unverified; M4–M6 outstanding | `dd57f99c1c3d57dee90519500f7ba96e8f533022` | K53 CI run `49732257450` and security scan `49732257525` passed on this SHA; read-only Supabase audit: 2 schools, 2 memberships, 1 content version, 3 categories, 1 question, 4 options, 0 test templates, 0 sessions, 0 submissions | 29 repository migrations vs 16 live records; 14 branch migrations pending and one live-only migration record; school/membership privilege hardening outstanding; no live changes authorised |
| 2026-12-16 | Migration/security baseline recheck | Documentation refreshed; M0 still blocked | `d10da9aab21ad09e9db147bb40b9d66362c61f90` | Reconciliation report updated with 29/16 migration counts, current data counts and advisor findings | Need exact effect-by-effect migration reconciliation and approval before applying pending changes |


---

## 11. Current project objective

**First objective:** within 2–3 days, prove that a learner can complete a real, reviewed K53 practice assessment and receive a correct server-generated result in a controlled test environment.

**Second objective:** immediately after the POC, finish learner login/account workflows and platform administrator functions so the product can be operated without manual database intervention.

**Pilot objective:** configure Coki's Driving School as the first tenant and demonstrate the agreed Coki scope using shared platform capabilities. The pilot must include school branding, learner and administrator accounts, digital K53 learning materials, practice and timed assessments, configurable learning-time/access controls, offline payment recording, learner progress reporting and mobile-friendly access. These are platform capabilities, not one-off Coki features.

**Longer objective:** onboard additional schools using the same tenant model, verify cross-tenant isolation and role permissions, expand the verified question bank, complete formal mock examinations, and prepare commercial release.

This document is the canonical Milestone-by-Milestone Execution Master Plan for Ekhaya K53. It combines product scope, capability acceptance criteria, execution order, milestone checklists and evidence tracking. Update this same document after every milestone; do not create competing plans or conflicting scope lists.


## 2026-12-16 M0 follow-up — live policy reconciliation

- Confirmed directly from live `pg_policies`: school membership updates still use broad manager/platform-admin predicates and do not enforce the branch's self-role-change / owner-role protections.
- Confirmed directly from live `pg_policies`: instructor visibility on test sessions and answers remains school-wide via `private.has_school_role(... instructor ...)`; the branch migration's explicit learner-assignment check is not live.
- Confirmed the branch migrations `20261216181000_k53_school_membership_role_hardening.sql` and `20261216183000_k53_instructor_assessment_scope_hardening.sql` address these exact gaps. Both remain unapplied; approval is required before any live DDL.
- Security advisor recheck: 12 authenticated-executable SECURITY DEFINER functions (review individually; no blanket revoke), leaked-password protection disabled (owner review required), and private answer-key RLS/no-policy finding (intentional mediated access).
- Push CI and security scan both passed on commit `3b48a5ac6403cfb88fb71ea8a2d2dab2780c35fe` (runs `49735108375`, `49735108379`). This is commit-specific evidence only.
- M0 remains blocked by unresolved authoritative source/effect for live-only `restrict_platform_owner_bootstrap` and incomplete object-by-object comparison of the 15 foundation migrations. Do not run `supabase db push`.
- No live schema, migration history, Auth configuration, content, Edge Functions, or deployments changed.


## 2026-12-16 M0 follow-up — foundation schema effects

- Read-only live catalogue comparison corroborated the principal foundation tables, inspected columns/defaults/nullability, primary/unique/check/foreign-key constraints, expected auth-user and school-created triggers, private answer-key table key/FK, question-media caption, import history table and named FK indexes.
- This is schema-effect corroboration, not byte-for-byte proof of applied SQL. Foundation reconciliation remains blocked by the unrecovered live-only `restrict_platform_owner_bootstrap` migration, the unresolved policy-hardening alias and incomplete per-function/grant comparison.
- No migration ledger, database DDL, Auth configuration, content, Edge Function or deployment was changed.


| 2026-12-17 | Learner workspace fallback and release-contract regression; PDF import safe-wording assertion corrected | Verified in branch | `faddfefbc0cbcaa842f0c9e7642c152c0f1ca325` | CI run `49999470131` PASS: build, unit/contract tests, PostgreSQL migration/contracts, real browser-to-PostgREST-to-PostgreSQL learner journey, one server result/entitlement debit, learner browser E2E and Edge Function type-check. Security scan `49999470125` PASS. | Role lookup remains fail-closed for admin privilege; learner membership resolution proceeds independently. Branch-only; no live Supabase changes or deployment. M0 live migration/security reconciliation, reviewed content and real email delivery remain blockers. |


| 2026-12-17 | M3/M4 school-role and instructor-assignment security regression contracts | Verified in branch | `17828b99ea67403085dcffbf0dd21166ea78ee60` | CI `50001069081` PASS: npm tests/build, replayed migrations/PostgreSQL contracts, browser-to-PostgREST learner journey and exact single-result/entitlement debit check, learner browser E2E, Edge Function type-check. Security scan `50001069015` PASS. | Added test contracts for school status/column grants, membership role boundaries and instructor-only assigned learner assessment visibility. Branch-only. Live RLS drift remains confirmed and requires explicit approval before applying migrations. |


| 2026-12-17 | Expanded M4 RLS acceptance: platform-admin cross-school visibility and learner self-data/privacy boundaries | Verified in branch | `1f58d3e0d3548b745d6d60beb8e67605cf1e6d6f` | K53 CI run `50090895486` PASS; security scan `50090895630` PASS. | Added synthetic regression assertions for platform-admin membership oversight, learner own membership visibility, and blocking unrelated learner membership/profile enumeration. Branch-only; M0 migration reconciliation, live security application, reviewed K53 content and real email delivery remain open. No live changes or deployment. |


| 2026-12-17 | Integrated learner assessment journey rendering race | VERIFIED IN TEST ENVIRONMENT | `1cc90b38a9add8044d99c5641dce83c38f745e0c` | K53 CI run `50110608930` PASS: build, unit tests, PostgreSQL migration/contracts, real browser → PostgREST → PostgreSQL learner journey, one server result/entitlement debit, learner browser E2E, Edge Function type-check. Security scan `50110608976` PASS. | Test waits for visible practice-test card after learner library renders, eliminating premature assertion. Branch-only. M0 live migration/security reconciliation, reviewed official K53 content, real email delivery, and live approval remain open. No live changes or deployment. |


| 2026-12-19 | First pilot school → verified student invitation → assigned practice test → server-scored result acceptance | VERIFIED IN DISPOSABLE CI; live pilot blocked | `feature/first-school-first-student-test-20261219` | Added disposable PostgreSQL acceptance script `supabase/tests/k53_first_school_first_student_test_acceptance.sql` and wired it into `scripts/k53-ci-postgres-contracts.sh`. Corrected SQL exception quoting in commit `6589c62`. Full K53 CI run `50541733009` / run #602 PASS: PostgreSQL migration replay and acceptance, learner browser E2E, Edge Function type-check, public practice browser journey, unit tests and application build. | Synthetic journey validates owner membership provisioning, invitation acceptance, learner membership, school test assignment, school-scoped session, server scoring and owner visibility of persisted result in disposable PostgreSQL. This is not live Supabase parity: the unrecovered live-only migration is omitted and auth/storage are test stubs. No real email/Auth delivery, live migration, Supabase changes, merge or deployment. Synthetic question fixture is not verified K53 content. Live migration reconciliation, reviewed content and explicit release approval remain required. |


## 2026-12-19 M0 follow-up — fresh read-only migration ledger comparison

- Rechecked the connected project `uokpkonbobxsmhfkdxug` (`ekhaya-k53-platform`, ACTIVE_HEALTHY) using Supabase's migration-list operation and compared it with the active pilot branch `feature/first-school-first-student-test-20261219`.
- Repository contains 45 migration files; the live migration ledger reports 17 entries. The live-only entries are `20261215175029_restrict_platform_owner_bootstrap` and `20261219183232_k53_school_scoped_content_and_school_status_rpc`. The third naming discrepancy is same-version policy cleanup: repository `20261215175005_k53_policy_hardening` vs live `20261215175005_k53_rls_policy_lint_cleanup`.
- 31 repository migration files are not recorded as applied live. This includes school/invitation/instructor assignment, school content authoring, role elevation and hardening, saved answer/session recovery, and individual school test assignment/RLS migrations. This is a ledger comparison only: it does not prove each migration's effects are absent, nor establish that the migrations are safe to apply in sequence.
- **Next gate:** perform object-by-object read-only comparison of the 31 branch-only migration effects against live tables, columns, constraints, grants, policies, functions and triggers; recover the source/effect of the live-only bootstrap migration; then produce a reviewed, ordered reconciliation plan with rollback/validation steps.
- The migration list operation and GitHub branch inspection were read-only. No migration, SQL write, Auth/configuration change, data change, merge or deployment was performed. M0 remains BLOCKED; first-school live pilot is not approved.

| 2026-12-19 | Fresh read-only repository/live migration ledger comparison | BLOCKED — reconciliation plan needed | Pending documentation commit | Supabase migration ledger: 17 entries; branch migration files: 45; 31 branch-only, 2 live-only, 1 same-version name mismatch | Ledger status alone is not effect-level parity. No live changes or deployment. |


## 2026-12-20 M0 read-only effect audit — first reconciliation blockers identified

Connected live Supabase catalog inspected read-only for relevant tables, columns, constraints, table grants, RLS policies, functions and triggers. Compared key branch migration SQL against the live catalog.

### Findings
- Live schema has `schools`, `school_memberships`, school-scoped `questions.school_id` and `test_templates.school_id`, and school-aware `test_sessions.school_id`. The recorded live school-scope migration has therefore created at least these core objects.
- **Live catalog does not contain `public.school_test_learner_assignments`**, while branch migrations `20261219190000_k53_school_individual_test_assignments.sql` and `20261219191000_k53_school_content_individual_assignment_rls.sql` require it. This blocks the current learner-specific assignment flow on live DB until reconciled.
- Live catalog inspection surfaced authenticated grants including `TRUNCATE`, `TRIGGER`, and `REFERENCES` on school/content tables (and some anon grants), while migration scripts focus on RLS policy boundaries. These table privileges need an explicit least-privilege review; RLS does not substitute for appropriate table grants.
- The original live-only bootstrap migration `20261215175029_restrict_platform_owner_bootstrap` is still not present in repository history/path. Its intended security behavior must be reconstructed from trusted history or live function/policy state before any replacement is proposed.
- The live schema currently exposes the existing school role/status functions and policies, but this catalog snapshot alone does not validate their complete function bodies or end-to-end role behavior.

### Safe next sequence
1. Recover and review bootstrap migration semantics.
2. Generate an object-level diff for every missing branch migration, including SQL function bodies, RLS policy predicates, table/sequence/function grants and indexes.
3. Draft a reconciliation migration bundle and disposable-DB replay/acceptance test; do not mark live ledger versions applied by hand or blindly replay DDL.
4. Validate in disposable PostgreSQL and obtain explicit approval before any live migration or security grant change.
5. After approved live reconciliation, run real owner/student invite, assignment, learner session, score/result, email and cross-tenant isolation tests.

Read-only catalog queries only. No live DDL, data, Auth settings, migration ledger, deployment or merge changed.

| 2026-12-20 | Live catalog effect audit and reconciliation blockers | BLOCKED — remediation bundle/test needed | Pending documentation commit | Found live school assignment table absent; broad grants require least-privilege review; bootstrap migration source unrecovered | No live changes; approval required for any production DDL/security changes. |


## 2026-12-20 M0 follow-up — live policy/function effect comparison

A further read-only query captured live policy predicates and the full definition of the school-status SECURITY DEFINER RPC. This confirms additional concrete differences from the pilot branch's proposed school/learner assignment hardening:

- Live `content_versions_read_published_or_admin` still exposes every published version without the branch's school-content marker/assignment predicate.
- Live `questions_read_published_or_admin` still permits approved questions from published content versions without the branch's explicit shared-content-only predicate, and school questions are manager-scoped; the individual-assignment exception is absent.
- Live `test_templates_read_published_or_admin` still permits all published templates, including school-scoped templates, without learner assignment gating.
- Live `test_template_questions_read_published_or_admin` exposes questions linked to any published template, without checking school or learner assignment.
- Live `question_options_read_published_or_admin` and `question_media_read_published_or_admin` permit access through approved/published questions, but their captured predicates do not contain the branch's school-manager or learner-assignment conditions.
- Live `school_memberships_update_manager` uses manager/platform-admin `USING` and `WITH CHECK` predicates without the branch's explicit self-role-change and owner-role protections. Existing instructor membership SELECT remains school-wide through `private.has_school_role(... instructor ...)`.
- Live `test_sessions` and `test_submissions` SELECT policies allow school owner/admin/instructor access at school scope; the branch's instructor-to-assigned-learner limitation is not reflected in these live predicates.
- Live `public.k53_admin_set_school_status(uuid,text)` is SECURITY DEFINER with an empty search_path and checks authenticated platform-admin status, validates status values, updates the school and writes an audit event. The observed ACL lists postgres and authenticated execution. This function's current body is known from the catalog, but it does not recover the missing bootstrap migration source or establish whether that bootstrap's protections are represented elsewhere.

**Reconciliation implication:** This is not just a missing assignment table. Live policy predicates are materially behind the branch's tighter tenant/content/learner restrictions. Do not treat a table-creation-only patch as a safe fix. The full migration bundle must include reviewed function/policy changes and exact privilege review, then be replayed and tested in disposable PostgreSQL before any separate explicit live approval.

The catalog query was read-only. No live database, auth, content, migration ledger, merge or deployment was changed.


## 2026-12-20 — bootstrap recovery and privilege audit continuation

Follow-up read-only checks were performed against the connected live Supabase project and repository history:

- Searched the repository branches and commit history for the live-only migration `20261215175029_restrict_platform_owner_bootstrap` and bootstrap-related commit messages. No source file or matching commit was recovered from the connected repository.
- Read the current live definitions of `private.is_platform_admin()` and `private.can_manage_school(uuid)`. Both are SECURITY DEFINER functions with empty search_path, and their captured ACLs allow postgres and authenticated execution. `is_platform_admin()` checks platform_user_roles for platform_owner/content_admin/support_admin. `can_manage_school()` checks school ownership or school_owner/school_admin role.
- The current live `k53_admin_set_school_status(uuid,text)` body is available from the prior catalog query; it checks platform admin, validates allowed statuses, updates the school and records an audit event.
- A read-only `information_schema.role_table_grants` audit confirms numerous unwanted anon/authenticated table privileges in the live schema, including TRUNCATE, TRIGGER, REFERENCES; some school/content tables also have direct INSERT/UPDATE/DELETE/SELECT grants. This is a privilege baseline issue to explicitly remediate and regression-test, not a RLS-only concern.

**Still unresolved:** the original bootstrap migration semantics and intended object list are unavailable in this repository/history. Live catalog evidence is not enough to safely reconstruct it. No replacement migration is being guessed or applied. A complete live-safe reconciliation must be prepared from an authoritative migration artifact or verified desired-state specification, then tested against disposable Supabase-compatible PostgreSQL and separately approved for live application.


## 2026-12-24 — Milestone 1: Test-paper import and question-bank draft workflow

**Milestone status: COMPLETE — PENDING LIVE ADMIN ACCEPTANCE TEST.** Implementation and automated release gates are complete; the remaining item is the authenticated live admin test of upload → extraction → review/edit → per-question image upload → save to question bank → refresh/persistence, plus role/tenant boundary confirmation. This pending test is explicitly tracked as acceptance verification, not unfinished implementation.

- PDF/DOCX import and extraction review UI implemented; editable/remove question controls, add/remove options (2–6), editable question numbering, source-page/unverified-answer-key labeling and per-question image upload are present.
- Import draft RPC and supporting migration deployed/applied; rollback-only live SQL verification confirmed draft creation, three options, draft status and no answer-key leakage.
- Supabase Edge Function `k53-ai-import-test` deployed and active with JWT verification enabled.
- Render pilot UI deployed successfully at `https://ekhaya-k53-live-pilot.onrender.com`.
- CI run `51519029148` PASS on commit `2d528e7bacb50cee8daa658f2e99946b9e019ffa`: build/unit tests, PostgreSQL contracts, browser-to-PostgREST-to-PostgreSQL learner journey, learner browser E2E, public practice E2E and Edge Function type-check.
- Security scan run `51519029146` PASS.
- Live authenticated admin document-upload/review/save/persistence and cross-role/tenant acceptance test remains pending; do not represent that manual test as passed.


## 2026-12-24 — Milestone 2: Source-driven question generation and regeneration

**Status: IMPLEMENTED IN BRANCH — CI AND STAGING ACCEPTANCE PENDING.** This scoped Milestone 2 is the next test-paper workflow increment requested by the product owner; it does not replace the broader learner-account Milestone 2 in the original platform master plan.

Acceptance scope:
- [x] Admin can enter generation / regeneration instructions in the import workflow.
- [x] Upload PDF or DOCX source material; document is prepared and retained in the current workflow state for repeat generation.
- [x] Generate questions from the uploaded source using the admin's prompt.
- [x] Revise instructions and regenerate from the same retained source without re-uploading.
- [x] Review/edit generated question wording, numbering, options and explanations; select/remove questions and attach question images.
- [x] Save selected reviewed output as final draft questions in the existing question bank, with source reference, duplicate detection and no imported answer keys.
- [x] Edge Function prompt rules now distinguish faithful extraction from source-grounded regeneration; source material is untrusted, no embedded instructions are followed, and regeneration must not invent unsupported facts or correct answers.
- [x] Added contract coverage for retained source, generate/regenerate actions, revised prompt payload, final-draft save and safety rules.

Implementation commits:
- UI generation/regeneration: `f0a7bd762252466dec982eed1e96f37cb371e94d`
- Source-grounded Edge Function instruction update: `0d5ffbfaec0db72bfb1067eab95c06b59c6c3fc4`
- Workflow contract tests: `31d9e6eaacb5998b6f672dac3d0f294e56414c75`

CI: `51520547377` and security scan `51520547356` triggered for latest commit; results pending at time of this entry. The updated Edge Function source is committed but not redeployed to the connected live Supabase project; no production/live deployment was performed for this milestone.

### Milestone 2 CI follow-up — 2026-12-24

- Fixed the sole failing assertion in the source prompt contract: explicitly prohibit correct-answer inference even if source pages use red highlighting or other answer marks. Commit: `dd809ae1295f5f7637afa0c7dae698a715f26f01`.
- Previous CI run `51520547377` reported 94/95 unit/contract tests passing; the failing check was this prompt-wording assertion. Edge Function type-check, learner browser E2E and public practice E2E passed; PostgreSQL learner journey was still in progress when inspected.
- Revalidation on the corrected commit is required before Milestone 2 can be marked CI-verified. Staging deployment and authenticated end-to-end acceptance are still pending. No live Supabase deployment or Render deployment made.


## 2026-12-24 — Milestone 7: Pilot hardening, isolation, navigation and release smoke

**Status: IMPLEMENTED IN M7 BRANCH — AUTOMATED VERIFICATION PENDING; RENDER RELEASE BLOCKED UNTIL EXPLICIT APPROVAL.**

Scope:
- Added M7 contract tests for the main platform navigation and expected workspace/control surfaces.
- Added checks that school dashboard reads and result queries are school-bound, school operational controls are role/status-gated, and instructor views originate from explicit instructor-to-learner assignments and remain school-scoped.
- Added a cross-tenant SQL acceptance contract requiring school A learners and owner to be denied visibility/access to school B membership, test, assignment and test-start routes. Existing disposable PostgreSQL first-school/first-student acceptance script contains the two-school negative checks and is wired into migration-replay CI.
- Added UI-control checks for learner profile edit, sign out, test start/previous/next/submit, school settings/refresh/learner assignment/results and test authoring/publishing/assignment controls, including submit gating and error-state coverage.
- CI workflow now triggers on the M7 branch.

Release gates:
- [ ] CI green on the final M7 commit (unit/contracts, build, migration replay + PostgreSQL tenant isolation, browser E2E, public practice E2E, Edge Function type-check).
- [ ] Confirm designated Render pilot service/branch and verify successful deployment without altering production.
- [ ] Post-deploy smoke: app loads; sign-in/role routing; platform navigation; school A and school B boundaries; school dashboard/instructor results; learner assigned test start/resume/answer save/submit/result/review; question and option images; mobile layout; no console/network blocking errors.
- [ ] Record authenticated staging/pilot evidence and close any defects found.

**No Render deployment or live Supabase migration was triggered by the M7 branch work.** Deployment is still gated by the previously recorded explicit APPROVE requirement; user request to include deployment does not substitute for that exact approval phrase. CI/static contracts do not count as live isolation or post-deploy smoke acceptance.
