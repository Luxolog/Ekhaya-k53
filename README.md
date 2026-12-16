# Ekhaya Technologies K53

A standalone South African learner's licence preparation platform under the Ekhaya Technologies brand.

## Product rules

- First three completed practice tests are free per learner account.
- A test credit is consumed only after a valid final submission is accepted by the backend.
- Proposed Premium: R29.99/month for 20 completed tests per verified billing period.
- Proposed Premium Plus: R49.99/month for unlimited practice.
- Pricing and subscription entitlements remain proposed until commercial approval and Google Play product configuration.
- Server-side entitlements, test accounting and subscription status are authoritative.

## Product scope and milestone checklist

The canonical product scope, capability register, 2–3 day proof-of-concept target and outstanding milestone checklist are maintained in [Ekhaya K53 Product Scope and Milestone Checklist](docs/EKHAYA_K53_PRODUCT_SCOPE_AND_MILESTONE_CHECKLIST.md). Update that document after every milestone; do not maintain conflicting scope lists elsewhere.

## Current implementation

- React + Vite learner and platform administration web workspace.
- Supabase Auth email/password registration, sign-in, email verification flow and password reset.
- Platform-owner role gate; users cannot self-assign administrator permissions.
- Driving school tenant and membership foundation.
- Central K53 categories, content versions, question authoring and approval.
- Correct answers stored in the private `private.question_answer_keys` table.
- Secure timed test-session start, scoring, idempotent submission, allowance accounting and post-submission review RPCs.
- Learner practice-test interface with timer, answer selection and result review.
- CI build and repository secret scanning.

## Architecture

- `src/`: React web application.
- `supabase/migrations/`: versioned database schema and RPC migrations.
- `docs/`: product, setup, security and implementation guidance.
- Supabase project: `uokpkonbobxsmhfkdxug`.
- Development branch: `foundation/supabase-central-k53`.

## Local development

Use Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Never expose service-role keys or database credentials in client-side variables.

See [Local Setup and First Owner Bootstrap](docs/LOCAL_SETUP_AND_OWNER_BOOTSTRAP.md).

## Still to implement

- Verified K53 question bank and diagrams import.
- Test content source audit and licensing confirmation.
- Live school onboarding, invitations and instructor access integration tests (prepared code and migrations are awaiting the approved release).
- Expanded test template authoring and end-to-end learner history.
- Google Play Billing and server-side subscription verification.
- Android packaging, device QA and signed release preparation.

## Separation and deployment rules

This repository is the independent Ekhaya K53 product. Do not add Inganathi branding, package IDs, endpoints, account systems or runtime dependencies. Do not modify the Inganathi repository or live website.

Do not deploy this branch or make production changes without Luxolo's explicit approval.

## School white-label workstream

The development branch now includes the school branding and domain-management interface:
- Each school can save its own logo and primary, secondary and accent colours.
- Branding is applied to sign-in and learner portal identity when learners arrive through a verified school domain.
- Each school can register a custom domain and receive a unique DNS TXT verification value.
- Domain-to-school branding lookup returns only the public school identity for verified domains.
- School logo assets use a dedicated public-read bucket; writes are restricted to school managers and platform administrators.

The migration `20261216090000_k53_school_white_label.sql` is prepared but is **not applied** to the connected Supabase project. Custom domains remain pending until DNS verification and hosting-provider domain routing/SSL are configured. The current UI does not claim a domain is live merely because it has been registered. Apply and test the migration together with the combined feature release after approval.

### School-specific pilot workstream

Additional development-branch work now includes:
- School owners/admins can assign centrally published tests to their school.
- Learners arriving through a verified active school domain are enrolled as school learners on sign-in; existing school roles are preserved.
- The learner practice library is filtered to tests assigned to that school.
- School test sessions are created with the matching `school_id` and require an active learner membership.
- A dedicated authenticated Edge Function checks the school's DNS TXT ownership record before changing a domain to verified.
- Platform administrators can activate or suspend a school workspace.

Prepared migrations (not applied):
- `20261216090000_k53_school_white_label.sql`
- `20261216093000_k53_school_test_assignments.sql`

Prepared Edge Function (not deployed):
- `k53-verify-school-domain` (JWT verification remains enabled).

Custom-domain DNS verification does not itself configure live routing or SSL. Hosting-provider domain registration, routing and certificate issuance remain separate release tasks. No database migrations, Edge Function deployments, preview deployments or production deployments have been performed as part of this work.

- Verified school-domain sign-in now triggers idempotent learner enrolment into that school; existing owner/admin/instructor roles are never downgraded.
- School workspaces can be activated or suspended from the platform administrator's Driving Schools area.
- School learner libraries display only tests assigned to their school, and school test sessions are stamped with the school identifier.

### School-specific email sending

- School owners/admins can configure an independent sender name, sender address and reply-to address.
- A DNS TXT challenge verifies that the school controls the sender's domain.
- Outbound school email is designed to use the Ekhaya-managed Resend connection while preserving each school's verified sender identity. The platform key is held only in Supabase Edge Function secrets.
- A test-send function checks that the domain is verified by Resend before sending a confirmation email to the configured sender address.
- Each sender domain must pass both the platform ownership TXT check and Resend's SPF/DKIM verification. A school sender address cannot be used until both checks pass.
- Required Edge Function secret: `RESEND_API_KEY`. It has not been configured or tested in the connected project.
- Prepared migration (not applied): `20261216130000_k53_school_email_identity.sql`.
- Prepared Edge Functions (not deployed): `k53-verify-school-email-domain` and `k53-school-send-test-email`.
- This milestone does not yet switch Supabase Auth verification or password-reset emails to per-school senders. Those are Auth-wide hooks and require a separate tenant-aware email-routing design; ordinary school notifications and invitations can use the school sender after provider verification.


### School invitations

- School owners/admins can issue invitations for school admins, instructors and learners.
- Invitation tokens are random, single-use values; only SHA-256 token hashes are stored in the database.
- Invitations expire after seven days and can be revoked while pending.
- Acceptance requires a verified Supabase account whose email exactly matches the invited address.
- Acceptance is performed by a database transaction that locks the invitation row, creates the membership and marks the invitation accepted atomically. Concurrent or repeated acceptance cannot consume the same invitation twice.
- The development Edge Function supports optional Resend invitation emails using `RESEND_API_KEY` and `K53_PLATFORM_FROM_EMAIL` (default sender: `support@ekhayatech.co.za`). Until the function is deployed and the sender is verified, invitations remain link-only with a manual-share fallback.
- Prepared migrations (not applied): `20261216150000_k53_school_invitations.sql`, `20261216153000_k53_atomic_invitation_acceptance.sql`.
- Prepared Edge Function (not deployed): `k53-school-invitations` (keep JWT verification enabled).
- The signup verification redirect preserves the invitation query string so the invite can be accepted after the user verifies their email and signs in.
- Live end-to-end invitation testing requires the migrations and Edge Function to be applied/deployed in an approved release. No live changes or deployments have been performed.

### Release readiness notes

- School invitation creation returns a conflict response when concurrent requests collide on the pending-invitation uniqueness constraint.
- Expired pending invitations are transitioned to `expired` before a replacement invitation is issued.
- Instructor directory/profile reads are restricted to explicitly assigned learners; school managers and platform administrators retain their management scope.
- The four school-facing Edge Functions now use a shared strict CORS helper (`supabase/functions/_shared/cors.ts`). They reject browser origins not listed in the comma-separated `K53_ALLOWED_ORIGINS` Edge Function environment variable; localhost and 127.0.0.1 are permitted for development. Requests without an `Origin` header remain usable for server-to-server calls.
- Before deployment, configure `K53_ALLOWED_ORIGINS` with the exact approved application origins (scheme and hostname, optional port; comma-separated). Do not guess or substitute production domains. Without the allowlist, browser requests from hosted origins will be rejected by design.
- The CORS helper is used by `k53-school-invitations`, `k53-verify-school-domain`, `k53-verify-school-email-domain` and `k53-school-send-test-email`. JWT verification must remain enabled for all four functions.
- Rerun CI and repository security scanning after the CORS changes; do not treat code commits or green CI as evidence that live Supabase migrations/functions have been installed or tested.
