create or replace function public.fieldops_set_primary_location(p_customer_id uuid,p_location_id uuid) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform 1 from public.customers where id=p_customer_id for update;
 if not found or not exists(select 1 from public.customer_locations where id=p_location_id and customer_id=p_customer_id) then raise exception 'Location not found for this customer';end if;
 update public.customer_locations set is_primary=false where customer_id=p_customer_id and is_primary and id<>p_location_id;
 update public.customer_locations set is_primary=true,updated_at=now() where id=p_location_id and customer_id=p_customer_id;
 if not found then raise exception 'Location not found';end if;
 return true;
end $$;
revoke all on function public.fieldops_set_primary_location(uuid,uuid) from public;
grant execute on function public.fieldops_set_primary_location(uuid,uuid) to anon,authenticated,service_role;
create or replace function public.fieldops_create_invoice_at_location(p_id uuid,p_customer_id uuid,p_title text,p_description text,p_items jsonb,p_service_address text,p_service_location_id uuid)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare c customers; existing invoices; fingerprint text;
begin
 if p_id is null or p_customer_id is null or nullif(btrim(p_title),'') is null or length(p_service_address)>500 then raise exception 'Choose a customer, title and valid service address';end if;
 if p_service_location_id is not null and not exists(select 1 from public.customer_locations where id=p_service_location_id and customer_id=p_customer_id) then raise exception 'Choose a property belonging to this customer';end if;
 fingerprint:=md5(jsonb_build_object('customer',p_customer_id,'title',p_title,'description',p_description,'items',p_items,'service_address',p_service_address,'service_location_id',p_service_location_id)::text);
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 select * into existing from invoices where id=p_id;
 if found then
  if existing.custom_request_hash is distinct from fingerprint then raise exception 'Request already used for a different invoice';end if;
  return jsonb_build_object('id',p_id,'existing',true);
 end if;
 select * into c from customers where id=p_customer_id;
 if not found or c.owner_id is null then raise exception 'Customer not found or owner is missing';end if;
 insert into invoices(id,owner_id,customer_id,title,description,status,subtotal,tax,total,custom_request_hash,service_address,service_location_id)
 values(p_id,c.owner_id,p_customer_id,p_title,p_description,'draft',0,0,0,fingerprint,nullif(btrim(p_service_address),''),p_service_location_id);
 perform fieldops_edit_document('invoice',p_id,p_title,p_description,p_items);
 return jsonb_build_object('id',p_id,'existing',false);
end $$;
revoke all on function public.fieldops_create_invoice_at_location(uuid,uuid,text,text,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.fieldops_create_invoice_at_location(uuid,uuid,text,text,jsonb,text,uuid) to service_role;
notify pgrst,'reload schema';
