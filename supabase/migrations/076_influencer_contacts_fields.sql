-- Influenciadores, etapa 1: campos novos nos contatos e o status "sem resposta".
-- Só acrescenta colunas; nenhum dado existente muda.
alter table influencers add column if not exists requested_at date;          -- data do pedido de orçamento
alter table influencers add column if not exists response_due date;          -- prazo de resposta (padrão: pedido + 3 dias)
alter table influencers add column if not exists media_kit_url text;         -- link ou arquivo do mídia kit
alter table influencers add column if not exists followers integer;
alter table influencers add column if not exists engagement numeric(6,2);    -- % de engajamento
alter table influencers add column if not exists closed_at timestamptz;      -- quando foi marcado como fechado
alter table influencers add column if not exists no_response_at timestamptz; -- quando virou "sem resposta" sozinho

alter table influencers drop constraint if exists influencers_status_check;
alter table influencers add constraint influencers_status_check
  check (status in (
    'a_contatar', 'sem_resposta', 'em_contato', 'negociando', 'fechado',
    'video_gravado', 'aguardando_aprovacao', 'publicado',
    'recusado'
  ));

create index if not exists influencers_due_idx on influencers(status, response_due);
