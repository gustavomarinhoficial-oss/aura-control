-- Foto de perfil do influenciador (puxada do Instagram e guardada no nosso armazenamento)
alter table influencers add column if not exists photo_url text;
