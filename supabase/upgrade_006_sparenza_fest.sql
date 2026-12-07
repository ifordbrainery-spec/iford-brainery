-- ═════════════════════════ Upgrade 006 — SPARENZA Fest management ═════════════════════════
-- Manarul Huda IFORD Brainery
--   fest_editions      one row per year (SPARENZA 2026, 2027 …) with its point rules
--   fest_teams         competing teams: name (en/ml), badge colour, captain
--   fest_categories    Senior / Junior / Sub-Junior / General … (any number)
--   fest_programs      events: name (en/ml), category, stage/off-stage, individual/group, max per team
--   fest_participants  chest numbers: students (or guests) in a team & category
--   fest_entries       who is registered for which program (max per team is checked here)
--   fest_results       1st/2nd/3rd and A/B/C grades; points are calculated from the edition's rules
-- app_settings keys: fest_live (show the live scoreboard to parents, students and the public), fest_edition
--
-- Run once in Supabase → SQL Editor, after upgrades 001–004 (it does not depend on 005 or 007).
-- Safe to run again. Who can do what:
--   admin & teachers  → everything (including the live switch)
--   committee         → read
--   parents, students, public (not signed in) → read, only while "Show SPARENZA Live Scoreboard" is on

begin;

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
    -- read: staff & committee always; everyone (also not signed in) while the scoreboard is live
    execute format('create policy fest_read on public.%I for select to anon, authenticated using (fest_public() or is_staff() or is_committee())', t);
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

commit;

notify pgrst, 'reload schema';
