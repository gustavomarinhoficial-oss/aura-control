-- Despesa ligada a uma pessoa da equipe (salário, freela, pró-labore...)
alter table expenses add column if not exists member_id uuid references members(id) on delete set null;
