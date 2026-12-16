-- Manarul Huda IFORD Brainery — Supabase schema
-- Run once in Supabase → SQL Editor. Safe to read top to bottom:
--   1. tables   2. role helpers   3. row-level security   4. receipt numbers   5. photo storage
--   6. points, ranking & parent notifications (triggers + realtime)
--   7. roles (admin, teacher, parent, student) & student details (Aadhaar kept in a staff-only table)
--   8. dynamic classes, settings (admission year, subjects, fee categories) & point activities
--   9. academic suite: daily attendance + leave, exams & subjects per class, timetable, notices, promotion
--  10. class-wise period timings (up to 12 periods)
--  11. SPARENZA fest: editions, teams, categories, programs, chest numbers, results, live scoreboard
--  12. teachers: phone, assigned classes & subjects (database-enforced for attendance, marks & timetable)
--  13. delete_student / delete_class: remove a student or an unused class with everything that belongs to it
--  14. exam streams: exams.exam_category ('kitab' | 'school') and exams.exam_type
--  15. working week Saturday – Thursday (Friday = weekly holiday) & teacher names for the timetable
--  16. edit & delete everywhere; Academic Fee + SPARENZA Fest Fund (fee_payments, fest_fund_payments, fee_targets)
--  17. accounts managed in the app (admin_save_user / admin_delete_user, no Edge Function), app_users view
--  18. student photos as small data URLs in students.photo_url (no storage bucket needed)
--
-- Bilingual text (names, titles, messages) is stored as jsonb: {"en": "...", "ml": "..."}
-- or a plain JSON string when only one language was typed.

-- ───────────────────────── 1. Tables ─────────────────────────

create table public.students (
  id          text primary key,
  class       text not null check (class in ('7', '9')),
  roll        int  not null,
  name        jsonb not null,
  dob         date,
  blood       text,
  address     jsonb,
  father      jsonb,
  mother      jsonb,
  phone       text,
  emergency   jsonb,                 -- {"name": ..., "phone": ...}
  photo       text,                  -- public URL in the "photos" bucket
  batch       text,                  -- e.g. '2027' for students enrolled from admissions
  history     jsonb not null default '[]',
  created_at  timestamptz not null default now(),
  unique (class, roll)
);

create table public.attendance (
  date        date not null,
  class       text not null check (class in ('7', '9')),
  period      smallint not null check (period between 1 and 6),
  student_id  text not null references public.students (id) on delete cascade,
  status      text not null check (status in ('P', 'A', 'L')),   -- present / absent / late
  marked_by   uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (date, class, period, student_id)
);
create index on public.attendance (student_id);

create table public.marks (
  exam_id     text not null,          -- ids from src/data/constants.js EXAMS (ut1, t1, ut2, t2, ut3, an)
  student_id  text not null references public.students (id) on delete cascade,
  subject     text not null check (subject in ('mal', 'eng', 'ara', 'mat', 'sci', 'soc')),
  marks       numeric not null check (marks >= 0),
  created_at  timestamptz not null default now(),
  primary key (exam_id, student_id, subject)
);

create table public.payments (
  id          bigint generated always as identity primary key,
  receipt_no  text not null,
  student_id  text not null references public.students (id) on delete cascade,
  month       text not null check (month ~ '^\d{4}-\d{2}$'),     -- '2026-12'
  amount      int  not null check (amount > 0),
  paid_on     date not null default current_date,
  mode        text not null check (mode in ('cash', 'upi', 'bank')),
  created_at  timestamptz not null default now(),
  unique (student_id, month)                                       -- a month can't be paid twice
);

create table public.remarks (
  id          text primary key,
  student_id  text not null references public.students (id) on delete cascade,
  author      jsonb,
  date        date not null default current_date,
  text        jsonb not null,
  created_at  timestamptz not null default now()
);

create table public.posts (                                        -- homework, study material, notices
  id          text primary key,
  type        text not null check (type in ('homework', 'material', 'notice')),
  class       text not null check (class in ('7', '9', 'all')),
  subject     text,
  title       jsonb not null,
  body        jsonb,
  date        date not null default current_date,
  due         date,
  created_at  timestamptz not null default now()
);

create table public.homework_done (
  student_id  text not null references public.students (id) on delete cascade,
  post_id     text not null references public.posts (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (student_id, post_id)
);

create table public.applicants (                                   -- 2027 admissions
  id                   text primary key,
  name                 jsonb not null,
  class                text not null check (class in ('7', '9')),
  prev_school          text,
  dob                  date,
  parent               text,
  phone                text,
  address              text,
  status               text not null default 'applied' check (status in ('applied', 'interview', 'admitted', 'waiting')),
  applied_on           date not null default current_date,
  enrolled_student_id  text references public.students (id) on delete set null,
  created_at           timestamptz not null default now()
);

-- One row per login. Create the user in Authentication → Users, then insert here.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         text not null check (role in ('admin', 'teacher', 'parent', 'student')),
  student_ids  text[] not null default '{}',   -- children a parent may see / the student themself
  full_name    text,
  email        text,                           -- copy of the login email, shown on the Users page
  created_at   timestamptz not null default now()
);

-- ───────────────────────── 2. Role helpers ─────────────────────────

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'teacher') from profiles where id = auth.uid()), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false)
$$;

create or replace function public.my_students() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select student_ids from profiles where id = auth.uid()), '{}')
$$;

-- ───────────────────────── 3. Row-level security ─────────────────────────
-- Staff (admin/teacher): school records. Admin only: user roles.
-- Parents & students: only their own child's rows.

alter table public.students      enable row level security;
alter table public.attendance    enable row level security;
alter table public.marks         enable row level security;
alter table public.payments      enable row level security;
alter table public.remarks       enable row level security;
alter table public.posts         enable row level security;
alter table public.homework_done enable row level security;
alter table public.applicants    enable row level security;
alter table public.profiles      enable row level security;

-- staff: full access to school records
create policy staff_all on public.students      for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.attendance    for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.marks         for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.payments      for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.remarks       for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.posts         for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.homework_done for all to authenticated using (is_staff()) with check (is_staff());
create policy staff_all on public.applicants    for all to authenticated using (is_staff()) with check (is_staff());
create policy admin_all on public.profiles      for all to authenticated using (is_admin()) with check (is_admin());

-- families: read their own child's records
create policy family_read on public.students   for select to authenticated using (id = any (my_students()));
create policy family_read on public.attendance for select to authenticated using (student_id = any (my_students()));
create policy family_read on public.marks      for select to authenticated using (student_id = any (my_students()));
create policy family_read on public.payments   for select to authenticated using (student_id = any (my_students()));
create policy family_read on public.remarks    for select to authenticated using (student_id = any (my_students()));

-- students tick their own homework; parents can see it
create policy family_done on public.homework_done for all to authenticated
  using (student_id = any (my_students())) with check (student_id = any (my_students()));

-- everyone signed in reads notices/homework
create policy read_posts     on public.posts     for select to authenticated using (true);

-- anyone (even without an account) can submit a 2027 application, but not read others'
create policy apply_public on public.applicants for insert to anon, authenticated
  with check (status = 'applied' and enrolled_student_id is null);

-- each user reads their own profile
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());

-- ───────────────────────── 4. Receipt numbers ─────────────────────────
-- MH/26-27/0001 … unique even when two people collect fees at the same moment.

create sequence public.receipt_seq;

create or replace function public.next_receipt_no() returns text
language plpgsql volatile security definer set search_path = public as $$
declare yr text;
begin
  if not is_staff() then raise exception 'not allowed'; end if;
  yr := case when extract(month from current_date) >= 6
             then to_char(current_date, 'YY') || '-' || to_char(current_date + interval '1 year', 'YY')
             else to_char(current_date - interval '1 year', 'YY') || '-' || to_char(current_date, 'YY') end;
  return 'MH/' || yr || '/' || lpad(nextval('receipt_seq')::text, 4, '0');
end $$;
revoke execute on function public.next_receipt_no() from public, anon;
grant execute on function public.next_receipt_no() to authenticated;

-- used by scripts/seed.mjs after importing sample receipts
create or replace function public.sync_receipt_seq() returns void
language sql security definer set search_path = public as $$
  select setval('receipt_seq', greatest(1, (select coalesce(max(split_part(receipt_no, '/', 3)::int), 0) from payments)))
$$;
revoke execute on function public.sync_receipt_seq() from public, anon, authenticated;

-- ───────────────────────── 5. Photo storage ─────────────────────────

insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do nothing;
create policy photos_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'photos' and public.is_staff());
create policy photos_staff_update on storage.objects for update to authenticated using (bucket_id = 'photos' and public.is_staff());
create policy photos_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'photos' and public.is_staff());

-- ═════════════════════════ 6. Points, ranking & parent notifications ═════════════════════════

-- ───────────────────────── Points ─────────────────────────

create table if not exists public.points (
  id          text primary key,
  student_id  text not null references public.students (id) on delete cascade,
  delta       int  not null check (delta <> 0 and delta between -100 and 100),
  category    text not null check (category in ('activity', 'homework', 'achieve', 'plus', 'disturb', 'discipline', 'no_hw', 'minus')),
  reason      text,
  date        date not null default current_date,
  author      jsonb,                         -- name shown as "by"
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists points_student_idx on public.points (student_id);
create index if not exists points_date_idx on public.points (date);

alter table public.points enable row level security;
create policy staff_all on public.points for all to authenticated using (is_staff()) with check (is_staff());
create policy family_read on public.points for select to authenticated using (student_id = any (my_students()));

-- Ranking for everyone signed in (parents/students only see totals of other children, never reasons).
create or replace function public.points_leaderboard(p_from date, p_to date)
returns table (student_id text, class text, roll int, name jsonb, photo text, total int, plus int, minus int)
language sql stable security definer set search_path = public as $$
  select s.id, s.class, s.roll, s.name, s.photo,
         coalesce(sum(p.delta), 0)::int,
         coalesce(sum(p.delta) filter (where p.delta > 0), 0)::int,
         coalesce(-sum(p.delta) filter (where p.delta < 0), 0)::int
  from students s
  left join points p on p.student_id = s.id and p.date between p_from and p_to
  where auth.uid() is not null
  group by s.id
$$;
revoke execute on function public.points_leaderboard(date, date) from public, anon;
grant execute on function public.points_leaderboard(date, date) to authenticated;

-- ───────────────────────── Notifications ─────────────────────────
-- Created automatically by triggers below. The app turns kind + data into text in the reader's language.

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  student_id  text not null references public.students (id) on delete cascade,
  kind        text not null check (kind in ('points', 'remark', 'marks', 'attendance', 'fee')),
  data        jsonb not null default '{}',
  dedupe_key  text unique,                   -- one notification per event (e.g. per child per day for attendance)
  created_at  timestamptz not null default now()
);
create index if not exists notifications_student_idx on public.notifications (student_id, created_at desc);

create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  read_at         timestamptz not null default now(),
  primary key (notification_id, user_id)
);

alter table public.notifications      enable row level security;
alter table public.notification_reads enable row level security;
create policy family_read on public.notifications for select to authenticated using (student_id = any (my_students()));
create policy staff_read  on public.notifications for select to authenticated using (is_staff());
create policy own_reads   on public.notification_reads for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Insert, or update when the event changes (then it becomes unread again). Unchanged → nothing happens.
create or replace function public.notify(p_student text, p_kind text, p_data jsonb, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  insert into notifications (student_id, kind, data, dedupe_key) values (p_student, p_kind, p_data, p_key)
  on conflict (dedupe_key) do update set data = excluded.data, created_at = now()
    where notifications.data is distinct from excluded.data
  returning id into nid;
  if nid is not null then delete from notification_reads where notification_id = nid; end if;
end $$;
revoke execute on function public.notify(text, text, jsonb, text) from public, anon, authenticated;

-- points → "+5 Great activity"
create or replace function public.trg_points_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from notifications where dedupe_key = 'pt|' || old.id;
    return old;
  end if;
  perform notify(new.student_id, 'points',
    jsonb_build_object('delta', new.delta, 'cat', new.category, 'reason', new.reason, 'date', new.date), 'pt|' || new.id);
  return new;
end $$;
drop trigger if exists points_notify on public.points;
create trigger points_notify after insert or delete on public.points for each row execute function trg_points_notify();

-- remarks → teacher remark
create or replace function public.trg_remarks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.student_id, 'remark', jsonb_build_object('text', new.text, 'by', new.author, 'date', new.date), 'rm|' || new.id);
  return new;
end $$;
drop trigger if exists remarks_notify on public.remarks;
create trigger remarks_notify after insert on public.remarks for each row execute function trg_remarks_notify();

-- marks → one notification per child per exam (total included, so a changed mark notifies again)
create or replace function public.trg_marks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.student_id, 'marks', (
    select jsonb_build_object('exam', new.exam_id, 'total', sum(marks), 'count', count(*))
    from marks where student_id = new.student_id and exam_id = new.exam_id
  ), 'mk|' || new.student_id || '|' || new.exam_id);
  return new;
end $$;
drop trigger if exists marks_notify on public.marks;
create trigger marks_notify after insert or update on public.marks for each row execute function trg_marks_notify();

-- attendance → one notification per child per day listing absent/late periods (removed if corrected to present)
create or replace function public.trg_attendance_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; a int[]; l int[]; k text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select coalesce(array_agg(period::int order by period) filter (where status = 'A'), '{}'),
         coalesce(array_agg(period::int order by period) filter (where status = 'L'), '{}')
    into a, l
    from attendance where student_id = r.student_id and date = r.date;
  k := 'at|' || r.student_id || '|' || r.date;
  if cardinality(a) = 0 and cardinality(l) = 0 then
    delete from notifications where dedupe_key = k;
  else
    perform notify(r.student_id, 'attendance', jsonb_build_object('date', r.date, 'absent', to_jsonb(a), 'late', to_jsonb(l)), k);
  end if;
  return null;
end $$;
drop trigger if exists attendance_notify on public.attendance;
create trigger attendance_notify after insert or update or delete on public.attendance for each row execute function trg_attendance_notify();

-- payments → "Fee received" per receipt
create or replace function public.trg_payments_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.student_id, 'fee', (
    select jsonb_build_object('receipt', new.receipt_no, 'months', jsonb_agg(month order by month), 'amount', sum(amount))
    from payments where receipt_no = new.receipt_no and student_id = new.student_id
  ), 'fe|' || new.receipt_no || '|' || new.student_id);
  return new;
end $$;
drop trigger if exists payments_notify on public.payments;
create trigger payments_notify after insert on public.payments for each row execute function trg_payments_notify();

-- ───────────────────────── Realtime ─────────────────────────
-- Parents get notifications instantly; teachers see each other's points live.
alter publication supabase_realtime add table public.notifications, public.points;

-- ═════════════════════════ 7. Committee Member role & full student details ═════════════════════════

-- ───────────────────────── Student details ─────────────────────────

alter table public.students add column if not exists adm_no        text unique;
alter table public.students add column if not exists whatsapp      text;
alter table public.students add column if not exists guardian      jsonb;
alter table public.students add column if not exists occupation    jsonb;
alter table public.students add column if not exists addr          jsonb;   -- {house, place, post, district, pin}
alter table public.students add column if not exists prev_school   text;
alter table public.students add column if not exists aadhaar_last4 text;    -- filled automatically from student_private

-- Sensitive details live in their own table: only admin & teachers can read or write it.
-- Parents and students never receive these rows (they only see aadhaar_last4).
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

-- ───────────────────────── Roles ─────────────────────────
-- Four roles: admin, teacher, parent, student.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'teacher', 'parent', 'student'));

-- ═════════════════════════ 8. Dynamic classes, settings & point activities ═════════════════════════

-- ───────────────────────── Classes ─────────────────────────

create table if not exists public.classes (
  id          text primary key check (id ~ '^[A-Za-z0-9-]{1,12}$'),   -- short code: 6, 7, 9, HIFZ…
  name        jsonb not null,                                        -- {"en": "Class 7", "ml": "ക്ലാസ് 7"}
  sort        int,
  created_at  timestamptz not null default now()
);

insert into public.classes (id, name, sort) values
  ('6', '{"en": "Class 6", "ml": "ക്ലാസ് 6"}', 6),
  ('7', '{"en": "Class 7", "ml": "ക്ലാസ് 7"}', 7),
  ('9', '{"en": "Class 9", "ml": "ക്ലാസ് 9"}', 9)
on conflict (id) do nothing;

-- any class code already used by existing rows also gets a class
insert into public.classes (id, name, sort)
select distinct c, jsonb_build_object('en', 'Class ' || c, 'ml', 'ക്ലാസ് ' || c), null::int
from (select class as c from public.students union select class from public.applicants union select class from public.attendance) x
where c is not null and c ~ '^[A-Za-z0-9-]{1,12}$'
on conflict (id) do nothing;

-- the fixed ('7','9') checks become foreign keys to classes
alter table public.students   drop constraint if exists students_class_check;
alter table public.attendance drop constraint if exists attendance_class_check;
alter table public.applicants drop constraint if exists applicants_class_check;
alter table public.posts      drop constraint if exists posts_class_check;     -- posts also use 'all'

alter table public.students   drop constraint if exists students_class_fkey;
alter table public.attendance drop constraint if exists attendance_class_fkey;
alter table public.applicants drop constraint if exists applicants_class_fkey;
alter table public.students   add constraint students_class_fkey   foreign key (class) references public.classes (id) on update cascade;
alter table public.attendance add constraint attendance_class_fkey foreign key (class) references public.classes (id) on update cascade;
alter table public.applicants add constraint applicants_class_fkey foreign key (class) references public.classes (id) on update cascade;

-- ───────────────────────── Settings ─────────────────────────
-- admission_year (number), subjects ([{id, name, active}]), fee_categories ([{id, name, kind, amounts, active}])

create table if not exists public.app_settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('admission_year', '2027'),
  ('subjects', '[
     {"id": "mal", "name": {"en": "Malayalam", "ml": "മലയാളം"}},
     {"id": "eng", "name": {"en": "English", "ml": "ഇംഗ്ലീഷ്"}},
     {"id": "ara", "name": {"en": "Arabic", "ml": "അറബിക്"}},
     {"id": "mat", "name": {"en": "Mathematics", "ml": "ഗണിതം"}},
     {"id": "sci", "name": {"en": "Science", "ml": "ശാസ്ത്രം"}},
     {"id": "soc", "name": {"en": "Social Science", "ml": "സാമൂഹ്യശാസ്ത്രം"}}
   ]'),
  ('fee_categories', '[
     {"id": "tuition", "name": {"en": "Monthly fee", "ml": "മാസഫീസ്"}, "kind": "monthly", "amounts": {"6": 1300, "7": 1500, "9": 1800}},
     {"id": "exam", "name": {"en": "Exam fee", "ml": "പരീക്ഷാ ഫീസ്"}, "kind": "once", "amounts": {"6": 300, "7": 300, "9": 400}}
   ]')
on conflict (key) do nothing;

create or replace function public.trg_settings_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists app_settings_touch on public.app_settings;
create trigger app_settings_touch before update on public.app_settings for each row execute function trg_settings_touch();

-- subjects are no longer a fixed list
alter table public.marks drop constraint if exists marks_subject_check;

-- fees: several categories (monthly or one-time); one-time fees use month = 'once'
alter table public.payments add column if not exists category text not null default 'tuition';
alter table public.payments drop constraint if exists payments_month_check;
alter table public.payments add constraint payments_month_check check (month ~ '^\d{4}-\d{2}$' or month = 'once');
alter table public.payments drop constraint if exists payments_student_id_month_key;
alter table public.payments drop constraint if exists payments_student_cat_month_key;
alter table public.payments add constraint payments_student_cat_month_key unique (student_id, category, month);

-- applications belong to an admission year
alter table public.applicants add column if not exists year int;
update public.applicants set year = (select (value #>> '{}')::int from public.app_settings where key = 'admission_year') where year is null;

-- ───────────────────────── Point activities ─────────────────────────

create table if not exists public.point_categories (
  id              text primary key,
  title           jsonb not null,                 -- {"en": "Sunnah prayer", "ml": "സുന്നത്ത് നമസ്കാരം"}
  group_name      text,                           -- Ibadah / Good Deeds / Discipline / Social / Academic / any text
  default_points  int not null check (default_points <> 0 and default_points between -100 and 100),
  sort            int,
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now()
);

insert into public.point_categories (id, title, group_name, default_points) values
  ('sunnah',     '{"en": "Sunnah prayer", "ml": "സുന്നത്ത് നമസ്കാരം"}',              'Ibadah',     5),
  ('duha',       '{"en": "Duha prayer", "ml": "ളുഹാ നമസ്കാരം"}',                    'Ibadah',     5),
  ('quran',      '{"en": "Quran recitation", "ml": "ഖുർആൻ പാരായണം"}',               'Ibadah',     5),
  ('parents',    '{"en": "Helped parents", "ml": "മാതാപിതാക്കളെ സഹായിച്ചു"}',        'Good Deeds', 10),
  ('sick',       '{"en": "Visited the sick", "ml": "രോഗിയെ സന്ദർശിച്ചു"}',            'Good Deeds', 10),
  ('org',        '{"en": "Organizational work", "ml": "സംഘടനാ പ്രവർത്തനം"}',          'Social',     10),
  ('activity',   '{"en": "Great activity", "ml": "മികച്ച ആക്ടിവിറ്റി"}',              'Academic',   5),
  ('homework',   '{"en": "Homework done", "ml": "ഹോംവർക്ക് ചെയ്തു"}',                'Academic',   5),
  ('achieve',    '{"en": "Special achievement", "ml": "പ്രത്യേക നേട്ടം"}',            'Academic',   10),
  ('disturb',    '{"en": "Disturbed the class", "ml": "ക്ലാസിൽ പ്രശ്നമുണ്ടാക്കി"}',    'Discipline', -5),
  ('discipline', '{"en": "Discipline issue", "ml": "അച്ചടക്ക ലംഘനം"}',                'Discipline', -10),
  ('no_hw',      '{"en": "Homework not done", "ml": "ഹോംവർക്ക് ചെയ്തില്ല"}',           'Discipline', -3)
on conflict (id) do nothing;

-- points keep their own copy of the activity title, so editing/deleting an activity never changes history;
-- 'custom' = one-time activity typed on the spot
alter table public.points drop constraint if exists points_category_check;
alter table public.points add column if not exists title jsonb;

-- ───────────────────────── Row-level security ─────────────────────────
-- Read: classes & settings are public (the admission form needs them); activities for signed-in users.
-- Write: classes & settings → admin; point activities → admin and teachers.

alter table public.classes          enable row level security;
alter table public.app_settings     enable row level security;
alter table public.point_categories enable row level security;

drop policy if exists read_all  on public.classes;
drop policy if exists admin_all on public.classes;
create policy read_all  on public.classes for select to anon, authenticated using (true);
create policy admin_all on public.classes for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists read_all  on public.app_settings;
drop policy if exists admin_all on public.app_settings;
create policy read_all  on public.app_settings for select to anon, authenticated using (true);
create policy admin_all on public.app_settings for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists read_all  on public.point_categories;
drop policy if exists staff_all on public.point_categories;
create policy read_all  on public.point_categories for select to authenticated using (true);
create policy staff_all on public.point_categories for all to authenticated using (is_staff()) with check (is_staff());

-- ───────────────────────── Notifications use the new fields ─────────────────────────

create or replace function public.trg_points_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from notifications where dedupe_key = 'pt|' || old.id;
    return old;
  end if;
  perform notify(new.student_id, 'points',
    jsonb_build_object('delta', new.delta, 'cat', new.category, 'title', new.title, 'reason', new.reason, 'date', new.date), 'pt|' || new.id);
  return new;
end $$;

create or replace function public.trg_payments_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify(new.student_id, 'fee', (
    select jsonb_build_object(
      'receipt', new.receipt_no,
      'items', jsonb_agg(jsonb_build_object('cat', category, 'month', month) order by category, month),
      'amount', sum(amount))
    from payments where receipt_no = new.receipt_no and student_id = new.student_id
  ), 'fe|' || new.receipt_no || '|' || new.student_id);
  return new;
end $$;

-- ═════════════════════════ 9. Academic suite (upgrade 005) ═════════════════════════
-- Daily attendance with leave, exams & per-class subjects, timetable, pinned notices with links,
-- annual class promotion. Same as supabase/upgrade_005_academic_suite.sql.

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
  weekday   smallint not null check (weekday between 0 and 6 and weekday <> 5),   -- Sat 6, Sun 0, Mon 1 … Thu 4; Friday (5) = weekly holiday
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

-- anon (not signed in): only what the public pages need — the admission form
grant select on table public.classes, public.app_settings to anon;

grant usage, select on all sequences in schema public to authenticated;

-- ═════════════════════════ 10. Class-wise period timings, up to 12 periods (upgrade 007) ═════════════════════════
-- app_settings 'periods' = default schedule; 'class_periods' = {classId: [{start, end}, …]} for classes with their own timings.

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

-- ═════════════════════════ 11. SPARENZA fest management (upgrade 006) ═════════════════════════
-- Same as supabase/upgrade_006_sparenza_fest.sql.

-- ───────────────────────── Tables ─────────────────────────

create table if not exists public.fest_editions (
  id          text primary key,
  name        jsonb not null,                       -- {"en": "SPARENZA 2026", "ml": "സ്പരൻസ 2026"}
  year        int check (year is null or year between 2000 and 2100),
  start_date  date,
  end_date    date,
  rules       jsonb,                                -- {"ind":[5,3,1],"grp":[10,6,3],"gradeInd":{"A":5,"B":3,"C":1},"gradeGrp":{…}}
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  constraint fest_editions_dates check (end_date is null or start_date is null or end_date >= start_date)
);

create table if not exists public.fest_teams (
  id          text primary key,
  edition_id  text not null references public.fest_editions (id) on delete cascade,
  name        jsonb not null,
  color       text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  captain     text,
  sort        int,
  created_at  timestamptz not null default now()
);
create index if not exists fest_teams_edition_idx on public.fest_teams (edition_id);

create table if not exists public.fest_categories (
  id          text primary key,
  edition_id  text not null references public.fest_editions (id) on delete cascade,
  name        jsonb not null,
  sort        int,
  created_at  timestamptz not null default now()
);
create index if not exists fest_categories_edition_idx on public.fest_categories (edition_id);

create table if not exists public.fest_programs (
  id            text primary key,
  edition_id    text not null references public.fest_editions (id) on delete cascade,
  name          jsonb not null,
  category_id   text not null references public.fest_categories (id) deferrable initially deferred,  -- a used category can't be deleted
  stage         text not null default 'stage' check (stage in ('stage', 'off')),
  kind          text not null default 'ind' check (kind in ('ind', 'grp')),  -- individual / group
  max_per_team  int  not null default 1 check (max_per_team between 1 and 50),
  sort          int,
  created_at    timestamptz not null default now()
);
create index if not exists fest_programs_edition_idx on public.fest_programs (edition_id);

create table if not exists public.fest_participants (
  id           text primary key,
  edition_id   text not null references public.fest_editions (id) on delete cascade,
  chest_no     text not null check (chest_no ~ '^[A-Za-z0-9-]{1,10}$'),
  team_id      text not null references public.fest_teams (id) deferrable initially deferred,      -- a team with participants can't be deleted
  category_id  text references public.fest_categories (id) deferrable initially deferred,
  student_id   text references public.students (id) on delete set null,       -- null = guest / external participant
  name         jsonb not null,                                                -- copied, so the public scoreboard never reads students
  class        text,
  created_at   timestamptz not null default now(),
  constraint fest_participants_chest_unique unique (edition_id, chest_no),
  constraint fest_participants_student_unique unique (edition_id, student_id)
);
create index if not exists fest_participants_team_idx on public.fest_participants (team_id);

create table if not exists public.fest_entries (
  program_id      text not null references public.fest_programs (id) on delete cascade,
  participant_id  text not null references public.fest_participants (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (program_id, participant_id)
);
create index if not exists fest_entries_participant_idx on public.fest_entries (participant_id);

create table if not exists public.fest_results (
  id              text primary key,
  program_id      text not null references public.fest_programs (id) on delete cascade,
  position        smallint check (position between 1 and 3),
  grade           text check (grade in ('A', 'B', 'C')),
  participant_id  text references public.fest_participants (id) on delete cascade,  -- individual items
  team_id         text not null references public.fest_teams (id) deferrable initially deferred,  -- group items (and the winner's team)
  created_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  constraint fest_results_place_or_grade check (position is not null or grade is not null)
);
create index if not exists fest_results_program_idx on public.fest_results (program_id);

-- (team & category links are checked at the end of each transaction, so deleting a whole edition —
--  which removes its teams, programs, participants and results together — works in one step)

-- ───────────────────────── Checks the app also makes ─────────────────────────

-- registrations: at most max_per_team participants of one team in a program
create or replace function public.trg_fest_entry_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare mx int; tm text; n int;
begin
  select max_per_team into mx from fest_programs where id = new.program_id;
  select team_id into tm from fest_participants where id = new.participant_id;
  select count(*) into n from fest_entries e join fest_participants p on p.id = e.participant_id
   where e.program_id = new.program_id and p.team_id = tm and e.participant_id <> new.participant_id;
  if n >= mx then raise exception 'max % participants per team for this program', mx using errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists fest_entry_check on public.fest_entries;
create trigger fest_entry_check before insert or update on public.fest_entries for each row execute function trg_fest_entry_check();

-- results: individual items need a participant (its team is filled in); group items need a team
create or replace function public.trg_fest_result_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  select kind into k from fest_programs where id = new.program_id;
  if k = 'ind' then
    if new.participant_id is null then raise exception 'individual result needs a participant' using errcode = '23514'; end if;
    select team_id into new.team_id from fest_participants where id = new.participant_id;
  else
    new.participant_id := null;
  end if;
  return new;
end $$;
drop trigger if exists fest_result_check on public.fest_results;
create trigger fest_result_check before insert or update on public.fest_results for each row execute function trg_fest_result_check();

-- ───────────────────────── Settings: the live switch ─────────────────────────

insert into public.app_settings (key, value) values ('fest_live', 'false'), ('fest_edition', 'null')
on conflict (key) do nothing;

-- true while "Show SPARENZA Live Scoreboard" is on
create or replace function public.fest_public() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from app_settings where key = 'fest_live'), false)
$$;
grant execute on function public.fest_public() to anon, authenticated;

-- teachers may switch the fest on/off and choose the edition (other settings stay admin-only)
drop policy if exists staff_fest on public.app_settings;
create policy staff_fest on public.app_settings for all to authenticated
  using (is_staff() and key in ('fest_live', 'fest_edition'))
  with check (is_staff() and key in ('fest_live', 'fest_edition'));

-- ───────────────────────── Row-level security ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['fest_editions', 'fest_teams', 'fest_categories', 'fest_programs',
                           'fest_participants', 'fest_entries', 'fest_results']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists fest_read on public.%I', t);
    execute format('drop policy if exists staff_all on public.%I', t);
    -- read: staff always; everyone (also not signed in) while the scoreboard is live
    execute format('create policy fest_read on public.%I for select to anon, authenticated using (fest_public() or is_staff())', t);
    -- write: admin & teachers
    execute format('create policy staff_all on public.%I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

-- ───────────────────────── Grants (no 403 "permission denied") ─────────────────────────
-- Grants open the door; the policies above still decide which rows anyone sees or changes.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.fest_editions, public.fest_teams, public.fest_categories, public.fest_programs,
  public.fest_participants, public.fest_entries, public.fest_results
to authenticated;

grant select on table
  public.fest_editions, public.fest_teams, public.fest_categories, public.fest_programs,
  public.fest_participants, public.fest_entries, public.fest_results
to anon;

grant select on table public.app_settings to anon;
grant select, insert, update, delete on table public.app_settings to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- ───────────────────────── Realtime (live scoreboard) ─────────────────────────

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['fest_editions', 'fest_teams', 'fest_categories', 'fest_programs',
                             'fest_participants', 'fest_entries', 'fest_results']
    loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ═════════════════════════ 12. Teachers: phone, assigned classes & subjects (upgrade 009) ═════════════════════════
-- Same as supabase/upgrade_009_roles_teachers.sql (on a fresh install its clean-up steps simply find nothing to do).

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

-- ═════════════════════════ 13. Deleting students & classes safely (upgrade 010) ═════════════════════════
-- Same as supabase/upgrade_010_delete_students_classes.sql.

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

-- ═════════════════════════ 14. Two exam streams: Kitab Exam & School Exam (upgrade 011) ═════════════════════════
-- Same as supabase/upgrade_011_exam_streams.sql.

-- ───────────── 1. New columns ─────────────
alter table public.exams add column if not exists exam_category text not null default 'school';
alter table public.exams add column if not exists exam_type     text;

alter table public.exams drop constraint if exists exams_category_check;
alter table public.exams add constraint exams_category_check check (exam_category in ('kitab', 'school'));

-- existing exams: give them a type (only where none is set yet)
update public.exams set exam_type = case
    when id = 't1' then 'onam'
    when id = 't2' then 'christmas'
    when id = 'an' then 'annual'
    when id ~ '^ut[0-9]+$' then 'unit'
    else 'other' end
 where exam_type is null;
alter table public.exams alter column exam_type set default 'other';
alter table public.exams alter column exam_type set not null;

alter table public.exams drop constraint if exists exams_type_check;
alter table public.exams add constraint exams_type_check check (
  (exam_category = 'kitab'  and exam_type in ('sem1', 'sem2', 'monthly', 'other')) or
  (exam_category = 'school' and exam_type in ('onam', 'christmas', 'annual', 'unit', 'other'))
);

-- the old default names → the new labels (custom names are left alone)
update public.exams set name = '{"en": "Onam Examination", "ml": "ഓണം എക്സാമിനേഷൻ"}'
 where id = 't1' and name ->> 'en' = 'First Term Exam';
update public.exams set name = '{"en": "Christmas Examination", "ml": "ക്രിസ്മസ് എക്സാമിനേഷൻ"}'
 where id = 't2' and name ->> 'en' = 'Second Term Exam';
update public.exams set name = '{"en": "Annual Examination", "ml": "ആനുവൽ എക്സാമിനേഷൻ"}'
 where id = 'an' and name ->> 'en' = 'Annual Exam';

-- one Onam / Christmas / Annual / First Semester / Second Semester per academic year
-- (Monthly and Unit exams can repeat). Skipped with a notice if old data already has duplicates.
do $$
begin
  begin
    create unique index if not exists exams_main_once_per_year
      on public.exams (academic_year, exam_category, exam_type)
      where exam_type in ('sem1', 'sem2', 'onam', 'christmas', 'annual');
  exception when unique_violation then
    raise notice 'exams_main_once_per_year not created: an academic year already has two exams of the same main type';
  end;
end $$;

create index if not exists exams_category_idx on public.exams (exam_category, academic_year);

-- ───────────── 2. Subjects: each one belongs to a stream ─────────────
-- app_settings.subjects = [{ id, name, stream: 'school' | 'kitab' | 'both', active }]
update public.app_settings
   set value = (select coalesce(jsonb_agg(case when s ? 'stream' then s else s || '{"stream": "school"}' end order by ord), '[]'::jsonb)
                  from jsonb_array_elements(value) with ordinality as x(s, ord))
 where key = 'subjects' and jsonb_typeof(value) = 'array';

-- default Kitab subjects (edit them in Settings → Subjects); added only if there are no Kitab subjects yet
update public.app_settings
   set value = value || '[
     {"id": "fiq", "stream": "kitab", "name": {"en": "Fiqh",     "ml": "ഫിഖ്ഹ്"}},
     {"id": "aqd", "stream": "kitab", "name": {"en": "Aqeedah",  "ml": "അഖീദ"}},
     {"id": "akh", "stream": "kitab", "name": {"en": "Akhlaq",   "ml": "അഖ്‌ലാഖ്"}},
     {"id": "taj", "stream": "kitab", "name": {"en": "Tajweed",  "ml": "തജ്‌വീദ്"}},
     {"id": "tha", "stream": "kitab", "name": {"en": "Thareekh", "ml": "താരീഖ്"}}
   ]'::jsonb
 where key = 'subjects' and jsonb_typeof(value) = 'array'
   and not exists (select 1 from jsonb_array_elements(value) s where s ->> 'stream' = 'kitab');

-- ───────────── 3. Kitab semester exams for the current academic year ─────────────
insert into public.exams (id, exam_category, exam_type, name, academic_year, default_max, sort)
select v.id, 'kitab', v.typ, v.nm::jsonb, coalesce((select value #>> '{}' from public.app_settings where key = 'academic_year'), '2026-27'), 100, v.srt
  from (values
    ('ks1', 'sem1', '{"en": "First Semester Examination", "ml": "ഫസ്റ്റ് സെമസ്റ്റർ എക്സാമിനേഷൻ"}', 101),
    ('ks2', 'sem2', '{"en": "Second Semester Examination", "ml": "സെക്കൻഡ് സെമസ്റ്റർ എക്സാമിനേഷൻ"}', 102)
  ) as v(id, typ, nm, srt)
 where not exists (select 1 from public.exams e
                    where e.exam_category = 'kitab' and e.exam_type = v.typ
                      and e.academic_year = coalesce((select value #>> '{}' from public.app_settings where key = 'academic_year'), '2026-27'))
on conflict (id) do nothing;

-- their subjects: every class × every active Kitab subject, max 100
insert into public.exam_subjects (exam_id, class, subject, max_marks, sort)
select e.id, c.id, s.value ->> 'id', 100, (s.ord - 1)::int
  from public.exams e
  cross join public.classes c
  cross join lateral jsonb_array_elements(coalesce((select value from public.app_settings where key = 'subjects'), '[]'::jsonb))
       with ordinality as s(value, ord)
 where e.id in ('ks1', 'ks2')
   and s.value ->> 'stream' in ('kitab', 'both')
   and coalesce((s.value ->> 'active')::boolean, true)
   and not exists (select 1 from public.exam_subjects x where x.exam_id = e.id and x.class = c.id)
on conflict do nothing;

-- ───────────── 4. Permissions (no 403 errors) ─────────────
-- exams & exam_subjects: everyone signed in reads, admin & teachers write (policies from upgrade 005).
-- Not opened to anon: exam lists are only shown inside the app.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.exams, public.exam_subjects, public.marks, public.app_settings to authenticated;
grant select on table public.classes, public.app_settings to anon;   -- public admission form
grant usage, select on all sequences in schema public to authenticated;

-- ═════════════════════════ 15. Working week: Saturday – Thursday, Friday holiday (upgrade 012) ═════════════════════════
-- Same as supabase/upgrade_012_working_week.sql.

-- ───────────── 15.1 Timetable weekdays ─────────────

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

-- ═════════════════════════ 16. Edit & delete everywhere; Academic Fee + SPARENZA Fest Fund (upgrade 013) ═════════════════════════
-- Same as supabase/upgrade_013_edit_delete_everywhere.sql.

-- ───────────── 16.1 Academic Fee & SPARENZA Fest Fund ─────────────

create table if not exists public.fee_payments (
  id            text primary key default ('fp' || replace(gen_random_uuid()::text, '-', '')),
  student_id    text not null references public.students (id) on delete cascade,
  amount        int  not null check (amount > 0 and amount <= 1000000),
  paid_on       date not null default current_date,
  method        text not null default 'cash' check (method in ('cash', 'upi', 'bank', 'cheque', 'other')),
  remarks       text,
  receipt_no    text,
  academic_year text,                      -- '2026-27'
  author        jsonb,                     -- name shown as "by"
  legacy        jsonb,                     -- {cat, month} for payments copied from the old table
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create table if not exists public.fest_fund_payments (
  id            text primary key default ('ff' || replace(gen_random_uuid()::text, '-', '')),
  student_id    text not null references public.students (id) on delete cascade,
  amount        int  not null check (amount > 0 and amount <= 1000000),
  paid_on       date not null default current_date,
  method        text not null default 'cash' check (method in ('cash', 'upi', 'bank', 'cheque', 'other')),
  remarks       text,
  receipt_no    text,
  academic_year text,
  author        jsonb,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create table if not exists public.fee_targets (
  student_id    text not null references public.students (id) on delete cascade,
  kind          text not null check (kind in ('academic', 'fund')),
  academic_year text not null,
  amount        int  check (amount is null or (amount >= 0 and amount <= 1000000)),  -- null = the default
  plan          text check (plan is null or plan in ('yearly', 'monthly')),          -- Academic Fee only
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (student_id, kind, academic_year)
);
create index if not exists fee_payments_student_idx on public.fee_payments (student_id, academic_year);
create index if not exists fest_fund_payments_student_idx on public.fest_fund_payments (student_id, academic_year);

-- keep updated_at current on every edit
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists fee_payments_touch on public.fee_payments;
create trigger fee_payments_touch before update on public.fee_payments for each row execute function touch_updated_at();
drop trigger if exists fest_fund_payments_touch on public.fest_fund_payments;
create trigger fest_fund_payments_touch before update on public.fest_fund_payments for each row execute function touch_updated_at();
drop trigger if exists fee_targets_touch on public.fee_targets;
create trigger fee_targets_touch before update on public.fee_targets for each row execute function touch_updated_at();

alter table public.fee_payments       enable row level security;
alter table public.fest_fund_payments enable row level security;
alter table public.fee_targets        enable row level security;
do $$
declare t text;
begin
  foreach t in array array['fee_payments', 'fest_fund_payments', 'fee_targets'] loop
    execute format('drop policy if exists staff_all on public.%I', t);
    execute format('drop policy if exists family_read on public.%I', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (is_staff()) with check (is_staff())', t);
    execute format('create policy family_read on public.%I for select to authenticated using (student_id = any (my_students()))', t);
  end loop;
end $$;

-- default targets (Settings → Fee & fund defaults): ₹5,000 Academic Fee (yearly, 10 months) and ₹5,000 Fest Fund
insert into public.app_settings (key, value) values
  ('fee_setup', '{"academic": {"amount": 5000, "plan": "yearly", "months": 10, "amounts": {}}, "fund": {"amount": 5000, "amounts": {}}}')
on conflict (key) do nothing;

-- copy the old payments (one row per month / one-time fee) into fee_payments; run again = nothing new
insert into public.fee_payments (id, student_id, amount, paid_on, method, receipt_no, academic_year, legacy, created_at)
select 'lg' || p.id, p.student_id, p.amount, p.paid_on, p.mode, p.receipt_no,
       case when extract(month from p.paid_on) >= 6
            then to_char(p.paid_on, 'YYYY') || '-' || to_char(p.paid_on + interval '1 year', 'YY')
            else to_char(p.paid_on - interval '1 year', 'YYYY') || '-' || to_char(p.paid_on, 'YY') end,
       jsonb_build_object('cat', coalesce(p.category, 'tuition'), 'month', p.month), p.created_at
  from public.payments p
on conflict (id) do nothing;

-- receipt numbers continue across the old and the new tables
create or replace function public.sync_receipt_seq() returns void
language sql security definer set search_path = public as $$
  select setval('receipt_seq', greatest(1, (
    select coalesce(max(nullif(split_part(no, '/', 3), '')::int), 0)
      from (select receipt_no as no from payments
            union all select receipt_no from fee_payments
            union all select receipt_no from fest_fund_payments) r
     where no ~ '^[^/]+/[^/]+/[0-9]+$')))
$$;
revoke execute on function public.sync_receipt_seq() from public, anon, authenticated;
do $$ begin perform public.sync_receipt_seq(); end $$;

-- "Fee received" for each installment; an edit updates it, a delete removes it (copied old rows: none)
create or replace function public.trg_fee_pay_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text := case when tg_table_name = 'fest_fund_payments' then 'fund' else 'academic' end;
begin
  if tg_op = 'DELETE' then
    delete from notifications where dedupe_key = 'fe|' || old.id;
    return old;
  end if;
  if tg_table_name = 'fee_payments' then
    if (to_jsonb(new) -> 'legacy') is not null and (to_jsonb(new) -> 'legacy') <> 'null'::jsonb then return new; end if;
  end if;
  perform notify(new.student_id, 'fee', jsonb_build_object('receipt', new.receipt_no, 'fee', k, 'amount', new.amount, 'date', new.paid_on), 'fe|' || new.id);
  return new;
end $$;
drop trigger if exists fee_payments_notify on public.fee_payments;
create trigger fee_payments_notify after insert or update or delete on public.fee_payments for each row execute function trg_fee_pay_notify();
drop trigger if exists fest_fund_payments_notify on public.fest_fund_payments;
create trigger fest_fund_payments_notify after insert or update or delete on public.fest_fund_payments for each row execute function trg_fee_pay_notify();

-- ═════════════ 2. Notifications follow edits and deletes ═════════════

-- points: an edited entry updates the parent's notification (insert & delete were already handled)
drop trigger if exists points_notify on public.points;
create trigger points_notify after insert or update or delete on public.points for each row execute function trg_points_notify();

-- remarks: edit → updated notification, delete → removed
create or replace function public.trg_remarks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from notifications where dedupe_key = 'rm|' || old.id;
    return old;
  end if;
  perform notify(new.student_id, 'remark', jsonb_build_object('text', new.text, 'by', new.author, 'date', new.date), 'rm|' || new.id);
  return new;
end $$;
drop trigger if exists remarks_notify on public.remarks;
create trigger remarks_notify after insert or update or delete on public.remarks for each row execute function trg_remarks_notify();

-- marks: deleting marks updates the total, or removes the notification when none are left
create or replace function public.trg_marks_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; n int;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select count(*) into n from marks where student_id = r.student_id and exam_id = r.exam_id;
  if n = 0 then
    delete from notifications where dedupe_key = 'mk|' || r.student_id || '|' || r.exam_id;
  else
    perform notify(r.student_id, 'marks', (
      select jsonb_build_object('exam', r.exam_id, 'total', sum(marks), 'count', count(*))
      from marks where student_id = r.student_id and exam_id = r.exam_id
    ), 'mk|' || r.student_id || '|' || r.exam_id);
  end if;
  return null;
end $$;
drop trigger if exists marks_notify on public.marks;
create trigger marks_notify after insert or update or delete on public.marks for each row execute function trg_marks_notify();

-- ═════════════ 3. Deleting an exam deletes its marks (before the row goes: marks reference it) ═════════════

create or replace function public.trg_exam_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from marks where exam_id = old.id;
  delete from notifications where kind = 'marks' and dedupe_key like 'mk|%|' || old.id;
  return old;
end $$;
drop trigger if exists exams_cleanup on public.exams;
create trigger exams_cleanup before delete on public.exams for each row execute function trg_exam_cleanup();

-- ═════════════ 4. Permissions ═════════════
-- Row-level security above (and in schema.sql) decides which rows each account may change.
-- These GRANTs only make sure the table privileges are there, so an edit/delete is not refused outright.

grant usage on schema public to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'students', 'student_private', 'attendance', 'marks', 'payments', 'fee_payments', 'fest_fund_payments', 'fee_targets',
    'remarks', 'posts', 'homework_done', 'applicants', 'profiles', 'points', 'point_categories', 'notifications',
    'notification_reads', 'classes', 'app_settings', 'exams', 'exam_subjects', 'timetable',
    'fest_editions', 'fest_teams', 'fest_categories', 'fest_programs', 'fest_participants', 'fest_entries', 'fest_results']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;

-- anon: only the public pages (admission form, SPARENZA scoreboard while it is live)
grant select on table public.classes, public.app_settings to anon;
grant insert on table public.applicants to anon;
do $$
declare t text;
begin
  foreach t in array array['fest_editions', 'fest_teams', 'fest_categories', 'fest_programs', 'fest_participants', 'fest_entries', 'fest_results'] loop
    if to_regclass('public.' || t) is not null then execute format('grant select on table public.%I to anon', t); end if;
  end loop;
end $$;
-- profiles hold phone numbers & login emails, fees and marks are private: never readable without signing in
revoke all on table public.profiles from anon;
revoke all on table public.fee_payments, public.fest_fund_payments, public.fee_targets from anon;

-- Realtime: fee changes reach other open screens
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin execute 'alter publication supabase_realtime add table public.fee_payments'; exception when duplicate_object then null; end;
    begin execute 'alter publication supabase_realtime add table public.fest_fund_payments'; exception when duplicate_object then null; end;
  end if;
end $$;

-- ═════════════════════════ 17. Accounts managed in the app (upgrade 014) ═════════════════════════
-- Same as supabase/upgrade_014_offline_inapp_users.sql.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ═════════════ 1. Account functions ═════════════

-- who may manage accounts: a signed-in admin, or you yourself in the SQL Editor (no app login there)
create or replace function public.can_manage_users() returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or (auth.uid() is null and session_user in ('postgres', 'supabase_admin'))
$$;

-- "rasheed" → "rasheed@iford.local"; emails are kept as typed (lower case)
create or replace function public.login_email(p_login text) returns text
language sql immutable as $$
  select case when position('@' in lower(trim(p_login))) > 0 then lower(trim(p_login))
              else regexp_replace(lower(trim(p_login)), '\s+', '', 'g') || '@iford.local' end
$$;

-- insert one row into an auth table using only the columns this Supabase project has
-- (Supabase adds auth columns over time; generated columns are left out)
create or replace function public._auth_insert(p_table text, p_row jsonb) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
declare cols text;
begin
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
    from information_schema.columns c
   where c.table_schema = 'auth' and c.table_name = p_table and c.is_generated = 'NEVER'
     and (c.column_default is null or p_row ? c.column_name)
     and (p_row ? c.column_name or c.is_nullable = 'NO');
  execute format('insert into auth.%I (%s) select %s from jsonb_populate_record(null::auth.%I, $1)', p_table, cols, cols, p_table)
    using p_row;
end $$;
revoke all on function public._auth_insert(text, jsonb) from public, anon, authenticated;

-- Add (p_id unknown) or edit (p_id known) an account. Returns the account id.
--   p_password: required for a new account; null/empty = keep the current password
create or replace function public.admin_save_user(
  p_id          uuid,
  p_login       text,
  p_password    text,
  p_role        text,
  p_full_name   text    default null,
  p_phone       text    default null,
  p_student_ids text[]  default '{}',
  p_classes     text[]  default '{}',
  p_subjects    text[]  default '{}'
) returns uuid
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_id    uuid := coalesce(p_id, gen_random_uuid());
  -- an empty login ID on an edit keeps the current one (accounts made earlier in the Supabase dashboard)
  v_email text := case when nullif(trim(coalesce(p_login, '')), '') is null
                       then (select lower(email) from auth.users where id = p_id) else login_email(p_login) end;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_new   boolean;
begin
  if not can_manage_users() then raise exception 'NOT_ALLOWED: only an admin can manage accounts' using errcode = '42501'; end if;
  if p_role not in ('admin', 'teacher', 'parent', 'student') then raise exception 'BAD_ROLE: %', p_role; end if;
  if coalesce(v_email, '') !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then raise exception 'BAD_LOGIN: use letters, numbers, dots or an email address'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{6,20}$' then raise exception 'BAD_PHONE'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email and id <> v_id) then raise exception 'LOGIN_TAKEN: % is already used', p_login; end if;
  if v_id = auth.uid() and p_role <> 'admin' then raise exception 'OWN_ROLE: you cannot remove your own admin role'; end if;

  v_new := not exists (select 1 from auth.users where id = v_id);
  if v_new then
    if coalesce(length(p_password), 0) < 6 then raise exception 'SHORT_PASSWORD: at least 6 characters'; end if;
    perform _auth_insert('users', jsonb_build_object(
      'instance_id', '00000000-0000-0000-0000-000000000000', 'id', v_id, 'aud', 'authenticated', 'role', 'authenticated',
      'email', v_email, 'encrypted_password', crypt(p_password, gen_salt('bf')),
      'email_confirmed_at', now(), 'created_at', now(), 'updated_at', now(),
      'raw_app_meta_data', '{"provider": "email", "providers": ["email"]}'::jsonb,
      'raw_user_meta_data', jsonb_build_object('full_name', p_full_name),
      -- Supabase Auth cannot read NULL in these, so they must be empty strings
      'confirmation_token', '', 'recovery_token', '', 'email_change_token_new', '', 'email_change', '',
      'email_change_token_current', '', 'phone_change', '', 'phone_change_token', '', 'reauthentication_token', '',
      'is_sso_user', false, 'is_anonymous', false));
    perform _auth_insert('identities', jsonb_build_object(
      'id', v_id, 'user_id', v_id, 'provider', 'email', 'provider_id', v_id::text,
      'identity_data', jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
      'last_sign_in_at', now(), 'created_at', now(), 'updated_at', now()));
  else
    update auth.users set email = v_email, updated_at = now(),
           encrypted_password = case when coalesce(length(p_password), 0) >= 6 then crypt(p_password, gen_salt('bf')) else encrypted_password end
     where id = v_id;
    if coalesce(length(p_password), 0) between 1 and 5 then raise exception 'SHORT_PASSWORD: at least 6 characters'; end if;
    update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
     where user_id = v_id and provider = 'email';
  end if;

  insert into profiles (id, email, role, full_name, phone, student_ids, assigned_classes, assigned_subjects)
  values (v_id, v_email, p_role, nullif(trim(coalesce(p_full_name, '')), ''), v_phone,
          case when p_role in ('parent', 'student') then coalesce(p_student_ids, '{}') else '{}' end,
          case when p_role = 'teacher' then coalesce(p_classes, '{}') else '{}' end,
          case when p_role = 'teacher' then coalesce(p_subjects, '{}') else '{}' end)
  on conflict (id) do update set
    email = excluded.email, role = excluded.role, full_name = excluded.full_name, phone = excluded.phone,
    student_ids = excluded.student_ids, assigned_classes = excluded.assigned_classes, assigned_subjects = excluded.assigned_subjects;

  -- never leave the school without an admin
  if not exists (select 1 from profiles where role = 'admin') then raise exception 'LAST_ADMIN: keep at least one admin'; end if;
  return v_id;
end $$;
revoke all on function public.admin_save_user(uuid, text, text, text, text, text, text[], text[], text[]) from public, anon;
grant execute on function public.admin_save_user(uuid, text, text, text, text, text, text[], text[], text[]) to authenticated;

-- Remove an account: its login and its profile. Running it twice is harmless.
create or replace function public.admin_delete_user(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not can_manage_users() then raise exception 'NOT_ALLOWED: only an admin can manage accounts' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'OWN_ACCOUNT: you cannot remove your own account'; end if;
  if (select role from profiles where id = p_id) = 'admin' and (select count(*) from profiles where role = 'admin') <= 1 then
    raise exception 'LAST_ADMIN: keep at least one admin';
  end if;
  delete from profiles where id = p_id;
  delete from auth.users where id = p_id;   -- identities and sessions go with it
end $$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

revoke all on function public.can_manage_users() from public, anon;
grant execute on function public.can_manage_users() to authenticated;

-- ═════════════ 2. app_users: every account at a glance ═════════════
-- A view over profiles (no passwords). It follows profiles' row-level security:
-- an admin sees everyone, anyone else only their own row.
create or replace view public.app_users with (security_invoker = true) as
  select p.id, p.full_name, p.phone,
         case when p.email like '%@iford.local' then split_part(p.email, '@', 1) else p.email end as login_id,
         p.role, p.assigned_classes, p.assigned_subjects, p.student_ids, p.created_at
    from public.profiles p;
revoke all on public.app_users from anon;
grant select on public.app_users to authenticated;

-- ═════════════ 3. Permissions ═════════════
-- Signed-in accounts: all table privileges (row-level security still limits the rows).
-- anon (nobody signed in): only the public admission form and the live SPARENZA scoreboard — on purpose.
grant usage on schema public to anon, authenticated;
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;
grant select on table public.classes, public.app_settings to anon;
grant insert on table public.applicants to anon;
do $$
declare t text;
begin
  foreach t in array array['fest_editions', 'fest_teams', 'fest_categories', 'fest_programs', 'fest_participants', 'fest_entries', 'fest_results'] loop
    if to_regclass('public.' || t) is not null then execute format('grant select on table public.%I to anon', t); end if;
  end loop;
end $$;

-- ═════════════ 4. (Optional) add or reset an admin from here ═════════════
-- Only if you ever get locked out. Your existing admin login already works; you don't need this.
-- Remove the two dashes, put your own login ID / password / name, and run just that line:
--
-- select public.admin_save_user((select id from auth.users where lower(email) = public.login_email('office@yourschool.com')),
--                               'office@yourschool.com', 'NewStrongPassword', 'admin', 'Office Admin');

-- ═════════════════════════ 18. Student photos without a storage bucket (upgrade 015) ═════════════════════════
-- Same as supabase/upgrade_015_student_photos.sql.

alter table public.students add column if not exists photo_url text;

-- only small image data URLs (keeps the table fast; the app sends ~20 KB, the limit allows ~280 KB)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'students_photo_url_check' and conrelid = 'public.students'::regclass) then
    alter table public.students add constraint students_photo_url_check
      check (photo_url is null or (photo_url like 'data:image/%' and length(photo_url) <= 380000));
  end if;
end $$;

-- data-URL photos saved into the old column before this upgrade → photo_url
update public.students
   set photo_url = photo, photo = null
 where photo like 'data:image/%' and photo_url is null and length(photo) <= 380000;

-- the points ranking (parents / students) shows the new photo, else the old bucket photo
create or replace function public.points_leaderboard(p_from date, p_to date)
returns table (student_id text, class text, roll int, name jsonb, photo text, total int, plus int, minus int)
language sql stable security definer set search_path = public as $$
  select s.id, s.class, s.roll, s.name, coalesce(s.photo_url, s.photo),
         coalesce(sum(p.delta), 0)::int,
         coalesce(sum(p.delta) filter (where p.delta > 0), 0)::int,
         coalesce(-sum(p.delta) filter (where p.delta < 0), 0)::int
  from students s
  left join points p on p.student_id = s.id and p.date between p_from and p_to
  where auth.uid() is not null
  group by s.id
$$;
revoke execute on function public.points_leaderboard(date, date) from public, anon;
grant execute on function public.points_leaderboard(date, date) to authenticated;

-- permissions: signed-in accounts may read/write students (row-level security decides who: admin & teachers
-- change photos, parents & students only see their own child). Nothing for anon — photos are not public.
grant select, insert, update, delete on table public.students to authenticated;
revoke all on table public.students from anon;
