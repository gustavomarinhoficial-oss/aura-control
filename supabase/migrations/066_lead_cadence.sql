-- Cadência do Outbound: em que passo o lead está e quando a cadência da etapa começou
alter table leads add column if not exists cadence_step int not null default 0;
alter table leads add column if not exists cadence_started_at date;
update leads set cadence_started_at = coalesce(updated_at, created_at)::date where cadence_started_at is null;
notify pgrst, 'reload schema';
