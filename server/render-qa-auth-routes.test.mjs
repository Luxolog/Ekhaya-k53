import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const auth=await readFile(new URL("./render-native-auth-routes.mjs",import.meta.url),"utf8");
const api=await readFile(new URL("./render-qa-api.mjs",import.meta.url),"utf8");
test("Render QA authentication is native to Render PostgreSQL",()=>{
 assert.match(api,/render-native-auth-routes\.mjs/);
 assert.match(auth,/k53_app\.auth_credentials/);
 assert.match(auth,/scrypt/);
 assert.match(auth,/timingSafeEqual/);
 assert.match(auth,/email_verified_at/);
 assert.match(auth,/createSession\(pool,a\.id/);
 assert.match(auth,/RESEND_API_KEY/);
 assert.match(auth,/password_reset/);
 assert.doesNotMatch(auth,/supabase\.com|supabase-js|auth\.getUser/);
});
test("Native Render auth exposes signup, verify, login, reset and forgot-password",()=>{
 for(const route of ["signup","verify","login","forgot-password","reset-password"])assert.match(auth,new RegExp('post\\("/'+route+'"'));
});
test("Render QA API remains restricted to the QA database target",()=>{
 assert.match(api,/target !== "render-qa"/);
 assert.match(api,/ekhaya_k53_qa_db/);
});
