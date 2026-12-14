-- Only new metadata. Historical cash dates and original records stay intact.
alter table public.fieldops_finance_entries
 add column if not exists bill_due_on date,
 add column if not exists book_job_id uuid references public.jobs(id) on delete set null,
 add column if not exists book_reference text check (length(book_reference)<=120),
 add column if not exists book_account text check (book_account in ('Bank','Cash','Business card','Square clearing'));
create table public.fieldops_book_matches (
 source text not null check(source in ('payment','entry','transfer')),
 source_id uuid not null,
 amount_cents bigint not null,
 statement_date date not null,
 reference text not null check(length(trim(reference)) between 1 and 120),
 matched_at timestamptz not null default now(),
 primary key(source,source_id)
);
alter table public.fieldops_book_matches enable row level security;
revoke all on public.fieldops_book_matches from public,anon,authenticated;
grant select,insert,delete on public.fieldops_book_matches to service_role;
notify pgrst,'reload schema';
create table public.fieldops_book_transfers(
 id uuid primary key, entry_date date not null, amount numeric(14,2) not null check(amount>0),
 from_account text not null, to_account text not null, notes text not null,
 created_at timestamptz not null default now(), voided_at timestamptz, void_reason text,
 check(from_account<>to_account),check(length(notes) between 1 and 1000)
);
alter table public.fieldops_book_transfers enable row level security;
revoke all on public.fieldops_book_transfers from public,anon,authenticated;
grant select,insert,update on public.fieldops_book_transfers to service_role;
