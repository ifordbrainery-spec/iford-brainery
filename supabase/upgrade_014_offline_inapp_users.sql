-- Manarul Huda IFORD Brainery — upgrade 014: manage every login inside the app (no Edge Function)
-- ─────────────────────────────────────────────────────────────────────────────────────────────────
-- Run once in Supabase → SQL Editor, after the earlier upgrades. Safe to run more than once.
-- Your existing logins (including your own admin login) keep working exactly as before.
--
-- What it does
--   1. admin_save_user()   — add or edit any account (admin, teacher, parent, student) from the app:
--                            full name, phone, login ID, password, role, assigned classes / subjects,
--                            linked students. Called by the app with the admin's own login.
--      admin_delete_user() — remove an account (its login and its profile).
--      These replace the `admin-users` Edge Function: nothing has to be deployed, and the app never
--      calls supabase.functions.invoke() any more ("Failed to send a request to the Edge Function"
--      cannot happen). Only an admin may call them; the database checks this itself.
--   2. app_users            — a simple view of every account (name, phone, login ID, role, classes,
--                            subjects, linked students) for browsing in the Supabase Table Editor.
--   3. Permissions          — GRANTs so the app's reads, writes and offline sync never hit
--                            "permission denied". Row-level security still decides WHICH rows each
--                            account may change.
--
-- Login ID: an email (office@school.com) or a simple ID (rasheed, 9847012345). A simple ID is stored
-- as  rasheed@iford.local  — people just type "rasheed" on the login screen.
--
-- Passwords are stored by Supabase Auth itself (bcrypt-hashed in auth.users), never in a readable table.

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
