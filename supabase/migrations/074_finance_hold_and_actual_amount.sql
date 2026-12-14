-- Financeiro: lançamento "em espera" ou "anulado" (com motivo) e valor real opcional.
-- em_espera: não conta como atrasado, nem em a pagar/receber, nem no previsto (aparece à parte).
-- anulado: sai de todos os totais, mas continua no histórico com o motivo.
-- actual_amount: quando preenchido, os totais usam ele no lugar do valor previsto (amount).
alter table charges add column if not exists hold_status text check (hold_status in ('em_espera', 'anulado'));
alter table charges add column if not exists hold_reason text;
alter table charges add column if not exists actual_amount numeric(12,2);

alter table expenses add column if not exists hold_status text check (hold_status in ('em_espera', 'anulado'));
alter table expenses add column if not exists hold_reason text;
alter table expenses add column if not exists actual_amount numeric(12,2);

alter table fdmc_entries add column if not exists hold_status text check (hold_status in ('em_espera', 'anulado'));
alter table fdmc_entries add column if not exists hold_reason text;
alter table fdmc_entries add column if not exists actual_amount numeric(12,2);
