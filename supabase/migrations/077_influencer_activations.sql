-- Influenciadores, etapa 2: ativações (processo oficial em 7 etapas), histórico de etapas e mensagens-padrão.
-- Só cria tabelas novas e uma coluna nova nos contatos; nada existente muda.

create table if not exists influencer_activations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients(id) on delete set null,
  objective text,
  package text,                 -- ex.: 1 Reels + 3 stories
  budget numeric(12,2),         -- verba aprovada pelo cliente
  budget_open boolean not null default false, -- sem verba definida: a OWL cota e leva opções
  period_start date,
  period_end date,
  segment text,                 -- usado nas mensagens: [segmento]
  region text,                  -- [bairro/região]
  client_contact text,          -- [nome] nas mensagens para o cliente
  stage smallint not null default 1 check (stage between 1 and 7),
  stage_owner text,             -- responsável da etapa atual (nome do membro)
  stage_since timestamptz not null default now(),
  stage_due date,
  status text not null default 'andamento' check (status in ('andamento', 'concluida', 'cancelada')),
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table influencer_activations enable row level security;
drop policy if exists "authenticated_all" on influencer_activations;
create policy "authenticated_all" on influencer_activations for all to authenticated using (true) with check (true);
create index if not exists influencer_activations_stage_idx on influencer_activations(status, stage);

create table if not exists influencer_activation_events (
  id uuid primary key default gen_random_uuid(),
  activation_id uuid not null references influencer_activations(id) on delete cascade,
  from_stage smallint,
  to_stage smallint not null,
  owner text,
  task_id uuid references tasks(id) on delete set null,
  note text,
  created_by text,
  created_at timestamptz not null default now()
);
alter table influencer_activation_events enable row level security;
drop policy if exists "authenticated_all" on influencer_activation_events;
create policy "authenticated_all" on influencer_activation_events for all to authenticated using (true) with check (true);
create index if not exists influencer_activation_events_idx on influencer_activation_events(activation_id, created_at);

-- contato pertence (opcionalmente) a uma ativação; contato solto continua permitido
alter table influencers add column if not exists activation_id uuid references influencer_activations(id) on delete set null;
alter table influencers add column if not exists finalist boolean not null default false;
create index if not exists influencers_activation_idx on influencers(activation_id);

-- mensagens-padrão editáveis pela equipe na própria aba
create table if not exists influencer_message_templates (
  key text primary key,
  title text not null,
  body text not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table influencer_message_templates enable row level security;
drop policy if exists "authenticated_all" on influencer_message_templates;
create policy "authenticated_all" on influencer_message_templates for all to authenticated using (true) with check (true);
