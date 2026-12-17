-- Etapas 4 a 7 da ativação, por influenciador: pagamento, contrato, data, briefing, conteúdo, postagem e resultados.
-- Só acrescenta colunas; nada do que existe muda.

-- etapa 4: negociação
alter table influencers add column if not exists payment_terms text;                -- condição de pagamento (ex.: 50% no fechamento e 50% depois da postagem)
alter table influencers add column if not exists contract_status text check (contract_status in ('pendente', 'enviado', 'assinado'));
alter table influencers add column if not exists finance_launched_at timestamptz;   -- quando os pagamentos foram lançados no Financeiro

-- etapas 5 e 6: data, briefing e conteúdo
alter table influencers add column if not exists post_date date;
alter table influencers add column if not exists post_time text;
alter table influencers add column if not exists briefing_url text;
alter table influencers add column if not exists content_due date;                  -- até quando o vídeo chega para aprovação
alter table influencers add column if not exists content_url text;
alter table influencers add column if not exists content_status text check (content_status in ('aguardando', 'aprovado', 'ajuste', 'publicado'));
alter table influencers add column if not exists post_url text;
alter table influencers add column if not exists post_eve_notified date;            -- trava do aviso de véspera (data da postagem avisada)
alter table influencers add column if not exists content_late_notified date;        -- trava do aviso de conteúdo atrasado (prazo avisado)

-- etapa 7: resultados
alter table influencers add column if not exists reach integer;
alter table influencers add column if not exists views integer;
alter table influencers add column if not exists interactions integer;
alter table influencers add column if not exists new_followers integer;             -- novos seguidores do cliente
alter table influencers add column if not exists result_notes text;

create index if not exists influencers_post_date_idx on influencers (post_date);
