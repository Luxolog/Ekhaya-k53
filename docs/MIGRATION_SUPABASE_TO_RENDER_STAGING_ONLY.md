# K53 Supabase to Render Migration — Staging Only

Date: 2026-12-30
Target branch: migration/render-postgres-k53-only-20261230
Source Supabase project: uokpkonbobxsmhfkdxug (eu-central-1, PostgreSQL 17)
Target Render PostgreSQL: dpg-dcpscf0ae00c739lf2a0-a (ekhaya-k53-qa-db, Frankfurt, PostgreSQL 17, Free)
Target Render web service: srv-dcmfpv142hec73eflhlg (ekhaya-k53-staging)
Scope: Ekhaya K53 only. Do not touch Ekhaya Digital, Coki, Inganathi, or any other project.
Safety: Keep Supabase intact as rollback. No production deployment or live pilot switch without explicit APPROVE.

## Current verified state
- Target Render QA PostgreSQL exists, status available, free plan, scheduled to expire 2027-01-28.
- Render K53 staging service exists and auto-deploy is disabled.
- Repo package uses React/Vite and @supabase/supabase-js.
- App relies on Supabase Auth email/password and verification/reset flows, database RPCs, private question-image Storage, school membership and secure learner test flows.
- Active database includes public and private tables for content, question/options/answer keys, builder workflow, schools/domains/memberships/invitations, learner activity/progress/entitlements, test templates/sessions/submissions/answers, study manuals, media, and audit records.
- The simple Test Builder calls RPCs including k53_builder_list, k53_builder_create_test, k53_builder_update_question, k53_builder_add_question, k53_builder_complete_test, k53_builder_preview, and k53_builder_publish_to_learners.
- Image paths are stored in database and served from private Supabase Storage bucket k53-content using signed URLs.
- Supabase Edge Functions currently support school-domain/email verification and invitation workflows. These need replacement or porting to a server API before full Supabase removal.
- Supabase project remains ACTIVE_HEALTHY, but recent Storage signed-URL requests return 504 around 60 seconds. Root cause not yet confirmed.

## Migration phases
1. Schema capture: export all table definitions, enums, constraints, indexes, triggers, RLS policies, views, and functions/RPCs from Supabase migrations/catalogs. Do not use a partial schema as production-ready.
2. Render schema install: apply a versioned SQL baseline to the Render QA database using an approved write-capable migration runner; verify tables, constraints, and indexes.
3. Data transfer: export and import K53 records in dependency order. Validate row counts and key relationships. Keep secrets, password hashes, auth identities, and private media handled separately and securely.
4. Backend replacement: implement a server-side Node API using PostgreSQL connection pooling and parameterized queries. Do not expose Render credentials in Vite/client environment variables. Port authorization checks and transaction-safe RPC behavior.
5. Authentication: replace Supabase Auth with a secure compatible auth system (password hashing, verified email, reset flow, session cookies, role/tenant checks, rate limiting). Existing Supabase user IDs and memberships must be mapped without granting users extra privileges.
6. Storage: choose private object storage and signed delivery for question images/manual assets; copy objects, preserve paths or map them, test access controls. Do not make private content public.
7. Edge Functions: port school invitation, DNS domain verification, email sender verification and related workflows to server endpoints/jobs; preserve JWT/session and origin protections.
8. Frontend adaptation: replace Supabase client calls with authenticated API calls and signed media URLs. Keep the current UI/workflow intact.
9. Verification: test owner/admin, school manager, instructor, learner, test builder edit/save/preview/publish, question images, assignments, timed tests, scoring, submission idempotency, results, invitations, password reset, tenant isolation, and audit logging.
10. Cutover: staging only first; preserve Supabase rollback. Production/live pilot stays on Supabase unless Luxolo explicitly approves cutover.

## Render QA bridge configuration (source only)\n\nThe API source now has an opt-in Supabase Auth bridge and private Storage adapter. If/when configuring the isolated Render QA service, use server-side environment variables only:\n\n- `SUPABASE_AUTH_URL`: Supabase project URL used to verify the caller through `/auth/v1/user`.\n- `SUPABASE_PUBLISHABLE_KEY`: Supabase public/publishable API key sent only from the server API to Auth.\n- `SUPABASE_STORAGE_URL`: Supabase project URL for private question image retrieval.\n- `SUPABASE_STORAGE_SERVICE_ROLE_KEY`: privileged Storage key used only by Render API; never add to Vite/client variables, GitHub files, logs or chat.\n- Existing `RENDER_DATABASE_URL` and `K53_DATABASE_TARGET=render-qa` remain server-only and target-guarded.\n\nAuth bridge and private media adapter have source-level tests, but have not been live-tested against Supabase or Render. They require migrations 001–002 to be applied and safe QA configuration. No environment variables have been set and no deploy has been triggered here.\n\n## Known blockers / cautions
- Render SQL connector available in this environment is read-only; it cannot install schema or import data.
- Do not point the existing frontend at Render PostgreSQL directly. PostgreSQL credentials must remain server-side.
- A full Supabase removal requires Auth, Storage, RPC, RLS/policy and Edge Function replacements, not just database migration.
- Free Render database expires on 2027-01-28; migration QA must account for this and plan upgrade or recreation before expiry.
- No schema/data migration, backend cutover, or deployment has been completed by this document.
