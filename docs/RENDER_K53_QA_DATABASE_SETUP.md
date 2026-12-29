# Isolated Render K53 QA database workflow

This manual workflow targets only the short-lived Render instance `ekhaya-k53-qa-db`. It is not a production migration path and does not configure Supabase Auth, PostgREST, Storage, email, or a browser-hosted app.

## Setup
1. In GitHub, open **Settings → Environments** and create environment `k53-qa`.
2. Add environment secret `RENDER_K53_QA_DATABASE_URL` using the Render QA database's external connection string. Never commit or paste this URL into source files, issues, or chat.
3. Verify the Render database name is `ekhaya_k53_qa_db` and its expiration/plan before running.
4. Open **Actions → K53 isolated Render QA database setup → Run workflow**.
5. Type `K53-QA-DB` in the confirmation input and run. Inspect logs and artifacts.

The workflow has a second explicit script guard, and requires a Render-hosted URL with the QA database name. It replays the repository migrations and synthetic database contracts only. If the DB is already populated, migration replay may fail; do not drop or reset data automatically.

## Full application acceptance remains separate
This DB-only workflow does not provide Supabase Auth/PostgREST/Storage or the Vite app's hosted runtime. The complete admin → school → learner → assigned test → submit → school progress acceptance still requires a separately isolated Supabase-compatible Auth/API host and staging frontend, synthetic role accounts, and browser evidence. No production service or live Supabase project is targeted.
