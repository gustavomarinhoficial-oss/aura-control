-- Reagendar post guardando a data original (e o motivo, opcional).
-- O post passa a aparecer na data nova, mas continua contando na meta do mês em que estava previsto.
alter table content_posts add column if not exists original_scheduled_date date;
alter table content_posts add column if not exists reschedule_reason text;
alter table content_posts add column if not exists rescheduled_at timestamptz;
notify pgrst, 'reload schema';
