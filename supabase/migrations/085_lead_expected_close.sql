-- Previsão de fechamento do negócio (opcional)
alter table leads add column if not exists expected_close_at date;
