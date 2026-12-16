-- Service locations are private customer subprofiles, not billing addresses.
create table if not exists public.customer_locations(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references public.customers(id) on delete cascade,
 label text not null check(length(btrim(label)) between 1 and 120),
 address text not null check(length(btrim(address)) between 1 and 250),
 city text not null default '' check(length(city)<=120),
 state text not null default 'MA' check(length(state)<=40),
 zip text not null default '' check(length(zip)<=20),
 access_notes text not null default '' check(length(access_notes)<=4000),
 equipment_notes text not null default '' check(length(equipment_notes)<=4000),
 notes text not null default '' check(length(notes)<=4000),
 is_primary boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,customer_id)
);
create index if not exists customer_locations_customer_idx on public.customer_locations(customer_id,created_at);
create unique index if not exists customer_locations_primary_idx on public.customer_locations(customer_id) where is_primary;
alter table public.customer_locations enable row level security;
create policy location_owner on public.customer_locations for all to authenticated using(exists(select 1 from public.customers c where c.id=customer_id and c.owner_id=(select auth.uid()))) with check(exists(select 1 from public.customers c where c.id=customer_id and c.owner_id=(select auth.uid())));
create policy location_key_access on public.customer_locations for all to anon using((select public.fieldops_key_ok())) with check((select public.fieldops_key_ok()));
revoke all on public.customer_locations from public,anon,authenticated;
grant select,insert,update on public.customer_locations to anon,authenticated;
grant all on public.customer_locations to service_role;
-- Existing customer addresses are copied into independent profiles, not overwritten.
insert into public.customer_locations(customer_id,label,address,city,state,zip,is_primary)
select c.id,'Primary address',btrim(c.address),coalesce(c.city,''),coalesce(c.state,''),coalesce(c.zip,''),true
from public.customers c where nullif(btrim(c.address),'') is not null and length(btrim(c.address))<=250 and length(coalesce(c.city,''))<=120 and length(coalesce(c.state,''))<=40 and length(coalesce(c.zip,''))<=20
and not exists(select 1 from public.customer_locations l where l.customer_id=c.id);
create or replace function public.fieldops_seed_primary_location() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if nullif(btrim(new.address),'') is not null and length(btrim(new.address))<=250 and length(coalesce(new.city,''))<=120 and length(coalesce(new.state,''))<=40 and length(coalesce(new.zip,''))<=20 then
  insert into public.customer_locations(customer_id,label,address,city,state,zip,is_primary) values(new.id,'Primary address',btrim(new.address),coalesce(new.city,''),coalesce(new.state,''),coalesce(new.zip,''),true) on conflict do nothing;
 end if;
 return new;
end $$;
create trigger fieldops_seed_primary_location after insert on public.customers for each row execute function public.fieldops_seed_primary_location();
alter table public.estimates add column if not exists service_address text check(length(service_address)<=500), add column if not exists service_location_id uuid;
alter table public.jobs add column if not exists service_location_id uuid;
alter table public.invoices add column if not exists service_address text check(length(service_address)<=500), add column if not exists service_location_id uuid;
alter table public.estimates add constraint estimates_service_location_owner_fk foreign key(service_location_id,customer_id) references public.customer_locations(id,customer_id);
alter table public.jobs add constraint jobs_service_location_owner_fk foreign key(service_location_id,customer_id) references public.customer_locations(id,customer_id);
alter table public.invoices add constraint invoices_service_location_owner_fk foreign key(service_location_id,customer_id) references public.customer_locations(id,customer_id);
create index if not exists estimates_service_location_idx on public.estimates(service_location_id);
create index if not exists jobs_service_location_idx on public.jobs(service_location_id);
create index if not exists invoices_service_location_idx on public.invoices(service_location_id);
-- The existing atomic estimate-save RPC already stores the validated editor context.
create or replace function public.fieldops_quote_location() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare f jsonb; a text; l text; j jobs;
begin
 f:=new.estimator_context->'fields';
 if new.job_id is not null then
  select * into j from public.jobs where id=new.job_id and customer_id=new.customer_id;
  if found and nullif(btrim(j.address),'') is not null then
   new.service_address:=j.address;new.service_location_id:=j.service_location_id;return new;
  end if;
 end if;
 if f ? 'estServiceAddress' then
  a:=nullif(btrim(f->>'estServiceAddress'),'');l:=nullif(btrim(f->>'estServiceLocationId'),'');
  if length(a)>500 then raise exception 'Service address is too long';end if;
  new.service_address:=a;new.service_location_id:=case when l is null then null else l::uuid end;
  if new.service_location_id is not null and not exists(select 1 from public.customer_locations where id=new.service_location_id and customer_id=new.customer_id) then raise exception 'Choose a location belonging to this customer';end if;
 end if;
 return new;
end $$;
create trigger fieldops_quote_location before insert or update of estimator_context,job_id,customer_id on public.estimates for each row execute function public.fieldops_quote_location();
-- Jobs created from approved estimates retain the selected property.
create or replace function public.fieldops_job_location() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare e estimates;
begin
 if new.source_estimate_id is not null then
  select * into e from public.estimates where id=new.source_estimate_id and customer_id=new.customer_id;
  if found and nullif(btrim(e.service_address),'') is not null then new.address:=e.service_address;new.service_location_id:=e.service_location_id;end if;
 end if;
 return new;
end $$;
create trigger fieldops_job_location before insert on public.jobs for each row execute function public.fieldops_job_location();
-- Invoices created from a quote or job inherit its frozen service address.
create or replace function public.fieldops_invoice_location() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare e estimates; j jobs;
begin
 if new.estimate_id is not null then
  select * into e from public.estimates where id=new.estimate_id and customer_id=new.customer_id;
  if found and nullif(btrim(e.service_address),'') is not null then new.service_address:=e.service_address;new.service_location_id:=e.service_location_id;return new;end if;
 end if;
 if new.job_id is not null then
  select * into j from public.jobs where id=new.job_id and customer_id=new.customer_id;
  if found and nullif(btrim(j.address),'') is not null then new.service_address:=j.address;new.service_location_id:=j.service_location_id;end if;
 end if;
 return new;
end $$;
create trigger fieldops_invoice_location before insert or update of estimate_id,job_id on public.invoices for each row execute function public.fieldops_invoice_location();
create or replace function public.fieldops_document_data(p_kind text,p_id uuid)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare d jsonb; c jsonb; j jsonb; its jsonb; pays jsonb:='[]'; parent jsonb; a text;
begin
 if p_kind='estimate' then
  select to_jsonb(e) into d from estimates e where id=p_id;
  select coalesce(jsonb_agg(to_jsonb(i) order by sort_order,id),'[]') into its from estimate_items i where estimate_id=p_id;
 elsif p_kind in ('invoice','completion','receipt') then
  select to_jsonb(i) into d from invoices i where id=p_id;
  select coalesce(jsonb_agg(to_jsonb(i) order by sort_order,id),'[]') into its from invoice_items i where invoice_id=p_id;
  select coalesce(jsonb_agg(to_jsonb(p) order by created_at,id),'[]') into pays from payments p where invoice_id=p_id;
 elsif p_kind='change_order' then
  select to_jsonb(co) into d from fieldops_change_orders co where id=p_id;
  its:=d->'items';
  if d->>'parent_kind'='estimate' then select to_jsonb(e) into parent from estimates e where id=(d->>'parent_id')::uuid;
  else select to_jsonb(i) into parent from invoices i where id=(d->>'parent_id')::uuid;end if;
  d:=d||jsonb_build_object('parent_number',coalesce(parent->'estimate_number',parent->'invoice_number'),'subtotal',d->'total','tax',0);
 else raise exception 'Invalid document type';end if;
 if d is null then raise exception 'Document not found';end if;
 select to_jsonb(x) into c from customers x where id=(d->>'customer_id')::uuid;
 select to_jsonb(x) into j from jobs x where id=(d->>'job_id')::uuid;
 -- Only the frozen address is exposed; property notes and other addresses never enter customer documents.
 a:=coalesce(nullif(btrim(d->>'service_address'),''),nullif(btrim(parent->>'service_address'),''));
 if a is not null then j:=coalesce(j,'{}'::jsonb)||jsonb_build_object('address',a);end if;
 d:=d-array['estimator_context','create_request_payload','service_location_id'];
 return jsonb_build_object('kind',p_kind,'doc',d,'customer',coalesce(c,'{}'),'job',coalesce(j,'{}'),'items',its,'payments',pays);
end $$;
notify pgrst,'reload schema';
