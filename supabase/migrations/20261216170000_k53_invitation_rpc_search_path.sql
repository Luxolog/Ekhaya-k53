-- Harden the service-role-only invitation acceptance RPC against search_path shadowing.
-- All application objects in the function body are schema-qualified; pg_catalog remains implicit.
alter function public.k53_accept_school_invitation(text,uuid,text) set search_path = '';
