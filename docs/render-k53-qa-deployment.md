# Ekhaya K53 Render QA Deployment (isolated)

This setup is QA-only. Do not point it at the production Supabase project or production database.
Do not change the existing `ekhaya-k53-staging` service branch as part of this setup.

## Current QA resources
- Git branch: `migration/render-postgres-k53-only-20261230`
- Render QA Postgres: `ekhaya-k53-qa-db` (`ekhaya_k53_qa_db`, PostgreSQL 17, Frankfurt, Free)
- API service should be a separate Render Node web service named `ekhaya-k53-render-qa-api`.
- Frontend should be a separate Render Node web service named `ekhaya-k53-render-qa-frontend` or static site, built from the same branch.

## Native Render authentication\nThe QA API now authenticates directly against Render PostgreSQL. Passwords are scrypt-derived with per-user salts; session tokens are random, hashed in the database, and revocable. Email verification and password-reset links are sent through Resend. No Supabase Auth project or Supabase secret is required for the isolated QA portal. The existing Supabase-backed application remains untouched as rollback.\n\n## API service settings
- Repository: `https://github.com/Luxolog/Ekhaya-k53`
- Branch: `migration/render-postgres-k53-only-20261230`
- Runtime: Node
- Build: `npm install && npm run build`
- Start: `npm run start:render-api`
- Health check: `/api/health`
- Set these server-only environment variables from the Render dashboard:
  - `K53_DATABASE_TARGET=render-qa`
  - `RENDER_DATABASE_URL` = Internal Database URL for the QA Postgres instance
  - `RESEND_API_KEY` = server-side Resend API key for QA email delivery
  - `K53_EMAIL_FROM` = verified sender identity on the Resend account
  - `K53_RENDER_QA_FRONTEND_ORIGIN` = exact HTTPS origin of the QA frontend
  - `K53_RENDER_PRIVATE_MEDIA_DIR` = persistent-disk mount path, only after a disk is attached

Open the isolated portal at the frontend service URL with `?renderqa=1` (for example, `https://<qa-frontend-host>/?renderqa=1`). This route bypasses the legacy Supabase login screen and uses the native Render QA credentials.\n\n## Frontend settings
- Repository: `https://github.com/Luxolog/Ekhaya-k53`
- Branch: `migration/render-postgres-k53-only-20261230`
- Build: `npm install && npm run build`
- Publish directory if Static Site: `dist`
- Build-time variables:
  - `VITE_RENDER_QA_ENABLED=true`
  - `VITE_RENDER_QA_API_URL` = API service HTTPS origin

## Go/no-go checks
1. Set the QA database URL and Resend email secrets in the Render Dashboard; never commit them or paste them into chat.
2. Verify API health returns the expected QA database and `applicationParity:false`.
3. Verify native Render signup, email verification, login, password reset and logout.
4. Run schema parity review and API/tenant authorization tests before applying schema or creating test data.
5. Do not call the school-to-learner flow end-to-end until parity and durable private media storage are verified.

The Render QA database is currently empty and schema application remains gated. No production migration or deployment is authorized by this document.
