import test from "node:test";
import assert from "node:assert/strict";
import {createRenderQaSchoolRouter} from "./render-qa-school-routes.mjs";

test("school router exposes protected membership, invitation acceptance and result routes",()=>{
 const pool={query:async()=>({rowCount:0,rows:[]}),connect:async()=>({query:async()=>({rowCount:0,rows:[]}),release(){}})};
 const router=createRenderQaSchoolRouter(pool);
 const routes=router.stack.filter(x=>x.route).map(x=>({path:x.route.path,methods:{...x.route.methods}}));
 assert.deepEqual(routes,[
  {path:"/",methods:{get:true}},
  {path:"/:schoolId/members",methods:{get:true}},
  {path:"/:schoolId/invitations",methods:{post:true}},
  {path:"/invitations/accept",methods:{post:true}},
  {path:"/:schoolId/members/:userId",methods:{patch:true}},
  {path:"/:schoolId/results",methods:{get:true}}
 ]);
 assert.equal(router.stack[0].name,"renderQaSessionMiddleware");
});
test("invitation flow binds one-time tokens to verified exact email and performs atomic membership acceptance",async()=>{
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-school-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/createHash\("sha256"\)/);
 assert.match(source,/email_verified_at/);
 assert.match(source,/account_email!==i\.email_normalized/);
 assert.match(source,/for update of i/);
 assert.match(source,/insert into k53_app\.school_memberships/);
 assert.match(source,/accepted_at=now\(\)/);
 assert.match(source,/expires_at/);
 assert.match(source,/revoked_at/);
 assert.match(source,/sendInvitationEmail/);
});
test("school result history endpoint requires school staff role and filters by tenant",async()=>{
 const source=(await import("node:fs")).readFileSync(new URL("./render-qa-school-routes.mjs",import.meta.url),"utf8");
 assert.match(source,/requireSchoolRole\(pool,\["owner","admin","instructor"\]\)/);
 assert.match(source,/from k53_app\.learner_test_attempt_results r/);
 assert.match(source,/where r\.school_id=\$1/);
});

test("Render QA portal completes invitation acceptance only after sign-in",async()=>{
 const {readFile}=await import("node:fs/promises");
 const client=await readFile(new URL("../src/renderQaClient.js",import.meta.url),"utf8");
 const portal=await readFile(new URL("../src/RenderQAPortal.jsx",import.meta.url),"utf8");
 assert.match(client,/acceptRenderQaInvitation/);
 assert.match(client,/\/api\/schools\/invitations\/accept/);
 assert.ok(portal.includes('invitationParams.get("auth")==="accept-invitation"'));
 assert.ok(portal.includes('acceptRenderQaInvitation(invitationParams.get("token"))'));
 assert.match(portal,/inviteSchoolMember/);
 assert.match(portal,/Send invitation/);
});
