-- Pipeline com 3 funis: inbound, outbound (prospecção ativa) e indicação/leads soltos.
alter table leads add column if not exists funnel text not null default 'inbound';

-- os leads que já existem entram no funil pela origem
update leads set funnel = case
  when origem = 'Prospecção ativa' then 'outbound'
  when origem in ('Indicação', 'Parceiro') then 'indicacao'
  else 'inbound'
end
where funnel = 'inbound' and origem in ('Prospecção ativa', 'Indicação', 'Parceiro');

-- os estágios novos do outbound não podem esbarrar numa trava antiga de estágio
do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_class t on t.oid = con.conrelid
    where t.relname = 'leads' and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%stage%'
  loop
    execute format('alter table leads drop constraint %I', c.conname);
  end loop;
end $$;

alter table leads drop constraint if exists leads_funnel_check;
alter table leads add constraint leads_funnel_check check (funnel in ('inbound', 'outbound', 'indicacao'));

notify pgrst, 'reload schema';
