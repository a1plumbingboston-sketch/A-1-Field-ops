create table public.fieldops_reserve_plans(
 tax_year integer primary key check(tax_year between 2020 and 2099),
 federal_rate integer check(federal_rate between 0 and 10000),
 ma_rate integer check(ma_rate between 0 and 10000),
 federal_target bigint check(federal_target>=0),
 ma_target bigint check(ma_target>=0),
 updated_at timestamptz not null default now(),
 check(coalesce(federal_rate,0)+coalesce(ma_rate,0)<=10000)
);
create table public.fieldops_estimated_payments(
 id uuid primary key, tax_year integer not null check(tax_year between 2020 and 2099),
 authority text not null check(authority in ('Federal','Massachusetts')),
 paid_on date not null, cents bigint not null check(cents>0),
 reference text not null check(length(trim(reference)) between 1 and 120),
 created_at timestamptz not null default now(), voided_at timestamptz,void_reason text
);
alter table public.fieldops_estimated_payments enable row level security;
alter table public.fieldops_reserve_plans enable row level security;
revoke all on public.fieldops_estimated_payments,public.fieldops_reserve_plans from public,anon,authenticated;
grant select,insert,update on public.fieldops_estimated_payments,public.fieldops_reserve_plans to service_role;
notify pgrst,'reload schema';
