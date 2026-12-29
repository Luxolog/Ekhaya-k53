# Ekhaya K53 — Local Setup and First Owner Access

## Project

- Supabase project: `uokpkonbobxsmhfkdxug`
- Supabase URL: `https://uokpkonbobxsmhfkdxug.supabase.co`
- Git branch: `foundation/supabase-central-k53`
- Web stack: React, Vite and Supabase JS v2
- Local development callback: `http://localhost:3000`
- Do not deploy this branch to production without explicit approval.

## Local development

1. Install Node.js 20 or newer.
2. Clone the repository and check out `foundation/supabase-central-k53`.
3. Run `npm install`.
4. Copy `.env.example` to `.env.local`.
5. Set:
   - `VITE_SUPABASE_URL=https://uokpkonbobxsmhfkdxug.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=<the project's publishable key>`
6. Run `npm run dev`. Vite is configured to listen on port 3000 so Supabase email links targeting `http://localhost:3000` return to the app.

Only the Supabase publishable key belongs in the browser. Never put the service-role key, database password, or other privileged secret in `VITE_*` variables or client-side source.

## Supabase Auth URL configuration

In the Supabase Dashboard for this project, open **Authentication → URL Configuration** and verify:

- Site URL: `http://localhost:3000` for local development.
- Additional Redirect URLs include `http://localhost:3000/**`.

Use only the actual approved application URL when configuring a hosted environment. Do not add arbitrary wildcard domains. The local callback works only while the Vite development server is running.

## First platform-owner account

The first owner account is now provisioned:

- Email: `luxolog@ekhayatech.co.za`
- Email verified: confirmed
- Role: `platform_owner`

The role was assigned only after Supabase confirmed the email. The application intentionally does not allow users to grant themselves administrator privileges. Do not repeat the bootstrap insert for this account.

For a future first-owner bootstrap in a separate environment, create and verify the owner through Supabase Auth first, then have an authorized operator assign the role using the guarded SQL procedure documented in the project setup history. Never grant `platform_owner` to an unverified account.

## Implemented in this foundation

- Email/password registration and sign-in with Supabase Auth.
- Verified-email onboarding and protected application routes.
- Platform role gate; no client-side self-promotion.
- Admin overview, driving school workspace creation, question categories, content versions, question authoring, approval and publishing.
- Private answer keys; correct-answer flags are not returned by the learner-facing question options table.
- Server-side test-session creation, entitlement checks, scoring, idempotent final submission, usage accounting and post-submission answer review.
- Learner practice portal with countdown timer, answer selection, submission and results.
- Question duplicate checks, import history, learner-style question preview and publish-quality gates.

## Not yet complete

- Source K53 question bank and diagrams have not yet been imported or verified.
- Test-template authoring and assignment of approved questions need full end-to-end verification.
- School-owner, instructor and cashier/staff workspaces need their own role-specific UI.
- Password reset, email template branding, rate limits and account recovery need end-to-end verification.
- Billing integration and Google Play subscription verification are not implemented.
- Automated browser tests and a signed Android package are not yet available.

## Content integrity

Do not invent K53 questions or answer keys. Import only material with confirmed provenance and permission to reuse. Verify all imported questions, media references, answer keys and explanations before approval and publishing.


## Isolated QA project configuration

For a hosted QA environment, create a separate Supabase project and configure a dedicated staging app host. Do not use the known pilot/live project reference `uokpkonbobxsmhfkdxug` or its credentials. Populate the app's environment values only from the new QA project:

- `VITE_SUPABASE_URL`: QA project URL only.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: QA publishable key only.

Never add service-role keys or database passwords to `.env.local`, any `VITE_*` variable, repository files, or browser runtime. Confirm Auth Site URL and redirect allowlist use only the actual staging host. This setup is a preparation checklist; hosted project creation and migration application remain separate operator actions requiring approval.
