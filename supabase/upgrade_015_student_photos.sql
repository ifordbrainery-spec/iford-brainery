-- Manarul Huda IFORD Brainery — upgrade 015: student photos without a storage bucket
-- ─────────────────────────────────────────────────────────────────────────────────────
-- Run once in Supabase → SQL Editor. Safe to run more than once.
--
-- The app turns every photo into a small 200 × 200 JPEG (about 10–30 KB) and saves it as text (a data URL)
-- in students.photo_url. No Storage bucket, no bucket rules, and photos work offline with the rest of the data.
--   • Photos uploaded earlier to the "photos" bucket stay in the old `photo` column and keep showing.
--   • Photos saved by the app before this upgrade was run (it falls back to the `photo` column) are moved here.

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
