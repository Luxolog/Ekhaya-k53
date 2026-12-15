# Ekhaya K53 — Local Setup and First Owner Access

## Project

- Supabase project: `uokpkonbobxsmhfkdxug`
- Supabase URL: `https://uokpkonbobxsmhfkdxug.supabase.co`
- Git branch: `foundation/supabase-central-k53`
- Web stack: React, Vite and Supabase JS v2
- Do not deploy this branch to production without explicit approval.

## Local development

1. Install Node.js 20 or newer.
2. Clone the repository and check out `foundation/supabase-central-k53`.
3. Run `npm install`.
4. Copy `.env.example` to `.env.local`.
5. Set:
   - `VITE_SUPABASE_URL=https://uokpkonbobxsmhfkdxug.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=<the project's publishable key>`
6. Run `npm run dev`.

Only the Supabase publishable key belongs in the browser. Never put the service-role key, database password, or other privileged secret in `VITE_*` variables or client-side source.

## First platform-owner account

The project currently has no Auth users and no platform administrators. The first owner must be created deliberately; the app does not allow users to grant themselves administrator privileges.

1. Open the local app and choose **Create account**.
2. Register with the Ekhaya owner email address you intend to use for platform administration.
3. Verify that email using the Supabase confirmation message.
4. In the Supabase Dashboard for this exact project, open **SQL Editor**.
5. Run the following after replacing the email literal with the exact verified owner email:

```sql
insert into public.platform_user_roles (user_id, role)
select id, 'platform_owner'
from auth.users
where lower(email) = lower('YOUR_VERIFIED_OWNER_EMAIL')
  and email_confirmed_at is not null
on conflict (user_id, role) do nothing;
```

6. Sign out and sign back in. The app reads the role from `platform_user_roles` and opens the administration workspace.

Do not grant `platform_owner` to a school owner, learner, or unverified account. Additional platform administrators should be assigned only by an existing platform owner through a reviewed administrative process.

## Implemented in this foundation

- Email/password registration and sign-in with Supabase Auth.
- Verified-email onboarding and protected application routes.
- Platform role gate; no client-side self-promotion.
- Admin overview, driving school workspace creation, question categories, content versions, question authoring, approval and publishing.
- Private answer keys; correct-answer flags are not returned by the learner-facing question options table.
- Server-side test-session creation, entitlement checks, scoring, idempotent final submission, usage accounting and post-submission answer review.
- Learner practice portal with countdown timer, answer selection, submission and results.

## Not yet complete

- Source K53 question bank and diagrams have not yet been imported or verified.
- Test-template authoring and assignment of approved questions still need an administration interface.
- School-owner, instructor and cashier/staff workspaces need their own role-specific UI.
- Password reset, email template branding, rate limits and account recovery need end-to-end verification.
- Billing integration and Google Play subscription verification are not implemented.
- Automated browser tests and a signed Android package are not yet available.

## Content integrity

Do not invent K53 questions or answer keys. Import only material with confirmed provenance and permission to reuse. Verify all imported questions, media references, answer keys and explanations before approval and publishing.
