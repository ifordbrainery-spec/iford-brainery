-- Dynamic classes, settings (admission year, subjects, fee categories) and point activities.
-- Fresh install: already included at the end of schema.sql.
-- Existing database: run this file once in the Supabase SQL Editor (after upgrade-003). Safe to re-run.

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
