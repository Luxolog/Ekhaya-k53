# K53 School Content Permission Regression Matrix

Branch: `foundation/supabase-central-k53`  
Requirement: school dashboard is operations-only; Ekhaya owns content authoring and publishing.

## Roles and expected access

| Operation | Platform admin | School owner/admin | Instructor | Learner |
|---|---:|---:|---:|---:|
| Create/edit question | Allow | Deny | Deny | Deny |
| Set/alter answer key | Allow | Deny | Deny | Deny |
| Review/approve question | Allow | Deny | Deny | Deny |
| Create/edit test template | Allow | Deny | Deny | Deny |
| Publish test/content version | Allow | Deny | Deny | Deny |
| Upload/edit/publish manuals or notes | Allow | Deny | Deny | Deny |
| Manage own school learners | N/A | Allow within tenant | Limited / assigned | Deny |
| Manage school membership/roles | N/A | Allow within policy | Deny | Deny |
| View own school permitted reports | N/A | Allow within tenant | Assigned learners only | Own results |
| Take published test | N/A | N/A | N/A | Allow when entitled/assigned |

## Known branch RPC authorization evidence

The following branch migration functions explicitly call `private.is_platform_admin()` and raise SQLSTATE `42501` when caller is not platform admin:
- `k53_admin_update_question`
- `k53_admin_create_imported_question_draft`
- `k53_admin_publish_content_version`
- `k53_admin_create_test_template`
- `k53_admin_publish_test_template`

This is a useful server-side barrier for those RPCs, but does not by itself prove every direct table write, storage upload, route, or future manual/note authoring operation is protected. Confirm table grants, RLS policies, storage policies, and all content mutation RPCs against this matrix before declaring the boundary secured.

## Required automated negative tests

For each school role (owner, admin, instructor), call every privileged authoring/review/publish RPC directly with a valid-shaped synthetic payload and assert denial. Also test direct INSERT/UPDATE/DELETE against question, option, answer-key, test-template, template-question, content-version and learning-material tables; assert denial. Test storage upload/update/delete for platform content buckets; assert denial.

Then prove positive cases: platform admin can author/review/publish; school managers can manage school learners and see only permitted tenant reports; instructor sees assigned learner work only; learner sees own test sessions and published material only.

## Release status

This is an acceptance matrix, not proof that all tests have run. No live policies, schema, data or deployment were changed. Do not claim school content write access is fully blocked until tests execute against an isolated disposable Supabase/Postgres test environment and pass.
