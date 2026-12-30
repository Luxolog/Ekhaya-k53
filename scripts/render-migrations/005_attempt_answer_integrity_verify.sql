-- Read-only verifier for Render QA migration 005.
select
  to_regclass('k53_app.learner_attempts_one_active_per_assignment_idx') as one_active_attempt_index,
  to_regclass('k53_app.learner_attempt_assignment_context_trg') as attempt_context_trigger,
  to_regclass('k53_app.learner_answer_option_question_trg') as answer_option_trigger;
