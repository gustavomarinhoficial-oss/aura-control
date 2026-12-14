-- Etapa 4 das tarefas: modelos e tarefas recorrentes.

-- Modelo: uma tarefa marcada como modelo some da lista e dos relatórios
-- e vira opção em "Usar modelo" (copia título, descrição e checklist).
alter table tasks add column if not exists is_template boolean not null default false;
create index if not exists tasks_is_template_idx on tasks(is_template) where is_template;

-- Tarefa recorrente: a regra fica aqui e o Hub cria a tarefa sozinho no dia e horário
create table if not exists task_recurrences (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  client_id uuid references clients(id) on delete set null,
  lead_id uuid references leads(id) on delete set null,
  is_global boolean not null default false,
  priority text not null default 'media',
  assignee_ids uuid[] not null default '{}',
  checklist text[] not null default '{}',
  frequency text not null default 'semanal' check (frequency in ('semanal', 'mensal')),
  weekdays smallint[] not null default '{1}',   -- 0 = domingo ... 6 = sábado
  month_day smallint check (month_day between 1 and 31),
  run_time text not null default '10:00',      -- HH:MM, horário de Brasília
  active boolean not null default true,
  last_run_date date,
  workspace text not null default 'owl',
  created_by text,
  created_at timestamptz not null default now()
);
alter table task_recurrences enable row level security;
drop policy if exists "authenticated_all" on task_recurrences;
create policy "authenticated_all" on task_recurrences for all to authenticated using (true) with check (true);

-- de qual recorrência a tarefa veio
alter table tasks add column if not exists recurrence_id uuid references task_recurrences(id) on delete set null;

-- Primeiro modelo: "MODELO · Ativação com influenciador v2"
update tasks set is_template = true,
  title = trim(regexp_replace(title, '^\s*MODELO\s*[·\-:]\s*', '', 'i'))
where title ilike 'MODELO%Ativa%influenciador%v2%';

notify pgrst, 'reload schema';
