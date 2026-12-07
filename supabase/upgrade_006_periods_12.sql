-- ═════════════════════════ Upgrade 006 — up to 12 periods (P1–P12) ═════════════════════════
-- Run once in Supabase → SQL Editor if you already ran upgrade_005_academic_suite.sql
-- (which allowed only 8 periods). Safe to run again. A fresh schema.sql already allows 12.

begin;

-- attendance: period 0 = whole day (daily mode), 1–12 = period-wise
alter table public.attendance drop constraint if exists attendance_period_check;
alter table public.attendance add constraint attendance_period_check check (period between 0 and 12);

-- timetable: periods 1–12
alter table public.timetable drop constraint if exists timetable_period_check;
alter table public.timetable add constraint timetable_period_check check (period between 1 and 12);

commit;

notify pgrst, 'reload schema';
