-- Influenciadores, etapa 3: finalistas aprovados pelo cliente no link público e controle de verba.
-- Só acrescenta colunas; nada existente muda.
alter table influencer_activations add column if not exists sent_to_client_at timestamptz;   -- finalistas enviados ao link do cliente
alter table influencer_activations add column if not exists client_reviewed_at timestamptz;  -- cliente respondeu todos

alter table influencers add column if not exists recommendation text;          -- por que a OWL recomenda (aparece para o cliente)
alter table influencers add column if not exists client_decision text check (client_decision in ('aprovado', 'recusado'));
alter table influencers add column if not exists client_comment text;
alter table influencers add column if not exists client_decided_at timestamptz;
alter table influencers add column if not exists closed_value numeric(12,2);   -- valor fechado na negociação (etapa 4)
