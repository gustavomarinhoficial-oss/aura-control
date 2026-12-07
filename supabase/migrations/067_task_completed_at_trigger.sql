-- Data de conclusão das tarefas sempre certa, venha a mudança de onde vier (tela, Omar, conector):
-- virou concluída -> grava completed_at; editar uma tarefa já concluída não muda a data; voltou a ficar aberta -> limpa.
create or replace function tasks_set_completed_at() returns trigger language plpgsql as $$
begin
  if new.status = 'concluido' then
    if tg_op = 'UPDATE' and old.status = 'concluido' then
      -- já estava concluída (ex.: editaram o título): mantém a data original
      new.completed_at := coalesce(old.completed_at, new.completed_at);
    else
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;

drop trigger if exists tasks_completed_at_trg on tasks;
create trigger tasks_completed_at_trg before insert or update of status, completed_at on tasks
  for each row execute function tasks_set_completed_at();
