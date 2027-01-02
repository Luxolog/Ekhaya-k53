-- Render QA migration 014: one pending invitation per school/email.
begin;
create unique index if not exists invitations_one_pending_school_email
 on k53_app.invitations(school_id,email_normalized)
 where accepted_at is null and revoked_at is null;
commit;
