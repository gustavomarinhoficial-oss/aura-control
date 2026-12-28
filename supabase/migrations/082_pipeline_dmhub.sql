-- Pipeline no modelo do DM Hub: 5 funis (Prospecção, Inbound, Social Selling, Indicações e Negociação),
-- ganho/perdido como status (com motivo da perda) e histórico de cada negócio.

alter table leads add column if not exists status text not null default 'aberto';
alter table leads add column if not exists lost_reason text;
alter table leads add column if not exists closed_at timestamptz;

alter table leads drop constraint if exists leads_funnel_check;
alter table leads drop constraint if exists leads_status_check;

-- 1) quem estava em Perdido / Fechado vira status
update leads set status = 'perdido', closed_at = coalesce(updated_at, now()) where stage = 'perdido';
update leads set status = 'ganho', closed_at = coalesce(updated_at, now()), funnel = 'negociacao', stage = 'contrato' where stage = 'fechado';

-- 2) proposta e negociação vão para o funil Negociação
update leads set funnel = 'negociacao' where stage in ('proposta', 'negociacao');

-- 3) etapas antigas do Inbound e das Indicações
update leads set stage = case stage when 'novo_lead' then 'qualificado' when 'contato' then 'in_contato' when 'reuniao' then 'in_reuniao' else stage end
where funnel = 'inbound';
update leads set stage = case stage when 'novo_lead' then 'ind_novo' when 'contato' then 'ind_contato' when 'reuniao' then 'ind_reuniao' else stage end
where funnel = 'indicacao';

-- 4) perdidos ficam guardados na primeira etapa do funil deles
update leads set stage = case funnel when 'outbound' then 'entrada' when 'inbound' then 'qualificado' when 'indicacao' then 'ind_novo' else 'r1' end
where stage = 'perdido';

alter table leads add constraint leads_funnel_check check (funnel in ('outbound', 'inbound', 'social', 'indicacao', 'negociacao'));
alter table leads add constraint leads_status_check check (status in ('aberto', 'ganho', 'perdido'));

-- Histórico do negócio (mudou de etapa, de funil, ganhou, perdeu...)
create table if not exists lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  kind text not null,
  text text not null,
  author text,
  created_at timestamptz not null default now()
);
create index if not exists lead_events_lead_idx on lead_events (lead_id, created_at desc);
alter table lead_events enable row level security;

-- Data da reunião marcada no negócio (vira uma reunião na aba Reuniões)
alter table leads add column if not exists meeting_at timestamptz;
alter table leads add column if not exists meeting_id uuid references meetings(id) on delete set null;

-- Avisos do pipeline já enviados (lembretes da reunião e resumo diário da cadência), para não repetir
create table if not exists lead_reminders_sent (
  reminder_key text primary key,
  sent_at timestamptz not null default now()
);
alter table lead_reminders_sent enable row level security;

notify pgrst, 'reload schema';
