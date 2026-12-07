-- ═════════════════════════ Upgrade 007 — class-wise period timings, up to 12 periods ═════════════════════════
-- Manarul Huda IFORD Brainery
-- Run once in Supabase → SQL Editor, after upgrade_005_academic_suite.sql. Safe to run again.
-- (It also covers upgrade 006, so you don't need to run 006 separately.)
--
-- Where the timings are stored (table app_settings, no new table needed):
--   key 'periods'        → the default schedule for every class   [{"start": "09:30", "end": "10:15"}, …]
--   key 'class_periods'  → classes with their own timings          {"9": [{"start": "09:15", "end": "10:00"}, …]}
-- A class that is not listed in class_periods uses the default schedule.

begin;

-- ───────────── 1. Allow periods P1–P12 ─────────────
-- attendance: period 0 = whole day (daily mode), 1–12 = period-wise
alter table public.attendance drop constraint if exists attendance_period_check;
alter table public.attendance add constraint attendance_period_check check (period between 0 and 12);

-- timetable: periods 1–12
alter table public.timetable drop constraint if exists timetable_period_check;
alter table public.timetable add constraint timetable_period_check check (period between 1 and 12);

-- ───────────── 2. Per-class period schedules ─────────────
insert into public.app_settings (key, value) values ('class_periods', '{}'::jsonb)
on conflict (key) do nothing;

-- keep the stored shapes sane: 1–12 periods in each schedule, class_periods is an object
alter table public.app_settings drop constraint if exists app_settings_periods_shape;
alter table public.app_settings add constraint app_settings_periods_shape check (
  (key <> 'periods' or (jsonb_typeof(value) = 'array' and jsonb_array_length(value) between 1 and 12))
  and (key <> 'class_periods' or jsonb_typeof(value) = 'object')
);

-- ───────────── 3. Permissions (no 403 errors) ─────────────
-- Row-level security is unchanged: only admins change settings, admins/teachers change the
-- timetable and attendance, parents/students read their own child's attendance.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.app_settings, public.timetable, public.attendance to authenticated;
grant select on table public.app_settings to anon;          -- public admission form reads the settings
grant usage, select on all sequences in schema public to authenticated;

commit;

notify pgrst, 'reload schema';
