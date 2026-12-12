alter table public.fieldops_proposal_requests add column revised_document_id uuid references public.fieldops_documents(id) on delete restrict;
CREATE OR REPLACE FUNCTION public.fieldops_apply_proposal_options(p_token text, p_request_id uuid, p_selections jsonb, p_expected_details jsonb, p_new_details jsonb, p_new_token text, p_html text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare old_doc fieldops_documents; new_doc fieldops_documents; e estimates; r fieldops_proposal_requests; config fieldops_proposal_settings; current_data jsonb; original_data jsonb; item jsonb; extra numeric:=0; scope_text text; next_order integer; current_snapshot jsonb; new_total numeric; chosen_count integer;
begin
 select * into old_doc from fieldops_documents where token=p_token and kind='estimate';
 if not found then raise exception 'Proposal unavailable';end if;
 select * into e from estimates where id=old_doc.source_id for update;
 select * into old_doc from fieldops_documents where token=p_token and kind='estimate' for update;
 select * into r from fieldops_proposal_requests where id=p_request_id;
 if found then
  if r.document_id<>old_doc.id or r.kind<>'options' or r.selections<>p_selections or r.revised_document_id is null then raise exception 'Request conflict';end if;
  select * into new_doc from fieldops_documents where id=r.revised_document_id;
  if new_doc.superseded_at is not null or new_doc.expires_at<=now() then raise exception 'Revised proposal expired or replaced';end if;
  return jsonb_build_object('id',r.id,'kind','options','status',r.status,'revised_token',new_doc.token,'total',new_doc.snapshot->'doc'->'total');
 end if;
 if old_doc.signed_at is not null or old_doc.superseded_at is not null or old_doc.expires_at<=now() or e.archived_at is not null or e.approved_at is not null or e.status not in ('draft','sent') then raise exception 'Proposal changed, expired or approved';end if;
 if old_doc.snapshot->>'template_version' is distinct from '34' then raise exception 'Prepare an updated proposal before changing options';end if;
 if coalesce(e.tax,0)<>0 then raise exception 'Taxed proposal requires office review before changing options';end if;
 if exists(select 1 from fieldops_documents where source_id=e.id and kind='estimate' and signed_at is not null) or exists(select 1 from fieldops_change_orders where parent_kind='estimate' and parent_id=e.id and status='draft') then raise exception 'Signed or pending change order requires office review';end if;
 select * into config from fieldops_proposal_settings where estimate_id=e.id for update;
 if not found or config.details is distinct from p_expected_details then raise exception 'Options changed. Ask A-1 for an updated proposal';end if;
 current_data:=fieldops_document_data('estimate',e.id);
 original_data:=old_doc.snapshot-array['terms','authorization','html','css','logo','template_version'];
 if (current_data-'doc') is distinct from (original_data-'doc') or (current_data->'doc'-array['status','updated_at','sent_at']) is distinct from (original_data->'doc'-array['status','updated_at','sent_at']) then raise exception 'Proposal changed. Ask A-1 for an updated proposal';end if;
 if jsonb_typeof(p_selections) is distinct from 'array' or jsonb_array_length(p_selections) not between 1 and 12 or jsonb_array_length(current_data->'items')+jsonb_array_length(p_selections)>100 then raise exception 'Invalid option selection';end if;
 select count(distinct value->>'id') into chosen_count from jsonb_array_elements(p_selections);
 if chosen_count<>jsonb_array_length(p_selections) or (select count(*) from jsonb_array_elements(p_selections) where value->>'type'='package')>1 then raise exception 'Choose distinct options and at most one package';end if;
 scope_text:=coalesce(e.description,'')||E'\n\nSelected upgrades:';
 select coalesce(max(sort_order),0) into next_order from estimate_items where estimate_id=e.id;
 for item in select value from jsonb_array_elements(p_selections) loop
  if not exists(select 1 from jsonb_array_elements(config.details->'options') o where o.value=item) or jsonb_typeof(item->'price') is distinct from 'number' or (item->>'price')::numeric<0 or (item->>'price')::numeric>1000000000 or round((item->>'price')::numeric,2)<>(item->>'price')::numeric then raise exception 'Selected option is not available';end if;
  extra:=extra+(item->>'price')::numeric;
  scope_text:=scope_text||E'\n'||item->>'title'||': '||item->>'description';
  next_order:=next_order+1;
  insert into estimate_items(estimate_id,description,quantity,unit_price,line_total,sort_order) values(e.id,'Selected upgrade: '||item->>'title',1,(item->>'price')::numeric,(item->>'price')::numeric,next_order);
 end loop;
 new_total:=e.total+extra;
 if length(scope_text)>20000 or new_total>1000000000 or e.subtotal+extra<0 then raise exception 'Revised quote is too large';end if;
 if p_new_details->'options' is distinct from '[]'::jsonb or length(p_html)>3500000 or p_new_token !~ '^[A-Za-z0-9_-]{32,200}$' then raise exception 'Invalid revised proposal';end if;
 update estimates set description=scope_text,subtotal=e.subtotal+extra,total=new_total,estimator_context=null,updated_at=now() where id=e.id;
 update fieldops_proposal_settings set details=p_new_details,updated_at=now() where estimate_id=e.id;
 current_snapshot:=fieldops_document_data('estimate',e.id)||jsonb_build_object('terms',old_doc.snapshot->'terms','authorization',old_doc.snapshot->'authorization','html',p_html,'css',old_doc.snapshot->'css','logo',old_doc.snapshot->'logo','template_version',34);
 update fieldops_documents set superseded_at=now() where kind='estimate' and source_id=e.id and signed_at is null and superseded_at is null;
 insert into fieldops_documents(kind,source_id,token,snapshot,expires_at) values('estimate',e.id,p_new_token,current_snapshot,old_doc.expires_at) returning * into new_doc;
 insert into fieldops_proposal_requests(id,document_id,estimate_id,kind,selections,message,indicative_total,status,reviewed_at,revised_document_id) values(p_request_id,old_doc.id,e.id,'options',p_selections,'',new_total,'reviewed',now(),new_doc.id) returning * into r;
 return jsonb_build_object('id',r.id,'kind','options','status',r.status,'revised_token',new_doc.token,'total',new_total);
end $function$
;
revoke all on function public.fieldops_apply_proposal_options(text,uuid,jsonb,jsonb,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.fieldops_apply_proposal_options(text,uuid,jsonb,jsonb,jsonb,text,text) to service_role;
