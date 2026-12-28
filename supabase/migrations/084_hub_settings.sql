-- Preferências gerais do Hub (ex.: logo da agência)
create table if not exists hub_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table hub_settings enable row level security;
notify pgrst, 'reload schema';
