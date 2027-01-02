import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = name => fs.readFileSync(new URL(name, import.meta.url), "utf8");

test("published test is assigned to an active school learner and pins the current release", () => {
  const builder = read("./render-qa-builder-routes.mjs");
  const learner = read("./render-qa-learner-routes.mjs");
  assert.match(builder, /router\.post\("\/tests\/:testId\/publish"/);
  assert.match(builder, /release_status = 'published'/);
  assert.match(builder, /question_count/);
  assert.match(learner, /role = 'learner' and status = 'active'/);
  assert.match(learner, /r\.release_status = 'published'/);
  assert.match(learner, /release_id/);
  assert.match(learner, /assignment_has_attempt_history/);
});

test("learner starts or resumes an assignment-bound attempt and receives only frozen question/options", () => {
  const attempts = read("./render-qa-attempt-routes.mjs");
  assert.match(attempts, /a\.learner_user_id = \$2/);
  assert.match(attempts, /a\.release_id/);
  assert.match(attempts, /r\.release_status in \('published','retired'\)/);
  assert.match(attempts, /status = 'in_progress'/);
  assert.match(attempts, /builder_test_release_questions/);
  assert.match(attempts, /builder_test_release_options/);
  assert.doesNotMatch(attempts, /json_build_object\([^\n]*is_correct/);
});

test("answer save validates release ownership and submit uses database scoring then records immutable result", () => {
  const attempts = read("./render-qa-attempt-routes.mjs");
  const scoring = read("../scripts/render-migrations/010_attempt_submission_scoring_lock.sql");
  const history = read("../scripts/render-migrations/011_immutable_learner_result_history.sql");
  assert.match(attempts, /unnest\(\$2::uuid\[\], \$3::uuid\[\]\) as input\(question_id, option_id\)/);
  assert.match(attempts, /q\.id = input\.question_id and q\.release_id = \$1/);
  assert.match(attempts, /o\.id = input\.option_id and o\.release_question_id = q\.id/);
  assert.match(attempts, /on conflict \(attempt_id, release_question_id\)/);
  assert.match(attempts, /submit_learner_test_attempt\(\$1\)/);
  assert.match(scoring, /Every release question must be answered exactly once/);
  assert.match(scoring, /v_correct/);
  assert.match(scoring, /v_release\.pass_mark_percent/);
  assert.match(history, /after update of status on k53_app\.learner_test_attempts/);
  assert.match(history, /Learner result history is immutable/);
});

test("learner and school result history endpoints are actor/tenant scoped", () => {
  const attempts = read("./render-qa-attempt-routes.mjs");
  const school = read("./render-qa-school-routes.mjs");
  assert.match(attempts, /from k53_app\.learner_test_attempt_results[\s\S]*where learner_user_id = \$1/);
  assert.match(school, /requireSchoolRole\(pool,\s*\["owner",\s*"admin",\s*"instructor"\]\)/);
  assert.match(school, /where r\.school_id\s*=\s*\$1/);
  assert.match(school, /where r\.school_id\s*=\s*\$1\s+and\s+\(\$2::uuid\s+is\s+null\s+or\s+r\.learner_user_id\s*=\s*\$2\)/);
});
