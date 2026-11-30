-- Rollback of 20261201_forwarder_booking.sql: plan_delivery_update() accepts only booking / slides / cancel / prep / photoReq again.
-- Plans that already carry fwd / dimApproval keep them in their payload (they are simply no longer writable by plans.slide users).

create or replace function public.plan_delivery_update(p_plan_id text, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array['booking','slides','cancel','prep','photoReq'];
  cur jsonb;
begin
  if (select auth.uid()) is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not ((select public.clc_can('plans.slide')) or (select public.clc_can('plans.edit'))) then
    raise exception 'สิทธิ์ของคุณไม่สามารถ Slide / Cancel ได้ (plans.slide)' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'patch must be a JSON object' using errcode = '22023'; end if;
  select s.payload into cur from public.shipment_plans s
   where s.plan_id = p_plan_id
     and ((select public.clc_can('plans.view')) or ((select public.clc_can('plans.view_own')) and s.created_by = (select auth.uid())))
   for update;
  if not found then raise exception 'plan not found' using errcode = 'P0002'; end if;
  cur := coalesce(cur, '{}'::jsonb);
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any (allowed)) then raise exception 'field % can not be changed with plans.slide', k using errcode = '42501'; end if;
    if jsonb_typeof(p_patch -> k) = 'null' then cur := cur - k; else cur := cur || jsonb_build_object(k, p_patch -> k); end if;
  end loop;
  update public.shipment_plans set payload = cur, updated_at = now(), updated_by = (select auth.uid()) where plan_id = p_plan_id;
end
$$;

revoke all on function public.plan_delivery_update(text, jsonb) from public, anon;
grant execute on function public.plan_delivery_update(text, jsonb) to authenticated;
