-- ═════════════════════════ Upgrade 008 — Teachers page & teacher class/subject scope ═════════════════════════
-- Manarul Huda IFORD Brainery
-- Adds to profiles (one row per login):
--   phone             teacher's phone (for WhatsApp login sharing)
--   assigned_classes  classes a teacher handles   — empty = all classes
--   subjects          subjects a teacher handles  — empty = all subjects
-- A teacher with assigned classes/subjects:
--   • sees only those classes in the app, and
--   • can save attendance only for those classes and marks only for those classes & subjects
--     (enforced here in the database, not just hidden in the app).
-- Admins are never limited. Reading records stays as before (all staff).
--
-- Run once in Supabase → SQL Editor (after upgrades 001–004). Safe to run again.
-- Then redeploy the Edge Function:  supabase functions deploy admin-users

begin;

-- ───────────── 1. New profile columns ─────────────
alter table public.profiles add column if not exists phone            text;
alter table public.profiles add column if not exists assigned_classes text[] not null default '{}';
alter table public.profiles add column if not exists subjects         text[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_phone_check;
alter table public.profiles add constraint profiles_phone_check check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$');

create index if not exists profiles_role_idx on public.profiles (role);

-- ───────────── 2. Helpers: what does the signed-in teacher handle? ─────────────
create or replace function public.my_classes() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select assigned_classes from profiles where id = auth.uid()), '{}')
$$;

create or replace function public.my_subjects() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select subjects from profiles where id = auth.uid()), '{}')
$$;

-- admin: always; teacher: when no classes are assigned, or the class is one of theirs
create or replace function public.teaches_class(p_class text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or (is_staff() and (cardinality(my_classes()) = 0 or p_class = any (my_classes())))
$$;

-- class rule above + (no subjects assigned, or the subject is one of theirs)
create or replace function public.teaches(p_class text, p_subject text) returns boolean
language sql stable security definer set search_path = public as $$
  select teaches_class(p_class) and (is_admin() or cardinality(my_subjects()) = 0 or p_subject = any (my_subjects()))
$$;

grant execute on function public.my_classes(), public.my_subjects(), public.teaches_class(text), public.teaches(text, text) to authenticated;

-- ───────────── 3. Attendance & marks: teachers write only their classes / subjects ─────────────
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

-- ───────────── 4. Permissions (no 403 errors) ─────────────
-- profiles: admins manage every row (policy admin_all); each user reads their own row (own_profile).
-- Not granted to anon on purpose: profiles hold teachers' phone numbers and login emails.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles, public.attendance, public.marks to authenticated;
grant usage, select on all sequences in schema public to authenticated;

commit;

notify pgrst, 'reload schema';
