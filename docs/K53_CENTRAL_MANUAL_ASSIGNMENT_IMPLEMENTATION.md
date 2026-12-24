# Central Study Manual + School Assignment

## Added database foundation
- Centrally managed manual, chapter and media/diagram library with draft/review/published/archived lifecycle.
- Rights/source metadata to prevent publication of reference-only or permission-pending material.
- School assignment records: schools enable a published central manual; they do not edit the canonical master.
- Learner chapter progress tied to active membership and an assigned published manual.
- RLS policies for platform administrators, school managers and same-school active learners.
- Published manual/chapter reads and learner progress require rights-cleared (`original` or `licensed`) manual status; permission-pending/reference-only content stays unavailable to learners.

## UI integration status
Content Manager authoring, School Dashboard manual assignment picker and Learner Study Centre UI are included in PR #17. They remain unvalidated against the live project until the migration is applied in an approved test environment. Existing central test bank and school-owned practice questions remain unchanged.

## Rollout checks
1. Review migration against active Supabase schema and helper functions.
2. Apply only to the dedicated Ekhaya K53 project after explicit confirmation.
3. Test admin CRUD; school assign/unassign; same-school learner access; progress updates; cross-school access denied; unpublished content hidden.
4. Validate asset storage permissions and signed/private URL handling before adding learner-facing asset rendering.
5. Import user-owned or permission-cleared chapters, diagrams and test material. Starter manual is original draft text, not legal or official certification.
6. No deployment or publication without Luxolo's explicit APPROVE.

## Central manual security contract
- Added `supabase/tests/k53_central_study_manual_security_contract.sql`, a read-only contract intended for disposable PostgreSQL migration replay. It checks RLS, rights-cleared publication access, same-school learner assignment, progress write boundaries, anonymous access and central content mutation grants.
- The contract is source-level/CI coverage, not a live tenant test. Run it only against a disposable database after replay; do not apply to live Supabase without explicit approval.
