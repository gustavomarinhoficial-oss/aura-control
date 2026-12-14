-- Tarefas, etapa 2:
-- 1) status "aguardando_cliente" + data de retorno (quando cobrar o cliente de novo)
-- 2) tipo de prazo: "fixa" (data real, padrão) ou "ate_sexta" (sem data clara; vai pra sexta da semana)
-- 3) histórico de mudanças de prazo (data antiga, nova, quem mudou, quando e motivo)
-- Nada é apagado: só entram colunas e uma tabela nova.

alter table tasks drop constraint if exists tasks_status_check;
alter table tasks add constraint tasks_status_check
  check (status in ('pendente', 'em_andamento', 'aguardando_cliente', 'concluido'));

alter table tasks add column if not exists follow_up_date date;

alter table tasks add column if not exists due_kind text not null default 'fixa';
alter table tasks drop constraint if exists tasks_due_kind_check;
alter table tasks add constraint tasks_due_kind_check check (due_kind in ('fixa', 'ate_sexta'));

create table if not exists task_due_changes (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  old_date date,
  new_date date,
  changed_by text,
  reason text,
  changed_at timestamptz not null default now()
);

alter table task_due_changes enable row level security;
drop policy if exists "authenticated_all" on task_due_changes;
create policy "authenticated_all" on task_due_changes for all to authenticated using (true) with check (true);
create index if not exists task_due_changes_task_idx on task_due_changes(task_id, changed_at);

notify pgrst, 'reload schema';
