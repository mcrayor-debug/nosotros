-- Ejecutar DESPUÉS de habilitar la extensión pg_cron (Database > Extensions).
-- Recordatorios cada 5 minutos.
select cron.schedule('dispatch-reminders', '*/5 * * * *', $$select public.dispatch_reminders()$$);
-- Limpieza semanal del historial de cron (evita que crezca).
select cron.schedule('cron-cleanup', '0 4 * * 0',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
