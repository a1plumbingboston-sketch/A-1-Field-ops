create table public.fieldops_quote_costs(
 doc_kind text not null check(doc_kind in ('estimate','invoice')),
 doc_id uuid not null, materials bigint not null check(materials>=0),labor bigint not null check(labor>=0),
 overhead bigint not null check(overhead>=0),updated_at timestamptz not null default now(),
 primary key(doc_kind,doc_id)
);
alter table public.fieldops_quote_costs enable row level security;
revoke all on public.fieldops_quote_costs from public,anon,authenticated;
grant select,insert,update on public.fieldops_quote_costs to service_role;
notify pgrst,'reload schema';
