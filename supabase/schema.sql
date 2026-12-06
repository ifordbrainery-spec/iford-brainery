-- Manarul Huda IFORD Brainery — Supabase schema
-- Run once in Supabase → SQL Editor. Safe to read top to bottom:
--   1. tables   2. role helpers   3. row-level security   4. receipt numbers   5. photo storage
--   6. points, ranking & parent notifications (triggers + realtime)
--   7. committee member role (read-only) & student details (Aadhaar kept in a staff-only table)
--   8. dynamic classes, settings (admission year, subjects, fee categories) & point activities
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

create table public.committee (                                    -- management & patron committee
  id          text primary key,
  role        text not null check (role in ('chief', 'patron', 'advisor', 'president', 'secretary', 'treasurer', 'principal', 'director', 'exec')),
  name        jsonb not null,
  phone       text,
  photo       text,
  msg         jsonb,
  created_at  timestamptz not null default now()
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
-- Staff (admin/teacher): school records. Admin only: committee and user roles.
-- Parents & students: only their own child's rows.

alter table public.students      enable row level security;
alter table public.attendance    enable row level security;
alter table public.marks         enable row level security;
alter table public.payments      enable row level security;
alter table public.remarks       enable row level security;
alter table public.posts         enable row level security;
alter table public.homework_done enable row level security;
alter table public.applicants    enable row level security;
alter table public.committee     enable row level security;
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
create policy admin_all on public.committee     for all to authenticated using (is_admin()) with check (is_admin());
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

-- everyone signed in reads notices/homework; the committee page is public
create policy read_posts     on public.posts     for select to authenticated using (true);
create policy read_committee on public.committee for select to anon, authenticated using (true);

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
