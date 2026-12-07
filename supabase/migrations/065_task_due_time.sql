-- Horário opcional nas tarefas (avisa no celular quando passa do horário sem concluir)
alter table tasks add column if not exists due_time time;
notify pgrst, 'reload schema';
