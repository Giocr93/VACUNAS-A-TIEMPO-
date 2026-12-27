-- DO NOT APPLY separately: requires coordinated frontend and backend change plus tests.
-- This disables legacy broad list, full remote detail and remote update.
-- Existing family confirmation/administrator clients must first migrate to purpose-specific RPCs.
begin;
revoke execute on function public.vat_superadmin_global_patients(),public.vat_get_global_patient_record(uuid),public.vat_update_global_patient_record(uuid,jsonb) from public,anon,authenticated;
commit;
