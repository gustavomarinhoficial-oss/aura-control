-- Aprovação interna (Gustavo) antes do cliente: novo status "aguardando_interna"
-- e o pedido de ajuste interno, que o cliente nunca vê.
alter table content_posts add column if not exists internal_note text;

alter table content_posts drop constraint if exists content_posts_status_check;
alter table content_posts add constraint content_posts_status_check
  check (status in ('rascunho', 'em_criacao', 'aguardando_interna', 'aguardando_aprovacao', 'ajustado', 'aprovado', 'agendado', 'publicado', 'reprovado'));
