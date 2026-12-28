-- Drafts for real inventory product codes, never enabled by this migration.
-- Source: PVU Lineamientos Generales 2026, pp. 37-38 and Annex 1 (p.64).
-- https://www.gob.mx/cms/uploads/attachment/file/1076033/LINEAMIENTOS_GENERALES_2026_rem.pdf
begin;
-- Routine primary series only. Mixed products, booster/recovery, special conditions
-- remain outside this limited set until clinician/manufacturer review. Calendar
-- bounds are enforced in 013 at order issue AND commit; days are coarse outer guards.
insert into vat_national.capture_policies
(id,product_code,vaccine_code,dose_code,route,site,min_age_days,max_age_days,enabled,doses_per_vial,stock_units,clinical_reviewed,vaccine_aliases,required_prior_dose,min_interval_days,min_age_months,max_age_months_exclusive,max_age_months_inclusive,max_age_extra_days,volume_ml)
values
('16160000-0000-0000-0000-000000000001','HEX','Hexavalente','Primera','Intramuscular','Muslo anterolateral derecho',42,1830,false,1,1,false,array['Hexavalente acelular'],null,0,null,18,null,null,0.5),
('16160000-0000-0000-0000-000000000002','HEX','Hexavalente','Segunda','Intramuscular','Muslo anterolateral derecho',70,1830,false,1,1,false,array['Hexavalente acelular'],'Primera',28,null,18,null,null,0.5),
('16160000-0000-0000-0000-000000000003','HEX','Hexavalente','Tercera','Intramuscular','Muslo anterolateral derecho',98,1830,false,1,1,false,array['Hexavalente acelular'],'Segunda',28,null,18,null,null,0.5),
('16160000-0000-0000-0000-000000000004','HEX','Hexavalente','Primera','Intramuscular','Región deltoidea izquierda',42,1830,false,1,1,false,array['Hexavalente acelular'],null,0,18,60,null,null,0.5),
('16160000-0000-0000-0000-000000000005','HEX','Hexavalente','Segunda','Intramuscular','Región deltoidea izquierda',70,1830,false,1,1,false,array['Hexavalente acelular'],'Primera',28,18,60,null,null,0.5),
('16160000-0000-0000-0000-000000000006','HEX','Hexavalente','Tercera','Intramuscular','Región deltoidea izquierda',98,1830,false,1,1,false,array['Hexavalente acelular'],'Segunda',28,18,60,null,null,0.5),
('16160000-0000-0000-0000-000000000007','ROTA','Rotavirus','Primera','Oral','Vía oral',42,245,false,1,1,false,array['Rotavirus RV1','Rotavirus monovalente'],null,0,null,8,7,29,1.5),
('16160000-0000-0000-0000-000000000008','ROTA','Rotavirus','Segunda','Oral','Vía oral',70,245,false,1,1,false,array['Rotavirus RV1','Rotavirus monovalente'],'Primera',28,null,8,7,29,1.5);
-- Formal publication approval and actual product verification required.
create table vat_national.clinical_review_register(product_code text primary key,proposed_scope text not null,review_required text not null,source_ref text not null);
alter table vat_national.clinical_review_register enable row level security;
revoke all on vat_national.clinical_review_register from public,anon,authenticated;
insert into vat_national.clinical_review_register values
('HEX','Primaria por edad y sitio','Verificar fabricante y presentación; revisar refuerzo, condiciones especiales y esquema de rescate','PVU 2026 pp.37,64'),
('ROTA','Monovalente, esquema primario','Confirmar fabricante/RV1 y antecedentes RV1/RV5 o mixtos; no habilitar mezcla por coincidencia del nombre','PVU 2026 pp.38,64'),
('HEPB_20','RN y rescate por grupo de edad','Confirmar protocolo neonatal, peso y prematuridad; resolver discrepancia 11–17 años, esquemas previos y unidades de volumen','PVU 2026 pp.37,44,64'),
('HEPB_PED','Presentación antigua','No activar automáticamente; confirmar disponibilidad y protocolo vigente','PVU 2026 pp.37,44'),
('BCG','Dosis única','Verificar peso, contraindicaciones, fabricante, vencimiento tras apertura y excepciones','PVU 2026 Anexo 1'),
('DPT','Refuerzo','Verificar esquema previo, edad y contingencia; presentación multidosis','PVU 2026 Anexo 1'),
('HEPA','Rutina / riesgo','Verificar edad, cohorte, indicación y fabricante','PVU 2026'),
('INFLUENZA','Temporada','Verificar fabricante, temporada, esquema primario y grupos de riesgo','PVU 2026'),
('OTHER','Tdpa y VSR','Separar códigos y verificar edad gestacional/indicación y fabricante','PVU 2026'),
('PCV13','Neumococo','Transición PCV13/20 y antecedentes heterólogos','PVU 2026'),
('PCV20','Neumococo','Transición PCV13/20 y antecedentes heterólogos','PVU 2026'),
('SR','Campaña / rescate','Revisar antecedente SRP, riesgo y campaña vigente','PVU 2026'),
('SRP','Esquema y rescate','Intervalos con otras vacunas vivas y excepciones de brote','PVU 2026 Anexo 1'),
('TD','Esquema / refuerzo','Antecedentes, riesgo, embarazo y periodo de refuerzo','PVU 2026'),
('VPH','Cohorte / riesgo','Grupo de edad, esquema según riesgo y campaña vigente','PVU 2026'),
('SIN_CODIGO','Hexavalente y rotavirus con código ausente','Unificar presentación contra inventario y ficha técnica; nunca adivinar por etiqueta','Inventario VAT, consulta agregada 2026-12-28');
commit;
