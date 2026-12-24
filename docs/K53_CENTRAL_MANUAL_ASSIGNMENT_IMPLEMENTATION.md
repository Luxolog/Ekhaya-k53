# Central Study Manual + School Assignment

## Added database foundation
- Centrally managed manual, chapter and media/diagram library with draft/review/published/archived lifecycle.
- Rights/source metadata to prevent publication of reference-only or permission-pending material.
- School assignment records: schools enable a published central manual; they do not edit the canonical master.
- Learner chapter progress tied to active membership and an assigned published manual.
- RLS policies for platform administrators, school managers and same-school active learners.

## UI integration status
This migration creates the secure database foundation only. It does not yet add the Content Manager authoring screen, School Dashboard manual assignment picker, or Learner Study Centre UI. Existing central test bank and school-owned practice questions remain unchanged.

## Rollout checks
1. Review migration against active Supabase schema and helper functions.
2. Apply only to the dedicated Ekhaya K53 project after explicit confirmation.
3. Test admin CRUD; school assign/unassign; same-school learner access; progress updates; cross-school access denied; unpublished content hidden.
4. Add signed private-storage URLs for learner-facing assets.
5. Import user-owned or permission-cleared chapters, diagrams and test material. Starter manual is original draft text, not legal or official certification.
6. No deployment or publication without Luxolo's explicit APPROVE.
