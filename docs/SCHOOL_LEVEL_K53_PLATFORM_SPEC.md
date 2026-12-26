# Ekhaya K53 — School-Level K53 Learning Platform Specification

**Scope:** Build a reliable multi-school learning and test-preparation platform. Every school has a private workspace and learner roster; Ekhaya centrally maintains shared K53 curriculum and content. Schools can supplement shared material with their own content.  
**Reference benchmark:** K53 South Africa learner practice (section-based learning, licence-code-aware question pools, timed mock exams, road-sign library, learner progress); school LMS best practice (school/instructor roles, assigned learning, completion and learner-level reporting). This specification describes capabilities, not copied third-party content or branding.

## Product principles
1. One platform, multiple isolated schools. School A must never read or mutate School B's learners, assignments, results, staff or private content.
2. Shared central curriculum plus optional school-owned material. Shared content is versioned and published by platform admins; schools cannot silently edit central published material.
3. Learners can belong to a school and see only content and assignments available to their licence code, enrolment and school.
4. Clear, resilient user workflows. Save operations show validation, saving, success or actionable error; prevent duplicate submissions; retain form values after recoverable failures.
5. Mobile-first, accessible, low-bandwidth friendly; image optimisation and resumable progress where feasible.
6. Separate study/practice feedback from formal assessment; secure answer keys and scoring server-side.
7. Do not claim official government/DLTC affiliation, guarantee a pass, or present school completion certificates as official licences.

## Reference content structure
- Main syllabus categories: Rules of the Road; Road Signs, Signals and Road Markings; Vehicle Controls.
- Support centrally managed subcategories and school-created categories, with ordering and active/archive status.
- Licence-code applicability: motorcycle (Code A1/A), light vehicle (Code B/EB), heavy vehicle (C1/C), articulated (EC1/EC), plus shared content. Confirm mapping against the school’s selected licence code before assigning.
- Content item types: lesson/study note; question; road-sign/visual reference; practice set; test template.
- Question authoring: question prompt, category/subcategory, licence-code applicability, optional single image/diagram, question format, answer choices, correct answer key, draft/review/published status, content version and author/audit metadata. Keep explanation optional or absent from the simple authoring flow per owner request. Support single-correct MCQ and statement/combination questions (i, ii, iii plus combination options). Validate exactly one correct choice unless the selected format explicitly supports multiple correct choices. Images need preview, file type/size validation, upload status and replace/remove controls.
- Question list: search, filter by category/code/status/version, pagination, edit, preview, duplicate detection and safe archive/delete for drafts. Published questions should not be destructively edited when already used in assessments; create a new revision instead.
- Save is a real database operation with visible loading/success/error and retry. Never display “Saved” optimistically before server confirmation.

## Learner experience
- Learner home: assigned work, continue learning, progress by section/category, recent results and next recommended study activity.
- Study library: structured lessons, text/illustrations, searchable road-sign library, vehicle-controls reference, category navigation and code-specific material.
- Practice: category drill, fixed reusable test sets, random practice, immediate feedback mode, answer review, saved/bookmarked questions and retry wrong questions.
- Mock exam: configurable timed test, exam-like navigation, unanswered question indicator, confirm submission, no feedback/answer-key exposure until submit; score by section and overall, show pass thresholds only when configured from validated source.
- Result page: score, correct/incorrect/unanswered, section/category performance, history/trend, review access according to school/test rules and suggested revision.
- Progress: lessons completed, practice volume, accuracy by category, mock attempts, last active and readiness indicator. Readiness must be a transparent rule/indicator, not a pass guarantee.
- Learner can resume interrupted study/test according to assignment and test policy; assessment timer and answer state should be persisted securely.

## School workspace
- Dashboard cards: learner total/active, completion, recent activity, test attempts, average score, category weaknesses and learners needing attention.
- Learner roster: add/import/invite, licence code, enrolment status, assigned instructor, learning progress, scores, last activity and learner detail view.
- Assign learning: central or school material, category practice, fixed test, mock exam, due date, attempt limit, availability window and completion requirements.
- Instructor tools: instructor invites, assigned learner groups, notes/feedback and permission-scoped reporting.
- School owner/admin: staff roles, learner access, school branding, schedules and school-specific material; school-level settings must not override central content or platform security.
- Reports: learner detail, cohort summary, CSV export with role checks, date filters and audit log.
- Alerts: learner inactive, assignment due/overdue, low category score, completed course/test. Notifications should be configurable and not spam learners.
- School dashboard must be functional with real database data, clear empty/loading/error states, and no placeholder KPI values.

## Roles and permissions
- Platform admin: manage schools, central curriculum, question bank, content versions, platform policies and audit.
- School owner: manage own school, staff, learners, assignments and school content.
- School admin: manage roster/assignments within granted school permissions.
- Instructor: assigned learner cohorts, teaching content, learner progress and permitted results.
- Learner: own profile, assigned study/tests and own results only.
- Enforce authorization in database RLS and server-side operations, not only frontend route hiding. Test cross-tenant access explicitly.

## Assessment and scoring
- Templates define code, sections, question count or fixed pool, selection rules, duration, section pass thresholds, total threshold, attempt rules and published version.
- Random selection must avoid unintended duplicate questions and respect category/code/version constraints.
- Persist assessment instance, learner, school, start/end, attempt state, answer selections, submission, score and per-section result.
- Correct answers must not be returned in learner payload before allowed review.
- Scoring and pass/fail must be server-side and repeatable; retain the version of questions/template used for each attempt.

## Reliability, privacy and operations
- Database migrations are reviewed and repeatable; foreign-key behavior for version/question deletion is safe.
- Backups, restore test, audit events, rate limits, upload constraints and privacy-conscious retention.
- Loading, empty, success and error states on every critical screen.
- Test automated flows: school isolation; role access; create/edit/save question; categories; image upload; publish/version; assign content; learner practice; timed mock; scoring; results; learner dashboard; school reporting.
- Accessibility: keyboard navigation, visible focus, labels, readable contrast, screen-reader names and responsive layouts.
- Performance: paginate large question/learner lists; indexes for tenant, category, code, status, assignment and attempt queries.

## Delivery sequence (build on existing components; do not duplicate)
### Phase 0 — audit and stabilize
Map current routes/components, database schema/RLS, actual deployed commit and existing feature behavior. Create a feature matrix with implemented / partial / missing / broken and acceptance tests. Fix current Question Bank Save/category/image/combination question issues first.
### Phase 1 — content foundation
Question/category CRUD, simple authoring, images, code applicability, combination-question format, secure answer key, draft/review/publish, revisions, safe version preview/delete and importer validation.
### Phase 2 — central study library
Lessons, sign library, vehicle controls, category/subcategory hierarchy, code-aware visibility, school supplemental content.
### Phase 3 — learner study and practice
Learner home, category practice, fixed/random drills, review wrong answers, progress, bookmarks and resume.
### Phase 4 — exam engine
Test templates, timed mock exams, server-side scoring, section results, history and exam-safe answer handling.
### Phase 5 — school operations
Roster/invitations, instructors, assignments, dashboard, learner detail, alerts and reports.
### Phase 6 — security and customer readiness
Tenant/role audit, cross-school negative tests, accessibility/performance, backups, onboarding, support diagnostics and school pilot acceptance.
Each phase closes only with evidence from automated tests and a working staging walkthrough. No production deployment without explicit APPROVE.

## Acceptance criteria
- A school admin can create a learner, assign code-appropriate content/test, and see their progress without platform-admin intervention.
- A learner can study a category, practise, sit a timed mock and see a saved section-by-section result.
- A school can manage its own instructors and school-created material without seeing another school's data.
- Central published content can be revised and versioned without corrupting prior test results.
- Admin can create a simple or combination MCQ, attach an image, assign category/code and save; after refresh it remains intact and is usable in practice/test.
- Critical workflows have automated tests; staging build and functional checks are green before pilot readiness is declared.
