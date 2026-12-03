-- course_enrollments kept Supabase's default grants, including TRUNCATE (which
-- RLS does not cover) for anon and authenticated. Grant only what the two
-- policies need. No data changes.
revoke all on public.course_enrollments from anon, authenticated;
grant select, insert on public.course_enrollments to authenticated;
grant select, insert, update, delete on public.course_enrollments to service_role;
