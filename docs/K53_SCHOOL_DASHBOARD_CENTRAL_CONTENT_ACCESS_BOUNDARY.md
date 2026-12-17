# Ekhaya K53 — School Dashboard and Central Content Access Boundary

**Status:** Product requirement / security acceptance contract  
**Repository:** `Luxolog/Ekhaya-k53`  
**Branch:** `foundation/supabase-central-k53`

## Authority boundary

Ekhaya Platform Administration is the sole content authority for shared K53 learning content. Ekhaya staff/admin workflows create, edit, review, approve, version and publish:

- Practice tests and controlled assessments
- Questions, options, illustrations, answer keys and explanations
- K53 notes, manuals and other learning materials
- Published content releases and availability rules

Driving schools receive a tenant-scoped school dashboard. Their responsibilities are limited to school operations:

- Manage their own school learners and permitted school team roles
- Invite/onboard learners and manage learner status
- Assign instructors to learners and centrally published tests/materials where the product supports assignment
- View permitted learner activity, progress and assessment results for their own tenant
- Manage permitted school profile and branding settings

## Explicit school-role prohibitions

School owners, school administrators and instructors must not be able to:

- Open or invoke platform content-authoring/admin routes or APIs
- Create, edit, delete, approve, reject, version or publish tests
- Create, edit or delete questions, options, illustrations, explanations or answer keys
- Upload, edit, replace, delete or publish Ekhaya-controlled manuals, notes or learning materials
- Change assessment scoring, timer, answer-key, test blueprint or publishing rules
- Elevate their own role or grant platform administrator privileges

Learners may access only content published and assigned/available to them by platform rules. Correct answers remain protected until the approved assessment review flow permits them.

## Security acceptance tests

1. School owner/admin dashboard contains learner/team operations and allowed reports only; no content-authoring controls.
2. Direct navigation to platform-admin content routes is denied for every school role.
3. Direct API/RPC attempts by school roles to create/update/delete/approve/publish content are denied by server-side authorization and database policy—not merely hidden in UI.
4. School roles cannot access private answer keys or change scoring/assessment rules.
5. A school can assign/view permitted Ekhaya-published content without gaining write access to its source.
6. Platform administrator can create and review content, publish a version, and make the approved release available to learners/schools.
7. Cross-tenant school data remains isolated; content administration is platform-scoped and audited.
8. Regression coverage includes school owner, school admin, instructor and learner role attempts against every privileged content operation.

## Implementation note

This contract does not authorize live Supabase schema/RLS changes or deployment. Branch implementation and automated security tests must be verified first. Any live migration, production data change or deployment remains behind the existing explicit approval gate.
