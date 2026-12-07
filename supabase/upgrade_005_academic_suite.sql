-- ═════════════════════════ Upgrade 005 — Academic suite ═════════════════════════
-- Manarul Huda IFORD Brainery
--   1. Daily attendance (Present / Absent / Leave) alongside period-wise attendance
--   2. Exams & progress card: exams, subjects and max marks per class
--   3. Notice board: links and pinned notices
--   4. Weekly timetable per class (+ homework / study-material links via posts.link)
--   5. Annual class promotion (promote_students function)
--
-- Run once in Supabase → SQL Editor, after upgrades 001–004 (or after a fresh schema.sql, which already
-- contains this as section 9). Safe to run again: every step checks what is already there.
-- Privacy is unchanged: student_private (Aadhaar, medical notes) stays staff-only and is not touched here.

begin;

-- ───────────────────────── 1. Daily attendance ─────────────────────────
-- period 0 = the whole day (daily mode); periods 1–12 = period-wise marks.
-- status: P present · A absent · L late · E leave (approved leave; not counted against the attendance %)

alter table public.attendance drop constraint if exists attendance_status_check;
alter table public.attendance add constraint attendance_status_check check (status in ('P', 'A', 'L', 'E'));
alter table public.attendance drop constraint if exists attendance_period_check;
alter table public.attendance add constraint attendance_period_check check (period between 0 and 12);
create index if not exists attendance_class_date_idx on public.attendance (class, date);

-- ───────────────────────── 2. Exams ─────────────────────────

create table if not exists public.exams (
  id             text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name           jsonb not null,                      -- {"en": "First Term Exam", "ml": "ഒന്നാം പാദവാർഷിക പരീക്ഷ"}
  start_date     date,
  end_date       date,
  academic_year  text check (academic_year is null or academic_year ~ '^20\d{2}-\d{2}$'),   -- '2026-27'
  default_max    int  not null default 100 check (default_max between 1 and 1000),
  sort           int,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  constraint exams_dates_check check (end_date is null or start_date is null or end_date >= start_date)
);

insert into public.exams (id, name, start_date, end_date, academic_year, default_max, sort) values
  ('ut1', '{"en": "Unit Test 1", "ml": "യൂണിറ്റ് ടെസ്റ്റ് 1"}',              '2026-07-15', null,         '2026-27',  50, 1),
  ('t1',  '{"en": "First Term Exam", "ml": "ഒന്നാം പാദവാർഷിക പരീക്ഷ"}',      '2026-08-20', null,         '2026-27', 100, 2),
  ('ut2', '{"en": "Unit Test 2", "ml": "യൂണിറ്റ് ടെസ്റ്റ് 2"}',              '2026-10-28', null,         '2026-27',  50, 3),
  ('t2',  '{"en": "Second Term Exam", "ml": "രണ്ടാം പാദവാർഷിക പരീക്ഷ"}',     '2026-12-14', '2026-12-22', '2026-27', 100, 4),
  ('ut3', '{"en": "Unit Test 3", "ml": "യൂണിറ്റ് ടെസ്റ്റ് 3"}',              '2027-01-28', null,         '2026-27',  50, 5),
  ('an',  '{"en": "Annual Exam", "ml": "വാർഷിക പരീക്ഷ"}',                   '2027-03-02', '2027-03-12', '2026-27', 100, 6)
on conflict (id) do nothing;

-- any exam id already used in marks gets an exam row too, so the foreign key below can be added
insert into public.exams (id, name, academic_year)
select distinct m.exam_id, jsonb_build_object('en', m.exam_id, 'ml', m.exam_id), null::text
from public.marks m
where m.exam_id ~ '^[A-Za-z0-9_-]{1,40}$'
on conflict (id) do nothing;

-- subjects and max marks for each class in each exam
create table if not exists public.exam_subjects (
  exam_id    text not null references public.exams (id) on delete cascade,
  class      text not null references public.classes (id) on update cascade on delete cascade,
  subject    text not null,                          -- subject id from app_settings.subjects
  max_marks  int  not null check (max_marks between 1 and 1000),
  sort       int  not null default 0,
  primary key (exam_id, class, subject)
);
create index if not exists exam_subjects_class_idx on public.exam_subjects (class);

-- default setup: every class × every active subject, with the exam's default max
insert into public.exam_subjects (exam_id, class, subject, max_marks, sort)
select e.id, c.id, s.value ->> 'id', e.default_max, (s.ord - 1)::int
from public.exams e
cross join public.classes c
cross join lateral jsonb_array_elements(coalesce((select value from public.app_settings where key = 'subjects'), '[]'::jsonb))
  with ordinality as s(value, ord)
where e.id in ('ut1', 't1', 'ut2', 't2', 'ut3', 'an')
  and coalesce((s.value ->> 'active')::boolean, true)
  and (s.value ->> 'id') is not null
  and not exists (select 1 from public.exam_subjects x where x.exam_id = e.id and x.class = c.id)
on conflict do nothing;

-- marks must belong to a real exam; an exam with marks can't be deleted (the app also blocks it)
alter table public.marks drop constraint if exists marks_exam_id_fkey;
alter table public.marks add constraint marks_exam_id_fkey
  foreign key (exam_id) references public.exams (id) on update cascade on delete restrict;

-- ───────────────────────── 3. Notice board: links & pinned ─────────────────────────

alter table public.posts add column if not exists link   text;
alter table public.posts add column if not exists pinned boolean not null default false;
alter table public.posts drop constraint if exists posts_link_check;
alter table public.posts add constraint posts_link_check check (link is null or link ~* '^https?://\S+$');

-- ───────────────────────── 4. Timetable ─────────────────────────

create table if not exists public.timetable (
  class     text     not null references public.classes (id) on update cascade on delete cascade,
  weekday   smallint not null check (weekday between 1 and 6),   -- 1 = Monday … 6 = Saturday
  period    smallint not null check (period between 1 and 12),
  subject   text,                                                -- subject id from app_settings.subjects
  teacher   text,
  primary key (class, weekday, period)
);

-- ───────────────────────── Settings ─────────────────────────

insert into public.app_settings (key, value) values
  ('academic_year', '"2026-27"'),
  ('attendance_mode', '"daily"'),
  ('periods', '[
     {"start": "09:30", "end": "10:15"}, {"start": "10:15", "end": "11:00"}, {"start": "11:15", "end": "12:00"},
     {"start": "12:00", "end": "12:45"}, {"start": "13:45", "end": "14:30"}, {"start": "14:30", "end": "15:15"}
   ]')
on conflict (key) do nothing;

-- ───────────────────────── 5. Annual class promotion ─────────────────────────
-- Moves the given students to p_to in one transaction:
--   • new roll numbers after the students already in p_to (in the order of their old roll numbers)
--   • adds {year, cls: old class, note} to the start of each student's history
--   • optionally sets the academic year (p_new_year, e.g. '2027-28')
-- Marks, attendance, fees and points are left as they are. Admin only.

create or replace function public.promote_students(
  p_ids text[], p_to text, p_year text, p_note jsonb default null, p_new_year text default null
) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int; base int;
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;
  if not exists (select 1 from classes where id = p_to) then raise exception 'unknown class %', p_to; end if;
  if p_new_year is not null and p_new_year !~ '^20\d{2}-\d{2}$' then raise exception 'bad academic year %', p_new_year; end if;

  select count(*) into n from students where id = any (p_ids);
  if n <> cardinality(array(select distinct unnest(p_ids))) then raise exception 'unknown student id'; end if;

  -- lock the target class and the moved students
  perform 1 from students where class = p_to or id = any (p_ids) for update;
  select coalesce(max(roll), 0) into base from students where class = p_to and not (id = any (p_ids));

  -- step 1: park moved students on temporary negative rolls (keeps unique (class, roll) happy)
  with o as (select id, row_number() over (order by roll, id) as rn from students where id = any (p_ids))
  update students s set roll = -o.rn from o where s.id = o.id;

  -- step 2: move them with their new rolls and history
  with o as (select id, row_number() over (order by roll desc, id) as rn from students where id = any (p_ids))
  update students s
     set roll = base + o.rn::int,
         history = jsonb_build_array(jsonb_build_object('year', p_year, 'cls', s.class, 'note', p_note)) || coalesce(s.history, '[]'::jsonb),
         class = p_to
    from o where s.id = o.id;

  if p_new_year is not null then
    insert into app_settings (key, value) values ('academic_year', to_jsonb(p_new_year))
    on conflict (key) do update set value = excluded.value;
  end if;
  return n;
end $$;
-- (step 2 orders by "roll desc" because step 1 stored -1, -2, … : the old first roll is now -1, the largest)

revoke execute on function public.promote_students(text[], text, text, jsonb, text) from public, anon;
grant execute on function public.promote_students(text[], text, text, jsonb, text) to authenticated;

-- ───────────────────────── Row-level security ─────────────────────────
-- Read: everyone signed in (exam names, subjects and timetables are not private).
-- Write: admin and teachers. Committee members only read (no write policy applies to them).

alter table public.exams         enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.timetable     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['exams', 'exam_subjects', 'timetable']
  loop
    execute format('drop policy if exists read_all on public.%I', t);
    execute format('drop policy if exists staff_all on public.%I', t);
    execute format('create policy read_all on public.%I for select to authenticated using (true)', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

-- ───────────────────────── Grants (no more 403 "permission denied") ─────────────────────────
-- Grants only open the door; the row-level security policies above still decide which rows each
-- person can see or change (e.g. student_private stays admin/teacher only).

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.exams, public.exam_subjects, public.timetable,
  public.attendance, public.marks, public.posts, public.students, public.app_settings, public.classes
to authenticated;

-- anon (not signed in): only what the public pages need — the admission form and the committee page
grant select on table public.classes, public.app_settings, public.committee to anon;

grant usage, select on all sequences in schema public to authenticated;

commit;

-- Tell the API about the new tables/columns right away
notify pgrst, 'reload schema';
