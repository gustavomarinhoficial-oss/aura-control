-- Segurança: tabelas de dinheiro só para sócios (Gustavo, Gabriel, Thomas); FDMC só Gustavo e Gabriel.
-- O Hub lê tudo pelo servidor (chave de serviço, que ignora RLS), então nada quebra no app.
-- Isso fecha o acesso direto pelo navegador com o login de quem não é sócio.

create or replace function public.hub_role() returns text
language sql stable as $$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') $$;

do $$
declare t text; p record;
begin
  -- dinheiro da OWL: só sócios
  foreach t in array array['charges','services','expenses','cash_movements','cash_settings','available_cash',
    'company_assets','advance_revenue_movements','freelancer_packages','freelancer_package_videos','ceo_briefings','weekly_reports']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
        execute format('drop policy %I on public.%I', p.policyname, t);
      end loop;
      execute format($f$create policy socios_only on public.%I for all to authenticated
        using (public.hub_role() in ('gustavo','gabriel','thomas')) with check (public.hub_role() in ('gustavo','gabriel','thomas'))$f$, t);
    end if;
  end loop;

  -- FDMC: só Gustavo e Gabriel
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'fdmc\_%' loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format($f$create policy fdmc_only on public.%I for all to authenticated
      using (public.hub_role() in ('gustavo','gabriel')) with check (public.hub_role() in ('gustavo','gabriel'))$f$, t);
  end loop;
end $$;
