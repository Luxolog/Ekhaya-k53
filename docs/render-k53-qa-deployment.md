# Ekhaya K53 Render QA Deployment (isolated)

This setup is QA-only. Do not point it at the production Supabase project or production database.
Do not change the existing `ekhaya-k53-staging` service branch as part of this setup.

## Current QA resources
- Git branch: `migration/render-postgres-k53-only-20261230`
- Render QA Postgres: `ekhaya-k53-qa-db` (`ekhaya_k53_qa_db`, PostgreSQL 17, Frankfurt, Free)
- API service should be a separate Render Node web service named `ekhaya-k53-render-qa-api`.
- Frontend should be a separate Render Node web service named `ekhaya-k53-render-qa-frontend` or static site, built from the same branch.

## API service settings
- Repository: `https://github.com/Luxolog/Ekhaya-k53`
- Branch: `migration/render-postgres-k53-only-20261230`
- Runtime: Node
- Build: `npm install && npm run build`
- Start: `npm run start:render-api`
- Health check: `/api/health`
- Set these server-only environment variables from the Render dashboard:
  - `K53_DATABASE_TARGET=render-qa`
  - `RENDER_DATABASE_URL` = Internal Database URL for the QA Postgres instance
  - `SUPABASE_URL` = URL of a dedicated QA Supabase Auth project
  - `SUPABASE_ANON_KEY` = anon/publishable key for that QA Auth project
  - `K53_RENDER_QA_FRONTEND_ORIGIN` = exact HTTPS origin of the QA frontend
  - `K53_RENDER_PRIVATE_MEDIA_DIR` = persistent-disk mount path, only after a disk is attached

## Frontend settings
- Repository: `https://github.com/Luxolog/Ekhaya-k53`
- Branch: `migration/render-postgres-k53-only-20261230`
- Build: `npm install && npm run build`
- Publish directory if Static Site: `dist`
- Build-time variables:
  - `VITE_RENDER_QA_ENABLED=true`
  - `VITE_RENDER_QA_API_URL` = API service HTTPS origin
  - `VITE_SUPABASE_URL` = dedicated QA Auth project URL
  - `VITE_SUPABASE_PUBLISHABLE_KEY` = dedicated QA Auth publishable key

## Go/no-go checks
1. Confirm the Supabase Auth project is QA-only and contains test users, not production accounts/data.
2. Set secrets in Render Dashboard; never commit them or paste them into chat.
3. Verify API health returns the expected QA database and `applicationParity:false`.
4. Confirm frontend sign-in and verified identity exchange.
5. Run schema parity review and API/tenant authorization tests before applying schema or creating test data.
6. Do not call the school-to-learner flow end-to-end until parity and durable private media storage are verified.

The Render QA database is currently empty and schema application remains gated. No production migration or deployment is authorized by this document.
