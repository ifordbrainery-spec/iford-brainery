-- Manarul Huda IFORD Brainery — upgrade 012: working week Saturday – Thursday, Friday holiday
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Run once in Supabase → SQL Editor (after the earlier upgrades). Safe to run more than once.
--
--   1. Timetable days follow JavaScript's weekday numbers: 0 = Sunday, 1 = Monday … 4 = Thursday, 6 = Saturday.
--      Friday (5) is the weekly holiday, so it can no longer hold periods; Sunday (0) now can.
--      Earlier the timetable allowed 1–6 (Monday – Saturday), so Sunday was empty and Friday had periods.
--      Friday's periods are MOVED to Sunday, so nothing that was typed in is lost. Check Sunday's
--      column on the Timetable page afterwards and change it if Sunday follows a different plan.
--   2. teacher_names(): names only (no phone, no email) for the timetable's Teacher dropdown.
--      Admins and teachers may call it; parents, students and anon may not.
--   3. Permissions.
--
-- Attendance needs no change: any date can be saved, so Sunday works normally and an admin can still
-- record a Friday special class. The app shows Friday as "Weekly Holiday (Friday)".

-- ───────────── 1. Timetable weekdays ─────────────

-- remove the old "weekday between 1 and 6" check, whatever name it was given
do $$
declare c record;
begin
  for c in
    select con.conname
      from pg_constraint con
     where con.conrelid = 'public.timetable'::regclass
       and con.contype = 'c'
       and pg_get_constraintdef(con.oid) ilike '%weekday%'
  loop
    execute format('alter table public.timetable drop constraint %I', c.conname);
  end loop;
end $$;

-- Friday → Sunday (only where Sunday's period is still empty, so a second run changes nothing)
update public.timetable t
   set weekday = 0
 where t.weekday = 5
   and not exists (select 1 from public.timetable s
                    where s.class = t.class and s.weekday = 0 and s.period = t.period);

-- anything still on a Friday (only possible if Sunday was already filled) is dropped
delete from public.timetable where weekday = 5;

alter table public.timetable
  add constraint timetable_weekday_check
  check (weekday between 0 and 6 and weekday <> 5);   -- 6 Sat, 0 Sun, 1 Mon, 2 Tue, 3 Wed, 4 Thu; 5 Fri = holiday

comment on column public.timetable.weekday is
  '0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 6 = Saturday. Friday (5) is the weekly holiday.';

-- ───────────── 2. Teacher names for the timetable ─────────────

create or replace function public.teacher_names()
returns table (id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name
    from profiles p
   where p.role = 'teacher'
     and coalesce(p.full_name, '') <> ''
     and is_staff()                       -- admins and teachers only
   order by p.full_name
$$;

revoke all on function public.teacher_names() from public, anon;
grant execute on function public.teacher_names() to authenticated;

-- ───────────── 3. Permissions (no 403 errors) ─────────────
-- profiles stays closed to anon (it holds phone numbers and emails).
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.timetable, public.attendance to authenticated;
grant select on table public.classes, public.app_settings to anon;   -- public admission form
