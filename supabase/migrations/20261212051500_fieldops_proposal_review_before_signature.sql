create or replace function public.fieldops_require_proposal_review() returns trigger language plpgsql set search_path to 'public','pg_temp' as $$
declare latest_kind text;
begin
 if old.kind='estimate' and old.signed_at is null and new.signed_at is not null and old.snapshot->>'template_version'='34' then
  select kind into latest_kind from fieldops_proposal_requests where document_id=old.id order by created_at desc,id desc limit 1;
  if latest_kind is distinct from 'approve_base' then raise exception 'Confirm the original proposal before signing or request a revised quote';end if;
 end if;
 return new;
end $$;
revoke all on function public.fieldops_require_proposal_review() from public,anon,authenticated;
grant execute on function public.fieldops_require_proposal_review() to service_role;
create trigger fieldops_proposal_review_before_signature before update of signed_at on public.fieldops_documents for each row execute function public.fieldops_require_proposal_review();
