-- Frentes de negócio da OWL dentro do mesmo financeiro:
--   brands   = OWL Brands (empresas, o padrão de hoje)
--   creators = OWL Creators (comissão de agenciamento de creators)
--   films    = OWL Films (coberturas de evento)
-- Tudo continua no mesmo balancete; a frente só permite ver cada uma separada.
alter table charges add column if not exists business_unit text not null default 'brands';
alter table charges drop constraint if exists charges_business_unit_check;
alter table charges add constraint charges_business_unit_check check (business_unit in ('brands', 'creators', 'films'));

alter table expenses add column if not exists business_unit text not null default 'brands';
alter table expenses drop constraint if exists expenses_business_unit_check;
alter table expenses add constraint expenses_business_unit_check check (business_unit in ('brands', 'creators', 'films'));

-- Comissão de creator (ou cobertura avulsa) pode vir de quem não é cliente cadastrado
alter table charges alter column client_id drop not null;
notify pgrst, 'reload schema';
