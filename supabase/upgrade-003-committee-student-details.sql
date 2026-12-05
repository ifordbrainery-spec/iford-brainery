-- Committee Member role (read-only) + full student details (admission no., contacts, address, Aadhaar…).
-- Fresh install: already included at the end of schema.sql.
-- Existing database: run this file once in the SQL Editor (after upgrade-002).

-- ───────────────────────── Student details ─────────────────────────

alter table public.students add column if not exists adm_no        text unique;
alter table public.students add column if not exists whatsapp      text;
alter table public.students add column if not exists guardian      jsonb;
alter table public.students add column if not exists occupation    jsonb;
alter table public.students add column if not exists addr          jsonb;   -- {house, place, post, district, pin}
alter table public.students add column if not exists prev_school   text;
alter table public.students add column if not exists aadhaar_last4 text;    -- filled automatically from student_private

-- Sensitive details live in their own table: only admin & teachers can read or write it.
-- Parents, students and committee members never receive these rows (they only see aadhaar_last4).
create table if not exists public.student_private (
  student_id     text primary key references public.students (id) on delete cascade,
  aadhaar        text check (aadhaar is null or aadhaar ~ '^[2-9][0-9]{11}$'),
  medical_notes  text,
  updated_by     uuid default auth.uid(),
  updated_at     timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
alter table public.student_private enable row level security;
drop policy if exists staff_all on public.student_private;
create policy staff_all on public.student_private for all to authenticated using (is_staff()) with check (is_staff());

create or replace function public.trg_student_private_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  update students set aadhaar_last4 = case when new.aadhaar is null then null else right(new.aadhaar, 4) end
   where id = new.student_id;
  return new;
end $$;
drop trigger if exists student_private_sync on public.student_private;
create trigger student_private_sync before insert or update on public.student_private
  for each row execute function trg_student_private_sync();

-- ───────────────────────── Committee Member role ─────────────────────────

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'teacher', 'committee', 'parent', 'student'));

create or replace function public.is_committee() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'committee' from profiles where id = auth.uid()), false)
$$;

-- Read-only access to school records (no insert/update/delete policies → every write is refused).
-- Deliberately NOT granted: student_private (Aadhaar, medical notes), notifications, profiles of others.
do $$
declare t text;
begin
  foreach t in array array['students', 'attendance', 'marks', 'payments', 'remarks', 'posts',
                           'homework_done', 'applicants', 'committee', 'points']
  loop
    execute format('drop policy if exists committee_read on public.%I', t);
    execute format('create policy committee_read on public.%I for select to authenticated using (is_committee())', t);
  end loop;
end $$;
