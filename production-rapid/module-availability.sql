-- Additive configuration only. No patient, inventory or vaccination table is modified.
begin;
create table public.vat_module_availability (
 module_key text primary key check (module_key in ('smartCapture','qrCenter','officialFormats','vaccinatedToday','coldChain','agenda','followUp','reports','monthlySummary','qualityCenter','bioManagement','nominalCensus')),
 enabled boolean not null
);
alter table public.vat_module_availability enable row level security;
revoke all on public.vat_module_availability from public,anon,authenticated;
grant select on public.vat_module_availability to authenticated;
grant update(enabled) on public.vat_module_availability to authenticated;
create policy vat_module_read on public.vat_module_availability for select to authenticated using (auth.uid() is not null);
create policy vat_module_admin_update on public.vat_module_availability for update to authenticated using ((select public.vat_is_admin())) with check ((select public.vat_is_admin()));
insert into public.vat_module_availability(module_key,enabled) values
 ('smartCapture',false),('qrCenter',true),('officialFormats',true),('vaccinatedToday',true),('coldChain',true),('agenda',true),('followUp',true),('reports',true),('monthlySummary',true),('qualityCenter',true),('bioManagement',true),('nominalCensus',true);
commit;
