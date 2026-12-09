-- ═════════════════════════ Upgrade 010 — Delete students & classes safely ═════════════════════════
-- Manarul Huda IFORD Brainery
--   delete_student(id)  removes one student and everything that belongs to them, in one transaction:
--                       attendance, marks, fee payments, remarks, points, notifications, homework ticks,
--                       Aadhaar/medical notes; unlinks them from parent/student logins (profiles.student_ids),
--                       from fest participants (kept as a guest entry) and from the admission they came from.
--   delete_class(id)    removes a class that has NO students, together with its pending applications,
--                       class notices/homework, attendance rows, timetable, exam subject setup and its own
--                       period timings. A class that still has students is refused.
-- Both are admin-only. Run once in Supabase → SQL Editor (after upgrade 004). Safe to run again.

begin;

create or replace function public.delete_student(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  t text;
  n int;
  out jsonb := '{}'::jsonb;
begin
  if not is_admin() then raise exception 'only an admin can delete students' using errcode = '42501'; end if;
  if not exists (select 1 from students where id = p_id) then raise exception 'student % not found', p_id; end if;

  -- records that belong to the student (deleted explicitly, so an older foreign key can never block it)
  foreach t in array array['attendance', 'marks', 'payments', 'remarks', 'points', 'notifications',
                           'homework_done', 'student_private']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from public.%I where student_id = $1', t) using p_id;
      get diagnostics n = row_count;
      out := out || jsonb_build_object(t, n);
    end if;
  end loop;

  -- links that are kept but pointed away from the student
  update profiles set student_ids = array_remove(student_ids, p_id) where p_id = any (student_ids);
  get diagnostics n = row_count;
  out := out || jsonb_build_object('logins_unlinked', n);
  update applicants set enrolled_student_id = null where enrolled_student_id = p_id;
  if to_regclass('public.fest_participants') is not null then
    execute 'update public.fest_participants set student_id = null where student_id = $1' using p_id;
  end if;

  delete from students where id = p_id;
  return out;
end $$;

create or replace function public.delete_class(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  n int;
  out jsonb := '{}'::jsonb;
begin
  if not is_admin() then raise exception 'only an admin can delete classes' using errcode = '42501'; end if;
  if not exists (select 1 from classes where id = p_id) then raise exception 'class % not found', p_id; end if;
  select count(*) into n from students where class = p_id;
  if n > 0 then
    raise exception 'class % still has % students — move or delete them first', p_id, n using errcode = '23503';
  end if;

  delete from applicants where class = p_id;           get diagnostics n = row_count; out := out || jsonb_build_object('applications', n);
  delete from posts where class = p_id;                get diagnostics n = row_count; out := out || jsonb_build_object('posts', n);
  delete from attendance where class = p_id;           get diagnostics n = row_count; out := out || jsonb_build_object('attendance', n);
  if to_regclass('public.timetable') is not null then execute 'delete from public.timetable where class = $1' using p_id; end if;
  if to_regclass('public.exam_subjects') is not null then execute 'delete from public.exam_subjects where class = $1' using p_id; end if;
  update app_settings set value = value - p_id where key = 'class_periods' and jsonb_typeof(value) = 'object';
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'assigned_classes') then
    execute 'update public.profiles set assigned_classes = array_remove(assigned_classes, $1) where $1 = any (assigned_classes)' using p_id;
  end if;

  delete from classes where id = p_id;
  return out;
end $$;

revoke execute on function public.delete_student(text), public.delete_class(text) from public, anon;
grant  execute on function public.delete_student(text), public.delete_class(text) to authenticated;

-- Permissions (no 403 errors). Row-level security still applies to direct table access.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.students, public.classes to authenticated;
grant select on table public.classes, public.app_settings to anon;   -- public admission form
grant usage, select on all sequences in schema public to authenticated;

commit;

notify pgrst, 'reload schema';
