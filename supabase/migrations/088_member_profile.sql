-- Perfil de cada pessoa da equipe (página /perfil)
alter table members add column if not exists job_title text;
alter table members add column if not exists team text;
alter table members add column if not exists nickname text;
alter table members add column if not exists bio text;
alter table members add column if not exists cover_url text;
alter table members add column if not exists presence text not null default 'disponivel';
alter table members add column if not exists status_message text;
alter table members add column if not exists avatar_icon text;
