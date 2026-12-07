-- ═════════════════════════ Upgrade 009 — Four roles, teachers' classes & subjects ═════════════════════════
-- Manarul Huda IFORD Brainery
--   1. Removes the "Committee Member" role. Roles are now: admin, teacher, parent, student.
--      Existing committee logins are kept but switched to role 'parent' with NO children, so they can
--      sign in and see nothing. Delete them or give them a proper role in Admin → Users & logins.
--   2. Teachers: phone, assigned_classes, assigned_subjects on profiles (empty = all).
--      A teacher may save attendance & timetable only for their classes, and marks only for their
--      classes AND subjects. Admins always have full access. Reading stays as before (all staff).
--
-- Run once in Supabase → SQL Editor. Safe to run again. Works whether or not you ran upgrade 008
-- (it replaces 008: its "subjects" column is renamed to "assigned_subjects").
-- Then redeploy the Edge Function:  supabase functions deploy admin-users

begin;

-- ───────────── 1. Remove the committee role ─────────────

do $$
declare n int;
begin
  update public.profiles set role = 'parent', student_ids = '{}' where role = 'committee';
  get diagnostics n = row_count;
  if n > 0 then raise notice '% committee login(s) switched to parent with no children — review them in Users & logins', n; end if;
end $$;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'teacher', 'parent', 'student'));

-- read-only committee policies (upgrade 003) and the committee part of the fest read rule (upgrade 006)
do $$
declare t text;
begin
  foreach t in array array['students', 'attendance', 'marks', 'payments', 'remarks', 'posts',
                           'homework_done', 'applicants', 'committee', 'points']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists committee_read on public.%I', t);
    end if;
  end loop;
  foreach t in array array['fest_editions', 'fest_teams', 'fest_categories', 'fest_programs',
                           'fest_participants', 'fest_entries', 'fest_results']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists fest_read on public.%I', t);
      execute format('create policy fest_read on public.%I for select to anon, authenticated using (fest_public() or is_staff())', t);
    end if;
  end loop;
end $$;

drop function if exists public.is_committee();

-- The old committee members list (table "committee") is no longer used by the app.
-- It is hidden from the public here but its rows are kept. To delete it for good, run separately:
--   drop table if exists public.committee;
do $$
begin
  if to_regclass('public.committee') is not null then
    execute 'revoke all on table public.committee from anon';
    execute 'drop policy if exists read_committee on public.committee';
  end if;
end $$;

-- ───────────── 2. Teachers: phone, assigned classes & subjects ─────────────

alter table public.profiles add column if not exists phone             text;
alter table public.profiles add column if not exists assigned_classes  text[] not null default '{}';
alter table public.profiles add column if not exists assigned_subjects text[] not null default '{}';

-- upgrade 008 called the subjects column "subjects": copy it over, then remove it
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'subjects') then
    execute 'update public.profiles set assigned_subjects = subjects where cardinality(assigned_subjects) = 0 and subjects is not null';
    execute 'alter table public.profiles drop column subjects';
  end if;
end $$;

-- only teachers carry assignments
update public.profiles set assigned_classes = '{}', assigned_subjects = '{}'
 where role <> 'teacher' and (cardinality(assigned_classes) > 0 or cardinality(assigned_subjects) > 0);

alter table public.profiles drop constraint if exists profiles_phone_check;
alter table public.profiles add constraint profiles_phone_check check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$');
create index if not exists profiles_role_idx on public.profiles (role);

-- what the signed-in teacher handles (empty = everything)
create or replace function public.my_classes() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select assigned_classes from profiles where id = auth.uid()), '{}')
$$;

create or replace function public.my_subjects() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select assigned_subjects from profiles where id = auth.uid()), '{}')
$$;

-- admin: always · teacher: no classes assigned, or the class is theirs
create or replace function public.teaches_class(p_class text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or (is_staff() and (cardinality(my_classes()) = 0 or p_class = any (my_classes())))
$$;

-- the class rule + (no subjects assigned, or the subject is theirs)
create or replace function public.teaches(p_class text, p_subject text) returns boolean
language sql stable security definer set search_path = public as $$
  select teaches_class(p_class) and (is_admin() or cardinality(my_subjects()) = 0 or p_subject = any (my_subjects()))
$$;

grant execute on function public.my_classes(), public.my_subjects(), public.teaches_class(text), public.teaches(text, text) to authenticated;

-- ───────────── 3. Attendance, marks & timetable: teachers write only their own ─────────────
-- (reading stays: all staff; parents/students keep their own family_read rules)

drop policy if exists staff_all    on public.attendance;
drop policy if exists staff_read   on public.attendance;
drop policy if exists staff_insert on public.attendance;
drop policy if exists staff_update on public.attendance;
drop policy if exists staff_delete on public.attendance;
create policy staff_read   on public.attendance for select to authenticated using (is_staff());
create policy staff_insert on public.attendance for insert to authenticated with check (teaches_class(class));
create policy staff_update on public.attendance for update to authenticated using (teaches_class(class)) with check (teaches_class(class));
create policy staff_delete on public.attendance for delete to authenticated using (teaches_class(class));

drop policy if exists staff_all    on public.marks;
drop policy if exists staff_read   on public.marks;
drop policy if exists staff_insert on public.marks;
drop policy if exists staff_update on public.marks;
drop policy if exists staff_delete on public.marks;
create policy staff_read   on public.marks for select to authenticated using (is_staff());
create policy staff_insert on public.marks for insert to authenticated
  with check (teaches((select s.class from students s where s.id = student_id), subject));
create policy staff_update on public.marks for update to authenticated
  using (teaches((select s.class from students s where s.id = student_id), subject))
  with check (teaches((select s.class from students s where s.id = student_id), subject));
create policy staff_delete on public.marks for delete to authenticated
  using (teaches((select s.class from students s where s.id = student_id), subject));

-- timetable (from upgrade 005): everyone signed in reads it; teachers change only their classes
do $$
begin
  if to_regclass('public.timetable') is not null then
    execute 'drop policy if exists staff_all    on public.timetable';
    execute 'drop policy if exists staff_insert on public.timetable';
    execute 'drop policy if exists staff_update on public.timetable';
    execute 'drop policy if exists staff_delete on public.timetable';
    execute 'create policy staff_insert on public.timetable for insert to authenticated with check (teaches_class(class))';
    execute 'create policy staff_update on public.timetable for update to authenticated using (teaches_class(class)) with check (teaches_class(class))';
    execute 'create policy staff_delete on public.timetable for delete to authenticated using (teaches_class(class))';
    execute 'grant select, insert, update, delete on table public.timetable to authenticated';
  end if;
end $$;

-- ───────────── 4. Permissions (no 403 errors) ─────────────
-- profiles: admins manage all rows (admin_all); everyone reads their own row (own_profile).
-- Not granted to anon on purpose: profiles hold phone numbers and login emails.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles, public.attendance, public.marks to authenticated;
grant select on table public.classes, public.app_settings to anon;   -- public admission form
grant usage, select on all sequences in schema public to authenticated;

commit;

notify pgrst, 'reload schema';
