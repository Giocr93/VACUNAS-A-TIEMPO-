\ir 016-clinical-policy-review-candidate.sql
do $$ begin
 if (select count(*) from vat_national.capture_policies where id::text like '16160000-%')<>8 or exists(select 1 from vat_national.capture_policies where id::text like '16160000-%' and (enabled or clinical_reviewed or schedule_review_ref is not null)) then raise exception 'Real draft enabled without approval';end if;
 if (select count(*) from vat_national.clinical_review_register)<>16 then raise exception 'Review register incomplete';end if;
 if vat_national.clinical_dose_key('Primera')<>'1' or vat_national.clinical_dose_key('2da')<>'2' then raise exception 'Dose label equivalence failed';end if;
end $$;
select 'VAT clinical review drafts: remain disabled';
