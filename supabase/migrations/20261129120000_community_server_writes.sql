-- =========================================================================
-- Community writes go through the API only.
--
-- The browser holds the public anon key, so these policies let a signed-in
-- visitor write rows directly: under any author name or handle, with any spark
-- count, and without the API's validation or rate limits. The API now writes
-- with the service role after verifying the caller. Reads are unchanged.
--
-- Apply after the API that writes with the service role is deployed.
-- =========================================================================

drop policy if exists "community_posts_insert_own" on public.community_posts;
drop policy if exists "community_posts_update_own" on public.community_posts;
drop policy if exists "community_comments_insert_own" on public.community_comments;
drop policy if exists "community_sparks_insert_own" on public.community_sparks;
drop policy if exists "community_sparks_delete_own" on public.community_sparks;

revoke insert, update, delete
  on public.community_posts, public.community_comments, public.community_sparks
  from anon, authenticated;

grant select, insert, update, delete
  on public.community_posts, public.community_comments, public.community_sparks
  to service_role;
