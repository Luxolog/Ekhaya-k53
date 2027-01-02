-- Render QA migration 013: tenant-isolated study manual and learner activity.
begin;
create table if not exists k53_app.school_study_manual (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references k53_app.schools(id) on delete cascade,
 title text not null check (length(trim(title)) between 1 and 180),
 body text not null check (length(trim(body)) between 1 and 50000),
 display_order integer not null default 0,
 is_published boolean not null default false,
 created_by uuid not null references k53_app.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists school_study_manual_school_publish_order_idx
 on k53_app.school_study_manual(school_id,is_published,display_order,id);
create table if not exists k53_app.learner_activity_events (
 id uuid primary key default gen_random_uuid(),
 learner_user_id uuid not null references k53_app.users(id) on delete cascade,
 school_id uuid references k53_app.schools(id) on delete set null,
 event_type text not null check (event_type in ('login','dashboard_open','test_started','test_submitted','manual_open','chapter_completed')),
 event_at timestamptz not null default now(),
 metadata jsonb not null default '{}'::jsonb
);
create index if not exists learner_activity_school_learner_time_idx
 on k53_app.learner_activity_events(school_id,learner_user_id,event_at desc);
create index if not exists learner_activity_learner_time_idx
 on k53_app.learner_activity_events(learner_user_id,event_at desc);
comment on table k53_app.school_study_manual is 'School-scoped manual; published content is readable by active school learners and staff.';
comment on table k53_app.learner_activity_events is 'Server-authored learner activity; visible only to the learner and authorized staff in the same school.';
commit;
