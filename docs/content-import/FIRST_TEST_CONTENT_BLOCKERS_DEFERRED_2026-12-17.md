# K53 First Test — Content Blockers Deferred

Date: 2026-12-17
Repository: Luxolog/Ekhaya-k53
Branch: foundation/supabase-central-k53

## Decision
The first learner test must not be held up by problematic items in the source-paper transcription. Exclude flagged source questions from the first assessment and add/correct them manually after the initial test.

## Deferred source items
- Q055 — option/image association needs manual authoring.
- Q063 — duplicate option label in source.
- Q085 — corrupted option text.
- Q106 — truncated option text.
- Duplicate candidates Q018/Q076, Q082/Q091 and Q026/Q043 — keep out of the first assessment until manually checked.

These are content curation exclusions only; do not delete the source draft or alter the original paper record.

## First-test rule
- Build the first assessment from a small set of manually authored, reviewed questions with complete options and one confirmed answer each.
- Use only questions whose wording, answer key and usage permission are confirmed by an authorised reviewer.
- If verified real questions are not ready, use clearly marked synthetic engineering fixtures to test the learner flow only; do not present synthetic content as an official K53 test.
- Keep answer keys server-side and test scoring, answer saving, refresh recovery, submission and results.
- Manually add/correct the deferred items after the first learner test.

## Scope / safety
This decision unblocks branch-level implementation and isolated testing only. It does not authorise live database writes, migrations, Edge Function deployment, preview deployment or production deployment. Report the first test as verified only after it has actually run in an isolated test environment with evidence.
