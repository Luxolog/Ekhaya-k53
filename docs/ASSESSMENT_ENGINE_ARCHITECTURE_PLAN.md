# K53 Assessment Engine — Architecture Decision & Implementation Plan

Status: development design only; not applied to the live database.
Repository: `Luxolog/Ekhaya-k53`
Branch: `foundation/supabase-central-k53`

## Objective

Support two distinct assessment experiences without mixing their rules:

1. **Practice and revision** — configurable question count, topic/category focus, repeatable learning and feedback.
2. **Formal mock examination** — an explicitly versioned examination blueprint, section allocations, section-specific pass thresholds, overall pass rule, duration and auditable scoring.

Do not represent a formal examination as a practice test with a different title.

## Verified current implementation findings

The development branch currently has the following constraints:

- `test_templates` has one `category_id`, one `pass_mark_percent` and one `duration_minutes`.
- `test_template_questions` associates questions to a template with display order only; there is no section assignment.
- `k53_admin_create_test_template` validates one category and requires the selected questions to belong to that category.
- `k53_admin_publish_test_template` rechecks question approval, content version, category, four options and one answer key.
- The learner UI labels all available templates as practice tests.
- The current release contract contains an exactly-70-question rule.
- `k53_submit_test` calculates one overall percentage and compares it with the template's single pass percentage.
- The learner review RPC returns question-level feedback but no section score breakdown.

These constraints mean a reliable multi-section examination cannot be implemented by changing only the 70-question constant.

## Proposed model

### Assessment mode

Add an explicit mode to test templates:

- `practice`
- `formal_mock`

Existing templates must be backfilled to `practice` so existing behaviour is preserved.

### Section blueprint

Add a child table for ordered assessment sections. Each section should record:

- template ID
- stable section code
- display title
- order
- question count target
- section pass threshold (count-based or percentage-based, chosen explicitly)
- optional category mapping

Associate each template question with exactly one section. Enforce uniqueness of question within a template and prevent section/template mismatches.

### Formal examination rules

Do not hard-code question totals or pass thresholds until the currently applicable official South African learner's licence examination specification has been confirmed against an authoritative, current source and recorded in a separate source register.

The previously discussed 28/28/8 allocation and 22/23/6 section pass counts are **provisional research findings, not yet an approved product rule**.

A formal template may only be published when:
- every required section exists exactly once;
- every section has its required number of questions;
- every question is approved and belongs to the template's published content version;
- every question has exactly one verified answer key;
- each question is assigned to exactly one section;
- section and overall pass rules are complete and valid.

### Scoring and result storage

Keep the server authoritative. Extend submission scoring to calculate:
- overall correct count and percentage;
- per-section correct count, total and pass/fail;
- formal assessment pass only when all configured section rules and the overall rule are met.

Persist the section breakdown with the submission so later content edits cannot change a learner's historical result. Review RPC must return this saved breakdown.

### Learner experience

- Clearly label Practice and Formal Mock Examination.
- Practice results show overall score and learning feedback.
- Formal mock results show overall outcome plus each section's score and pass status.
- Keep server expiry, answer ownership validation, entitlement accounting and one-time submission guarantees.

## Required implementation sequence

1. **Source validation:** verify the formal exam structure and thresholds against current official documents. Record title, issuing authority, publication/effective date and exact page/section. If not verifiable, keep formal blueprint configuration disabled.
2. **Additive schema migration:** assessment mode, section definitions, question-to-section assignment and immutable result-section snapshots. Backfill existing templates as practice.
3. **Admin RPC hardening:** create/edit/publish validates the complete blueprint at the database boundary. Maintain admin-only execution.
4. **Admin UI:** configure mode, sections, allocations and pass rules; show validation errors before publish.
5. **Learner UI:** distinguish modes and render section results for formal mock assessments.
6. **Automated tests:** mode separation, legacy template compatibility, section counts, duplicate assignment, missing answer keys, invalid thresholds, section scoring, expiry, resubmission idempotency, entitlement atomicity and RLS.
7. **Release review:** verify exact commit CI/security, inspect migration diff and prepare a separate approval request before any live migration or deployment.

## Non-negotiable safety gates

- This document does not authorize applying migrations.
- No live question imports or answer-key changes.
- No deployment or preview deployment.
- Do not change Coki Driving School or any other Ekhaya project.
- Do not infer correct answers from red highlighting, road-rule familiarity or incomplete source text.
- Preserve the current 70-question practice contract until the new modes are implemented and regression-tested; do not silently reinterpret existing templates.
