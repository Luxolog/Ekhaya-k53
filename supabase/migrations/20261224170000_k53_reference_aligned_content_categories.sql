-- K53 reference-aligned question-bank taxonomy
-- Additive only: does not publish or import unverified questions.
-- Apply only to the dedicated Ekhaya K53 Supabase project.

begin;

insert into public.content_categories (code, name, description, is_active)
values
  ('ESSENTIAL_KNOWLEDGE', 'Essential Knowledge', 'Learner licence basics, vehicle safety and road-user responsibilities. Matches Coki Study Manual: Essential Knowledge.', true),
  ('RULES_OF_ROAD', 'Rules of the Road', 'South African road rules, right of way, safe following, stopping, parking, overtaking, intersections and defensive driving.', true),
  ('ROAD_SIGNS_MARKINGS', 'Road Signs & Markings', 'Regulatory, warning, command, information, guidance and temporary signs; traffic signals, hand signals and road markings.', true),
  ('VEHICLE_CONTROLS', 'Vehicle Controls', 'Car and motorcycle controls, dashboard indicators, vehicle checks and safe control use.', true),
  ('K53_QUESTIONS_ANSWERS', 'K53 Questions & Answers', 'Topic-based revision and question explanations linked to the corresponding study-manual topic.', true)
on conflict (code) do update
set name = excluded.name,
    description = excluded.description,
    is_active = excluded.is_active;

commit;
