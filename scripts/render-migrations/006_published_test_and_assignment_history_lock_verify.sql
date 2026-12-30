select
 to_regclass('k53_app.builder_question_published_lock_trg') as question_lock,
 to_regclass('k53_app.builder_option_published_lock_trg') as option_lock,
 to_regclass('k53_app.learner_assignment_history_lock_trg') as assignment_history_lock,
 to_regclass('k53_app.builder_test_question_completed_lock_trg') as completed_test_link_lock;