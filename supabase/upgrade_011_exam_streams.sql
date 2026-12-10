-- ═════════════════════════ Upgrade 011 — Two exam streams: Kitab Exam & School Exam ═════════════════════════
-- Manarul Huda IFORD Brainery
--   exams.exam_category  'kitab' | 'school'
--   exams.exam_type      kitab:  'sem1' (First Semester Examination), 'sem2' (Second Semester Examination),
--                                'monthly' (Monthly Examination — any number)
--                        school: main  'onam', 'christmas', 'annual'
--                                other 'unit' (Unit Examination — Unit Test 1, Unit Test 2 …)
--                        'other' for anything that fits none of these
-- Existing exams are kept exactly as they are (marks untouched) and become School exams:
--   t1 → onam, t2 → christmas, an → annual, ut… → unit, everything else → other.
-- Only the three default names "First Term Exam", "Second Term Exam" and "Annual Exam" are renamed to the
-- new labels, and only if nobody changed them. Kitab subjects and the two Kitab semester exams are added.
--
-- Run once in Supabase → SQL Editor (after upgrade 005, which created the exams tables). Safe to run again.

begin;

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

commit;

notify pgrst, 'reload schema';
