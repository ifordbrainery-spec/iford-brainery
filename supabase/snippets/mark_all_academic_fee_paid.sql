-- Manarul Huda IFORD Brainery — mark every student's ACADEMIC FEE fully paid (this academic year)
-- ─────────────────────────────────────────────────────────────────────────────────────────────
-- Needs upgrade 013 (tables fee_payments / fee_targets). Run in Supabase → SQL Editor.
--
-- • Academic Fee ONLY. The SPARENZA Fest Fund (fest_fund_payments) is not touched.
-- • Each student gets ONE payment of exactly their remaining balance up to their target:
--     target = the student's own target (Fees page), else the class amount, else the default (₹5,000)
--   Someone who already paid ₹2,000 gets ₹3,000; anyone already fully paid is skipped.
--   Running it a second time adds nothing (no duplicates).
-- • New admissions of the next batch (Settings → admission year) are skipped, like in the app.
-- • Each payment gets the next receipt number (MH/26-27/0123), method Cash, today's date, remark
--   "Full payment". All of them can be edited or deleted later in the student's Payments list.
-- • Parents get the usual "Fee received" notification for each payment.
--
-- STEP 1 — preview (changes nothing): who gets how much
with cfg as (
  select coalesce((select value #>> '{}' from app_settings where key = 'academic_year'), '2026-27') as yr,
         coalesce((select value from app_settings where key = 'fee_setup'), '{}'::jsonb)              as setup,
         (select value #>> '{}' from app_settings where key = 'admission_year')                        as adm
),
acc as (
  select s.id, s.class, s.roll, s.name ->> 'en' as name,
         coalesce(t.amount,
                  nullif(cfg.setup #>> array['academic', 'amounts', s.class], '')::int,
                  (cfg.setup #>> '{academic,amount}')::int,
                  5000) as target,
         coalesce((select sum(p.amount) from fee_payments p
                    where p.student_id = s.id and (p.academic_year = cfg.yr or p.academic_year is null)), 0) as paid
  from students s cross join cfg
  left join fee_targets t on t.student_id = s.id and t.kind = 'academic' and t.academic_year = cfg.yr
  where s.batch is distinct from cfg.adm
)
select class, roll, name, target, paid, greatest(target - paid, 0) as will_pay
from acc order by class, roll;

-- STEP 2 — record the payments (run this part when the preview looks right)
begin;
with cfg as (
  select coalesce((select value #>> '{}' from app_settings where key = 'academic_year'), '2026-27') as yr,
         coalesce((select value from app_settings where key = 'fee_setup'), '{}'::jsonb)              as setup,
         (select value #>> '{}' from app_settings where key = 'admission_year')                        as adm
),
acc as (
  select s.id, s.class, s.roll, cfg.yr,
         coalesce(t.amount,
                  nullif(cfg.setup #>> array['academic', 'amounts', s.class], '')::int,
                  (cfg.setup #>> '{academic,amount}')::int,
                  5000) as target,
         coalesce((select sum(p.amount) from fee_payments p
                    where p.student_id = s.id and (p.academic_year = cfg.yr or p.academic_year is null)), 0) as paid
  from students s cross join cfg
  left join fee_targets t on t.student_id = s.id and t.kind = 'academic' and t.academic_year = cfg.yr
  where s.batch is distinct from cfg.adm
),
due as (select * from acc where target - paid > 0 order by class, roll)
insert into fee_payments (id, student_id, amount, paid_on, method, remarks, receipt_no, academic_year, author)
select 'fp' || replace(gen_random_uuid()::text, '-', ''), id, target - paid, current_date, 'cash', 'Full payment',
       'MH/' || substr(yr, 3) || '/' || lpad(nextval('receipt_seq')::text, 4, '0'), yr,
       '{"en": "Office", "ml": "ഓഫീസ്"}'::jsonb
from due;
commit;

-- STEP 3 — check: everyone's Academic Fee balance should now be ₹0
-- (same query as STEP 1; will_pay should be 0 for every row)
