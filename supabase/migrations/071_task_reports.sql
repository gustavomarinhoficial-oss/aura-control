-- Relatórios de tarefas: um retrato leve (JSON) de cada semana, guardado para sempre.
-- Gerado toda sexta às 16h (semanal) ou na hora, para qualquer período (avulso).
-- Serve para baixar e mandar para a IA, e o conector do Claude consulta direto daqui.
create table if not exists task_reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'semanal' check (kind in ('semanal', 'avulso')),
  period_start date not null,
  period_end date not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table task_reports enable row level security;
drop policy if exists "authenticated_all" on task_reports;
create policy "authenticated_all" on task_reports for all to authenticated using (true) with check (true);

-- uma semanal por semana (se gerar de novo, substitui)
create unique index if not exists task_reports_weekly_uniq on task_reports(period_start, period_end) where kind = 'semanal';
create index if not exists task_reports_period_idx on task_reports(period_start desc);

notify pgrst, 'reload schema';
