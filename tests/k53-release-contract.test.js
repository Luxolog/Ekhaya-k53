import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("school Edge Functions enforce the shared origin allowlist", async () => {
  const functions = [
    "k53-school-invitations",
    "k53-verify-school-domain",
    "k53-verify-school-email-domain",
    "k53-school-send-test-email",
  ];
  for (const name of functions) {
    const source = await read(`supabase/functions/${name}/index.ts`);
    assert.match(source, /_shared\/cors\.ts/, `${name} must import shared CORS`);
    assert.match(source, /rejectDisallowedOrigin\(req\)/, `${name} must reject unapproved origins`);
    assert.match(source, /corsHeadersFor\(req\)/, `${name} must emit request-scoped CORS headers`);
    assert.doesNotMatch(source, /Access-Control-Allow-Origin["']?\s*:\s*["']\*["']/, `${name} must not use wildcard CORS`);
    assert.match(source, /Authorization/, `${name} must retain authentication checks`);
  }
});

test("shared CORS helper requires exact configured origins", async () => {
  const source = await read("supabase/functions/_shared/cors.ts");
  assert.match(source, /K53_ALLOWED_ORIGINS/);
  assert.match(source, /allowedOrigins\(\)\.includes\(normalized\)/);
  assert.match(source, /localhost/);
  assert.match(source, /Vary.*Origin/);
});

test("invitation storage keeps only token hashes and enforces single pending invitation", async () => {
  const migration = await read("supabase/migrations/20261216150000_k53_school_invitations.sql");
  const edge = await read("supabase/functions/k53-school-invitations/index.ts");
  assert.match(migration, /token_hash text not null unique/);
  assert.match(migration, /where status='pending'/);
  assert.match(edge, /crypto\.subtle\.digest\("SHA-256"/);
  assert.match(edge, new RegExp(String.raw`\.lte\("expires_at",new Date\(\)\.toISOString\(\)\)`));
  assert.match(edge, /23505/);
});

test("invitation acceptance is transactional, verified-email gated and service-role only", async () => {
  const migration = await read("supabase/migrations/20261216153000_k53_atomic_invitation_acceptance.sql");
  assert.match(migration, /security definer/i);
  assert.match(migration, /for update/i);
  assert.match(migration, /email_confirmed_at is not null/i);
  assert.match(migration, /grant execute .* to service_role/i);
  assert.match(migration, /revoke all .* from public, anon, authenticated/i);
  assert.match(migration, /insert into public\.school_memberships/i);
  assert.match(migration, /set status='accepted'/i);
});

test("school invitation UI and auth callback preserve invitation acceptance flow", async () => {
  const app = await read("src/main.jsx");
  const ui = await read("src/SchoolInvitations.jsx");
  assert.match(app, new RegExp(String.raw`new URLSearchParams\(window\.location\.search\)\.get\([\'"]invite[\'"]\)`));
  assert.match(app, /emailRedirectTo:\s*window\.location\.origin \+ window\.location\.search/);
  assert.match(app, /k53-school-invitations/);
  assert.match(ui, /revoke/);
  assert.match(ui, /clipboard|writeText/i);
});

test("instructor data visibility is restricted to assigned learners", async () => {
  const migration = await read("supabase/migrations/20261216110000_k53_instructor_learner_assignments.sql");
  const workspace = await read("src/InstructorWorkspace.jsx");
  assert.match(migration, /school_instructor_learners/);
  assert.match(migration, /instructor_user_id[\s\S]*learner_user_id/);
  assert.match(workspace, /school_instructor_learners/);
  assert.match(workspace, /learner_user_id/);
});

test("invited school learners enter the school-scoped learner portal, not the owner dashboard", async () => { const app = await read("src/main.jsx"); assert.match(app, /schoolAccess\\?\\.my_role===\'learner\'/); assert.match(app, /school_id:schoolAccess\\.id/); assert.match(app, /<LearnerPortal client=\\{supabase\\} user=\\{session\\.user\\}/); });

test("invited school learners enter the school-scoped learner portal, not the owner dashboard", async () => {
  const app = await read("src/main.jsx");
  assert.match(app, new RegExp(String.raw`schoolAccess\\?\\.my_role===['"]learner['"]`));
  assert.match(app, new RegExp(String.raw`school_id:schoolAccess\\.id`));
  assert.match(app, new RegExp(String.raw`<LearnerPortal client=\\{supabase\\} user=\\{session\\.user\\}`));
});
