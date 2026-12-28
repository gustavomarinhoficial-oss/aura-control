-- Conta quantas vezes o post voltou para ajuste (reprovado/ajustado).
-- adjust_count = 0 num post aprovado = aprovado de primeira.
alter table content_posts add column if not exists adjust_count int not null default 0;

create or replace function content_posts_count_adjust() returns trigger as $$
begin
  if new.status in ('reprovado', 'ajustado')
     and old.status is distinct from new.status
     and old.status not in ('reprovado', 'ajustado') then
    new.adjust_count := coalesce(old.adjust_count, 0) + 1;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_content_posts_count_adjust on content_posts;
create trigger trg_content_posts_count_adjust
  before update of status on content_posts
  for each row execute function content_posts_count_adjust();

-- Posts que já estão ou já estiveram em ajuste contam 1
update content_posts set adjust_count = 1
where adjust_count = 0 and (status in ('reprovado', 'ajustado') or rejection_reason is not null);
