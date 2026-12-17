# Authenticated Owner Import Runbook — Coki First Pilot

The Supabase connector's SQL session is not authenticated as the platform owner. Calling the protected admin RPC from that connection is correctly rejected with SQLSTATE 42501. Do not bypass this by weakening RLS, changing the admin RPC, inserting directly into answer-key tables, or using a guessed owner UUID.

## Approved import content
Use `docs/content-import/COKI_ROAD_SIGNS_PILOT_IMPORT_PACK.json` on branch `foundation/supabase-central-k53`.

Current target content version: `d3dffc71-f063-4512-8297-0f70ed431b0b` (`k53-2027.1`, draft).  
Target category: `aaf22d07-4362-4aa0-9ecd-7a1fc6cbbf11` (Road signs, signals and markings).

## Authenticated import steps
1. Sign in to the K53 admin dashboard using the verified platform-owner account `luxolog@ekhayatech.co.za`.
2. Import/create each selected question through the dashboard's protected admin RPC `k53_admin_create_question`; preserve the exact question wording/options and verified answer key from the import pack.
3. Attach the supplied sign image to each image-dependent question in the supported media/storage workflow. The JSON pack marks these as `image_required`; don't publish without assets.
4. Review questions with `k53_admin_review_question` (approve only after image, wording, options and answer are checked).
5. Create the test via `k53_admin_create_test_template` using approved question IDs, 10 minutes, and a 67% proposed pass mark.
6. Publish content version and template only after dashboard validations pass and the owner confirms content is fit for pilot use.
7. Onboard/invite a real Coki learner through normal Auth, assign the learner to Coki, then verify the learner can see and complete the published test and view the server-generated result.

## Current blocker
This import cannot be completed from a non-owner SQL connector session. The admin dashboard/authenticated session or a properly authenticated app-side import path is required. This is an authentication/authorization boundary, not permission to bypass security. No live content records were created by the failed RPC attempt.
