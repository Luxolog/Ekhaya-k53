# Ekhaya K53 — Repository Structure and Scope Reconciliation

**Date:** 2026-12-19  
**Execution branch:** `work/school-onboarding-and-test-admin-20261219`  
**Repository:** `Luxolog/Ekhaya-k53`

## Verified repository state

The branch tree currently contains:
- `.github/workflows/ekhaya-security.yml`
- `README.md`
- `docs/implementation-plan.md`
- `docs/subscription-rules.md`
- `docs/SCHOOL_ONBOARDING_AND_TEST_ADMIN_EXECUTION.md`
- `supabase/tests/k53_m1_runtime_acceptance.sql`

The README and implementation plan define Ekhaya K53 as a standalone Android learner's-licence practice app with a planned `app/`, `web/`, and `backend/` structure. The current branch tree does not contain those application directories, school admin UI, or application/backend source code.

## Scope conflict

The recently approved execution slice describes a Supabase multi-school admin product with platform-owner school onboarding, central question-bank authoring, test publishing and school assignment. That scope is not aligned with the repository's documented Android learner MVP, and the current tree does not provide code surfaces to implement it.

Do not build a second architecture or invent route/file names to force the school-admin slice into this repository. Confirm which product/repository is canonical for multi-school driving-school administration before coding that feature.

## Safe work completed

- Execution branch and phased delivery plan retained.
- Repository tree and implementation plan inspected.
- No live database changes, migration pushes, merges or deployments performed.

## Next engineering gate

1. Confirm whether this repo is meant to remain the standalone Ekhaya K53 Android learner app or become/contain the multi-school administration platform.
2. If the Android app is the current target, proceed with M1 source/content audit and project foundation in this repository.
3. If school administration is the target, identify its canonical repository and staging environment first; then inspect its actual code and schema before implementing onboarding and test administration.
4. Keep live data intact. Any production migration or deployment requires separate explicit approval.

## Acceptance for this reconciliation

- Product and repository ownership are unambiguous.
- No duplicate platform or competing schema is created.
- Implementation starts against existing source and staging, not guessed files.
