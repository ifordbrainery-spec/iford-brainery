-- Manarul Huda IFORD Brainery — upgrade 013: edit & delete everywhere, Academic Fee + SPARENZA Fest Fund
-- ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Run once in Supabase → SQL Editor, after the earlier upgrades. Safe to run more than once.
--
--   1. Fees: two separate accounts per student and academic year.
--        fee_payments        Academic Fee installments (any amount, date, method, remarks; editable)
--        fest_fund_payments  SPARENZA Fest Fund installments (kept completely separate)
--        fee_targets         a student's own target / plan (otherwise the default from Settings: ₹5,000 each)
--      Payments made before this upgrade (table `payments`, monthly fee categories) are COPIED into
--      fee_payments as Academic Fee installments, keeping receipt no., date and method. The old table is
--      left untouched.
--   2. Parent notifications follow edits and deletes: points, remarks, marks, fee installments.
--   3. Deleting an exam also deletes its marks (marks are not linked to exams by a foreign key).
--   4. Permissions: GRANTs on every table + row-level security, so an edit or delete is never silently
--      skipped. Who may change what stays as before:
--        admin & teachers  students, points, posts, remarks, admissions, exams, fees, fest …
--        teachers          attendance / marks / timetable of their own classes & subjects only
--        admin only        classes, settings, logins (profiles)
--      anon (not signed in) only gets what the public pages need: read classes & settings, send an
--      admission form, read the SPARENZA scoreboard while it is switched on. Nothing else, on purpose.

-- ═════════════ 1. Academic Fee & SPARENZA Fest Fund ═════════════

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
