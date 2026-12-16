-- Enforce the review requirement at the atomic signing boundary, including
-- current presentation snapshots. Plain proposals without review settings
-- continue to support direct signing.
create or replace function public.fieldops_require_proposal_review() returns trigger language plpgsql set search_path to 'public','pg_temp' as $$
declare latest_kind text;
begin
 if old.kind='estimate' and old.signed_at is null and new.signed_at is not null
    and old.snapshot->>'template_version' in ('34','35')
    and strpos(coalesce(old.snapshot->>'html',''), '<div class="cd-proposal-data" hidden data-config="') > 0 then
  select kind into latest_kind from public.fieldops_proposal_requests where document_id=old.id order by created_at desc,id desc limit 1;
  if latest_kind is distinct from 'approve_base' then
   raise exception 'Proposal review changed or was not confirmed. Confirm the current proposal before signing.';
  end if;
 end if;
 return new;
end $$;
revoke all on function public.fieldops_require_proposal_review() from public,anon,authenticated;
grant execute on function public.fieldops_require_proposal_review() to service_role;
