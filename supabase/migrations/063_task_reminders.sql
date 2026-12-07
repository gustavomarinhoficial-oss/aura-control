-- Avisos de tarefas no celular (resumo das 9h30 e tarefa atrasada): registra cada aviso enviado
-- pra nunca mandar o mesmo duas vezes.
create table if not exists task_reminders_sent (
  reminder_key text primary key,
  sent_at timestamptz not null default now()
);
alter table task_reminders_sent enable row level security;

notify pgrst, 'reload schema';
