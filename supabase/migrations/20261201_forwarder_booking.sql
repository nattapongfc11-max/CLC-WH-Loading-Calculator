-- CLC Warehouse: Forwarder booking (any Forwarder - an external company that only e-mails Logistics) and WH FG dimension approval.
-- Both live in the plan payload: fwd = [ {round, forwarder (optional free text), carrier, bookingNo, invoiceNo, refNo, reqDate, confDate (ETD PTM Date), confTime (ETD PTM Time), remark} ... ] (one entry per Forwarder Booking Request round),
-- dimApproval = { result: 'ok' | 'ng', at }.  A Logistics user (plans.slide, no plans.edit) can only write the plan through plan_delivery_update(),
-- so the allowed key list of that function gets 'fwd' and 'dimApproval' (nothing else changes: same checks, same security definer / search_path).
-- Run AFTER 20261127_plans_slide_permission.sql. Rollback: 20261201_forwarder_booking_rollback.sql.
-- The app can be deployed before or after this migration: until it is run, only a Logistics user saving Forwarder data gets a clear error;
-- Slide / Cancel / Booking keep working (the app only sends fwd / dimApproval when a plan has them).

create or replace function public.plan_delivery_update(p_plan_id text, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
  allowed text[] := array['booking','slides','cancel','prep','photoReq','fwd','dimApproval'];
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
