create table public.fieldops_proposal_settings (
 estimate_id uuid primary key references public.estimates(id) on delete restrict,
 details jsonb not null default '{}'::jsonb check(jsonb_typeof(details)='object' and octet_length(details::text)<=20000),
 updated_at timestamptz not null default now()
);
alter table public.fieldops_proposal_settings enable row level security;
revoke all on public.fieldops_proposal_settings from public, anon, authenticated;
grant select,insert,update on public.fieldops_proposal_settings to service_role;
create table public.fieldops_proposal_requests (
 id uuid primary key,
 document_id uuid not null references public.fieldops_documents(id) on delete restrict,
 estimate_id uuid not null references public.estimates(id) on delete restrict,
 kind text not null check(kind in ('approve_base','options','revision')),
 selections jsonb not null default '[]'::jsonb check(jsonb_typeof(selections)='array' and jsonb_array_length(selections)<=12),
 message text not null default '' check(char_length(message)<=2000),
 indicative_total numeric(14,2) not null check(indicative_total>=0),
 status text not null default 'new' check(status in ('new','reviewed')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create index fieldops_proposal_requests_estimate_idx on public.fieldops_proposal_requests(estimate_id,created_at desc);
alter table public.fieldops_proposal_requests enable row level security;
revoke all on public.fieldops_proposal_requests from public, anon, authenticated;
grant select,insert,update on public.fieldops_proposal_requests to service_role;
create or replace function public.fieldops_record_proposal_request(p_token text,p_id uuid,p_kind text,p_selections jsonb,p_message text,p_total numeric)
returns jsonb language plpgsql set search_path to 'public','pg_temp' as $$
declare d fieldops_documents; r fieldops_proposal_requests;
begin
 select * into d from fieldops_documents where token=p_token and kind='estimate' for update;
 if not found or d.signed_at is not null or d.superseded_at is not null or d.expires_at<=now() then raise exception 'Proposal expired, replaced or signed';end if;
 select * into r from fieldops_proposal_requests where id=p_id;
 if found then
  if r.document_id<>d.id or r.kind<>p_kind or r.selections<>p_selections or r.message<>p_message or r.indicative_total<>p_total then raise exception 'Request conflict';end if;
  return jsonb_build_object('id',r.id,'kind',r.kind,'status',r.status,'created_at',r.created_at);
 end if;
 if (select count(*) from fieldops_proposal_requests where document_id=d.id)>=20 then raise exception 'Request limit reached. Contact A-1 directly.';end if;
 insert into fieldops_proposal_requests(id,document_id,estimate_id,kind,selections,message,indicative_total) values(p_id,d.id,d.source_id,p_kind,p_selections,p_message,p_total) returning * into r;
 return jsonb_build_object('id',r.id,'kind',r.kind,'status',r.status,'created_at',r.created_at);
end $$;
revoke all on function public.fieldops_record_proposal_request(text,uuid,text,jsonb,text,numeric) from public,anon,authenticated;
grant execute on function public.fieldops_record_proposal_request(text,uuid,text,jsonb,text,numeric) to service_role;
