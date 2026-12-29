-- Login de cada pessoa da equipe (convite pelo Hub)
alter table members add column if not exists email text;
alter table members add column if not exists user_id uuid;
create unique index if not exists members_user_id_key on members(user_id) where user_id is not null;
