-- Etapa 5 das tarefas: comentários (texto, link e anexo, com autor e data)
create table if not exists task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  author text,
  body text,
  link text,
  attachment_path text,
  attachment_name text,
  attachment_size integer,
  created_at timestamptz not null default now()
);
alter table task_comments enable row level security;
drop policy if exists "authenticated_all" on task_comments;
create policy "authenticated_all" on task_comments for all to authenticated using (true) with check (true);
create index if not exists task_comments_task_idx on task_comments(task_id, created_at);

-- anexos dos comentários (privado: o Hub gera links temporários)
insert into storage.buckets (id, name, public, file_size_limit)
values ('task-files', 'task-files', false, 52428800)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
