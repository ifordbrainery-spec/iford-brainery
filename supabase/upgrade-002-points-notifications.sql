-- Points, automatic ranking and parent notifications.
-- Fresh install: already included at the end of schema.sql.
-- Existing database: run this file once in the SQL Editor (after schema.sql / upgrade-001).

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
