-- Metas internas (só sócios) e externas (toda a equipe), com cálculo automático
alter table goals drop constraint if exists goals_type_check;
alter table goals add column if not exists title text;
alter table goals add column if not exists client_id uuid references clients(id) on delete set null;
alter table goals add column if not exists deadline date;
alter table goals add column if not exists current_value numeric(12,2) not null default 0;
alter table goals add column if not exists unit text;
alter table goals add column if not exists scope text not null default 'interna';
alter table goals add column if not exists metric text not null default 'manual';
alter table goals add column if not exists description text;
alter table goals add column if not exists responsible_ids uuid[] not null default '{}';
alter table goals add column if not exists achieved_at timestamptz;
alter table goals drop constraint if exists goals_scope_check;
alter table goals add constraint goals_scope_check check (scope in ('interna', 'externa'));

-- metas antigas: as automáticas de MRR e clientes viram as métricas novas
update goals set metric = 'mrr' where title is null and type = 'mrr' and metric = 'manual';
update goals set metric = 'clientes_ativos' where title is null and type = 'clientes' and metric = 'manual';

notify pgrst, 'reload schema';
