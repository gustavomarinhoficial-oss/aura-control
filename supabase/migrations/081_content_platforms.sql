-- Um post pode ir para várias redes ao mesmo tempo.
-- Padrão: Instagram, Facebook e TikTok.
alter table content_posts add column if not exists platforms text[] not null default array['instagram', 'facebook', 'tiktok'];
