\ir 018-history-cut-preflight.sql
do $$ declare before_count bigint;
begin
 before_count:=vat_national.history_cut_unresolved();
 insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version,updated_at)
 values ('00000000-0000-0000-0000-000000000002','vaccinations','unlinked-cut-fixture','{"patientId":"missing-test-patient"}',false,1,now());
 if vat_national.history_cut_unresolved()<>before_count+1 then raise exception 'Unlinked history not detected';end if;
 begin perform vat_national.assert_history_cut_ready();raise exception 'Unexpected success';
 exception when raise_exception then if sqlerrm not like 'Corte bloqueado:%' then raise;end if;end;
 if not exists(select 1 from public.sync_records where record_id='unlinked-cut-fixture') then raise exception 'History lost';end if;
 delete from public.sync_records where record_id='unlinked-cut-fixture';
 if vat_national.history_cut_unresolved()<>before_count then raise exception 'Preflight changed data';end if;
 if has_function_privilege('authenticated','vat_national.history_cut_unresolved()','execute') or has_function_privilege('anon','vat_national.assert_history_cut_ready()','execute') then raise exception 'Private preflight exposed';end if;
end $$;
