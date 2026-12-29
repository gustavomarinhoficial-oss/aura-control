-- Metas: histórico de edições (quem mudou, o quê e por quê)
alter table goals add column if not exists edited_at timestamptz;
create table if not exists goal_edits (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references goals(id) on delete cascade,
  changed_by text,
  reason text,
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists goal_edits_goal_idx on goal_edits(goal_id, created_at desc);
alter table goal_edits enable row level security; -- só o servidor do Hub lê e grava
