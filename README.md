# Manarul Huda IFORD Brainery — Institution & Student Management

Web app for **മനാറുൽ ഹുദാ ഐഫോഡ് ബ്രൈനറി**: admin/teacher portal, parent portal, student portal,
2027 admissions, SPARENZA fest. Malayalam / English, mobile friendly.

Built with **React 18 + Vite**, **Tailwind CSS 3**, **lucide-react** icons and **Supabase** (Postgres + Auth + Storage).

---

## ചുരുക്കത്തിൽ (Quick start in Malayalam)

1. Node.js 20 അല്ലെങ്കിൽ പുതിയത് ഇൻസ്റ്റാൾ ചെയ്യുക.
2. ഈ ഫോൾഡറിൽ `npm install`, പിന്നെ `npm run dev`. ബ്രൗസറിൽ കാണിക്കുന്ന ലിങ്ക് തുറക്കുക.
   - `.env` ഇല്ലെങ്കിൽ ആപ്പ് **ഡെമോ മോഡിൽ** ആയിരിക്കും: സാമ്പിൾ ഡാറ്റ, മുകളിൽ റോൾ സ്വിച്ചർ.
3. യഥാർത്ഥ ഡാറ്റാബേസ് വേണമെങ്കിൽ താഴെയുള്ള **“Connect Supabase”** ഘട്ടങ്ങൾ ചെയ്യുക.
   അതിനു ശേഷം ലോഗിൻ സ്ക്രീൻ വരും; ഓരോരുത്തർക്കും അവരുടെ റോൾ അനുസരിച്ചുള്ള പോർട്ടൽ മാത്രം.

---

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production files in dist/
```

Without a `.env` file the app runs in **demo mode**: sample data for 57 students, saved only in
the current browser, with the `Admin/Teacher | Parent | Student` switcher in the header.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query** → paste `supabase/schema.sql` → **Run**.
   This creates the tables, row-level security, the receipt-number function and a public `photos` bucket.
3. Copy `.env.example` to `.env` and fill in from **Project Settings → API**:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   SUPABASE_SERVICE_ROLE_KEY=eyJ...   # only for the seed script; never commit or expose
   ```
4. Optional — load the sample data: `npm run seed` (`npm run seed -- --force` replaces existing rows).
   Skip this and add real students instead when going live.
5. Create the **first admin** — one line in the SQL Editor (put your own login, password and name):
   ```sql
   select public.admin_save_user(null, 'office@yourschool.com', 'YourStrongPassword', 'admin', 'Office Admin');
   ```
   (Already have an admin login from before? Nothing to do — it keeps working.)
6. Everyone else — teachers, parents, students, more admins — is added **inside the app** (Teachers,
   Users & logins). No Supabase dashboard, no Edge Function, nothing to deploy.
7. Restart `npm run dev`. The app now shows a sign-in screen; the 2027 admission form is open to
   everyone from that screen without logging in.

### Users & logins page (admins)

After the first admin exists (step 5), everything else is done in the app under **Users & logins**
(and **Teachers**): add an admin / teacher / parent / student with full name, phone, **login ID**
(a simple ID like `rasheed` or an email), password, role, assigned classes & subjects (teachers) and
linked children (parents, students); edit any of these later, reset passwords, delete accounts. After creating an account the app shows the
login details with **Copy** and **WhatsApp** buttons. Every user can change their own password with
the key button in the header.

If you ran `schema.sql` before this page existed, also run `supabase/upgrade-001-users.sql`.

### Points & ranking

- **Teachers** — *Points & ranking → Quick points*: tap a student, then tap an **activity**
  (grouped as Ibadah, Good Deeds, Social, Academic, Discipline…) to award its points in one tap —
  e.g. Sunnah prayer +5, Duha prayer +5, Helped parents +10, Visited the sick +10,
  Organizational work +10, Discipline issue −10. Or type a **one-time activity** with + or − points.
  Type a reason or change the date *before* tapping if needed. The same panel is in each
  student's profile (*Points* tab). Wrong entry? Delete it from the history (tap the bin twice).
- **Manage activities** (admin & teachers): add, edit or delete activities with English and
  Malayalam titles, a group (or a new group) and default points. Every award stores its own copy of
  the title, so editing or deleting an activity never changes points already given.
- **Ranking is automatic** — computed from the points every time they change:
  pick a month to see the **topper of each class and the Star of the Month**, or switch to
  **Overall** for the academic year (June–March, set in `src/data/constants.js`).
  Ties share a rank; among equal totals, more positive points ranks first.
- **Parents & students** see their own points history, rank and the leaderboard. In Supabase mode
  they only get the totals of other children (via `points_leaderboard()`), never their reasons.

### Parent notifications

- Created **automatically by database triggers** whenever a teacher adds/removes points, writes a
  remark, enters or changes marks (one per exam, total included), marks a child absent/late (one per
  day, listing the periods — it disappears if corrected to present) or collects a fee.
- The **bell** in the parent/student header shows the unread count; *Mark all read* / tap to read.
  Text is built in the reader's language (Malayalam/English).
- **Live**: Supabase Realtime pushes new notifications to an open app instantly (the schema adds
  `notifications` and `points` to the `supabase_realtime` publication).
- **Phone/browser alerts**: in the bell menu the parent taps *Turn on alerts*; new notifications then
  appear as system notifications while the app is open or in a background tab (via `public/sw.js`).
  Alerts when the app is fully closed need Web Push (VAPID keys + an Edge Function) — not included yet.
  On iPhone, browser notifications only work after *Share → Add to Home Screen* (iOS 16.4+).
- **WhatsApp**: each notification has a WhatsApp button; teachers also have one beside every points
  entry (opens WhatsApp with the parent's number and the message filled in).

Existing database? Run `supabase/upgrade-002-points-notifications.sql` once.

### Adding and editing students

Student directory → **Add student**, or open a student → **Edit student** (admin & teachers).
The form covers admission no., roll no., class, full name (English + Malayalam), photo, date of birth,
blood group, Aadhaar; father, mother, guardian, occupation, parent's phone, WhatsApp number
(defaults to the phone), emergency contact; house name, place, post office, district, PIN code,
previous school/madrasa, and medical info/special notes. It checks for duplicate admission/roll
numbers, 10-digit phone numbers, 6-digit PIN codes and the Aadhaar check digit.

**Privacy:** Aadhaar and medical notes are stored in a separate table, `student_private`, that only
admin and teachers can read (enforced by RLS). Everyone else — parents and students —
only receives `aadhaar_last4`, filled in automatically by a trigger. WhatsApp messages to parents use
the WhatsApp number when one is set.

Existing database? Run `supabase/upgrade-003-committee-student-details.sql` once.

### Settings (admin) — classes, admission year, subjects, fee & fund defaults

*Admin → Settings* changes the app without touching code:

- **Classes** — add (short code + English/Malayalam name + order), rename, delete. A class that
  still has students can't be deleted. Every page (Dashboard, Students, Attendance, Marks, Fees,
  Points, Admissions, admission form) reads the class list from the database.
- **Admission year** — e.g. 2027 → 2028. The admission form, tracker and labels follow it; each
  application is stored with its year, and students enrolled from it get that batch.
- **Subjects** — add/rename/remove. Marks entry shows the current subjects; an exam that already has
  marks keeps its own subjects, so old results never change. Removing a subject that has marks
  archives it (it can be restored).
- **Fee & fund defaults** — the Academic Fee (₹5,000 a year by default, yearly or monthly plan,
  number of months) and the SPARENZA Fest Fund (₹5,000 by default), each with an optional own amount
  per class (empty = the default, 0 = not charged). See Upgrade 013. (The old monthly fee categories
  were replaced by these two accounts; their past payments were copied over.)

Data: tables `classes`, `app_settings` (`admission_year`, `subjects`, `fee_categories`) and
`point_categories`. Read access is public for classes/settings (the admission form needs them);
only admins can change classes/settings; admins and teachers manage point activities.

Existing database? Run `supabase/upgrade-004-dynamic-settings.sql` once — it creates the tables
with the defaults (Class 6, 7, 9; current subjects; monthly + exam fee; the sample activities),
turns the old fixed class/subject checks into a foreign key to `classes`, adds `payments.category`,
`applicants.year` and `points.title`, and updates the notification triggers. It is safe to run twice.

### Upgrade 005 — Academic suite

**Existing database?** Run `supabase/upgrade_005_academic_suite.sql` once in the SQL Editor (after
upgrades 001–004). It is safe to run twice. A fresh install only needs `schema.sql` (it has this as section 9).
The upgrade also grants table permissions to `authenticated` (and read-only `classes` / `app_settings`
to `anon` for the public pages), so new tables don't give 403 errors. Row-level security still
decides which rows each person sees.

1. **Daily attendance** (*Attendance*): the default is **Daily**: one mark per student per day
   (Present / Absent / Leave). **Period-wise** marking (P / L / A / Leave per period) still works, so a
   school can use either one. Leave doesn't count against the attendance %. Parents and students see
   this month's % and the year's %, day counts, and a colour calendar with the details for each day.
   The default mode is set in Settings. A full-day absence sends the parent notification "Absent: Full day".
2. **Exams & progress card** (*Marks & exams → Manage exams*):
   - Create, edit or delete exams with English/Malayalam names, dates and an academic year.
   - Set the subjects and max marks for each class. Marks entry shows "/max" for each subject and
     won't accept more than the max.
   - An exam that already has marks can't be deleted.
   - *Class progress cards* (staff) and *Progress card* (parent/student, and the student profile) open a
     printable A4 card: marks with grades, total, %, grade, rank, attendance, points, remarks and signature lines.
     Use **Print / Save PDF** to print it or save it as a PDF.
3. **Notice board** (*Homework & notices*): a notice can go to **All** or one class. It can have an
   optional https link and can be **pinned** to the top (the pin can be removed later). Parents and students get
   a *Notice board* page, and their dashboards show *Recent notices*.
4. **Timetable & study materials**:
   - *Timetable*: a weekly grid for each class (Sat–Thu × periods; Friday is the weekly holiday) with subject and teacher. Admins and
     teachers edit it there. Parents and students only view it. Phones show one day at a time.
   - Period times are set in Settings.
   - *Homework & materials*: parents and students see homework and study material for their class,
     with links.
5. **Annual class promotion** (*Settings → Annual class promotion*, admin only):
   - Choose the from-class and to-class, then tick all or some of the students and enter a history note.
   - New roll numbers continue after any students already in the target class. The old class is added
     to each student's history. Marks, attendance, fees and points don't change.
   - Promote the highest class first (9 → 10, then 7 → 8, then 6 → 7).
   - Tick *Change the academic year* only when you promote the last class. After that, Marks shows only
     the new year's exams.
   - This runs as one database transaction (`promote_students`).

New tables: `exams`, `exam_subjects`, `timetable`. New columns: `posts.link` and `posts.pinned`.
New settings: `academic_year`, `attendance_mode`, `periods`. Attendance now allows period 0 (the whole
day) and status `E` (leave), and `marks.exam_id` now references `exams`.

### Upgrade 015 — Student photos (no storage bucket)

Photos are saved right inside the database. There's no Supabase Storage bucket to set up, and photos keep working offline.

- **How a photo is stored:** every photo is shrunk on the phone or computer before saving. It becomes a centre-cropped
  200 × 200 JPEG (usually 5–30 KB), stored as text in `students.photo_url`. A 12 MB phone photo ends up around 20 KB.
- **One student:** use the small camera button on a student's card in the **Student directory**. You can also open
  **Edit student** and choose **Upload / Change photo** or **Remove photo**. The student's profile has the same buttons.
- **Many at once:** go to **Student directory → Bulk Upload Photos**, choose a class, then select or drag in the photos.
  Each file name is matched to a roll number:

  | Class chosen | File names that match roll no. 1 |
  |---|---|
  | Class 7 (one class) | `1.jpg`, `01.png`, `roll1.jpeg`, `roll_01.jpg`, `Roll 1.jpg`, `IMG_1.jpg` |
  | All classes | `7-1.jpg`, `7_01.png`, `class7-roll1.jpg` (class, then roll); `9-12.png` = Class 9, Roll 12 |

  Before anything is saved you see a preview:
  - **Matched** files show the photo, roll number and student name. Untick any file you don't want.
  - **Not matched** files show the reason, and you can pick the student for each one by hand.
  - **Save All Matched Photos** saves them one by one with a progress bar.
  - A photo that would replace an existing one is marked "replaces current photo".
- **Where photos show:** Student directory, printed progress cards (passport-style box), the parent and student
  portals, and small avatars in Attendance, Fees and Points. With no photo, the student's initials show instead.
- **Offline:** photos saved without internet wait in the sync queue like everything else, then upload on their own.
- **SQL:** run `supabase/upgrade_015_student_photos.sql` once. It is safe to run twice. It:
  - adds the `photo_url` column, with a check that only allows small image data;
  - moves any photos already saved into it;
  - makes the points ranking show the new photos;
  - grants `select / insert / update / delete` on `students` to signed-in users, and nothing to anon.

  Until you run it, the app still works: it saves photos into the old `photo` column instead.
- Photos uploaded earlier to the old `photos` bucket keep showing. You can leave the bucket alone.
- **Academic year:** the app's year-end date is now **31 May** (1 June – 31 May).

### Still seeing "Failed to send a request to the Edge Function"?

Nothing in this version calls an Edge Function, so that message means the site is still serving an **older build**.
1. **Check the version:** the login screen and the sidebar show **Version 3.1.0 · accounts in-app**.
   If they don't, the new code isn't live yet.
2. **Upload the whole project:** upload the ZIP so that it **replaces** the repository contents. In particular
   `src/services/usersService.js` must be the new one; if an old `supabase/functions` folder is still in the
   repository, delete it.
3. **Let the host rebuild:** make sure Vercel / Netlify / GitHub Pages actually rebuilt and deployed (check its
   Deployments page).
4. **Reload the app:** on the phone or PC, close it fully and open it again. On a computer, reload with Ctrl+Shift+R.
   The installed app updates itself on the next launch.
5. **Run the SQL once:** run `supabase/upgrade_014_offline_inapp_users.sql`. Until you do, Add teacher still works
   (through `auth.signUp` with a separate temporary client, so you stay signed in), and editing and deleting update
   the tables directly. Changing a login ID or password needs the SQL. Also, without it, a new login can only sign in
   after its email is confirmed when **Confirm email** is switched on in Supabase Auth; the SQL creates confirmed
   logins.

### Upgrade 014 — Works offline (PWA) + accounts managed in the app

**Install it like an app.**
- **Android (Chrome):** menu ⋮ → *Install app* / *Add to Home screen*.
- **iPhone (Safari):** Share → *Add to Home Screen*.
- **Windows / Mac (Chrome or Edge):** the install icon in the address bar.

Open it once with internet; after that it opens and runs **without internet**.

**What works offline** (admin and teachers): everything on screen can be viewed, and you can:
- mark and edit attendance;
- add, deduct, edit and delete points;
- record, edit and delete Academic Fee and SPARENZA Fest Fund payments (Full Paid, selected, Mark All Paid too);
- add, edit and delete students, teachers and other accounts;
- edit marks, exams, timetable, homework & notices, the fest, admissions and settings.

**How it works**
- **The app itself:** `public/sw.js` keeps the app's own files (page, JavaScript, styles, icons, fonts, student photos) on the device.
- **The data:** all data is kept on the device in IndexedDB (localStorage if IndexedDB isn't available). The app opens from that copy at once and refreshes from Supabase in the background.
- **Changes made offline:** each change is saved on the device straight away and added to the **offline sync queue**.
  - The queue is sent to Supabase **in the original order** as soon as the internet is back: automatically, or with **Sync Now**.
  - A change the database refuses (for example, a teacher editing a class that isn't theirs) is listed in red, and the screen reloads what is really saved.
- **Header status:**
  - **Online • Synced** (green)
  - **Offline • 3 changes saved locally** (amber)
  - **Syncing…** (blue)
- **Staying signed in:** the login is kept on the device, so opening the app offline never logs anyone out.
  - Someone who signed in on this device before can also **sign in while offline**. The password is checked against a salted hash stored on the device; the password itself is never stored.
  - Their changes are sent after they sign in once more with internet; the header asks for it.
- **Receipts:** a receipt made offline gets a temporary number (`MH/OFF/…`), which can be edited later.

**Accounts without Supabase setup.**
- **Teachers** and **Users & logins** let the admin add, edit (name, phone, login ID, password, role, classes, subjects, children) and delete any account. This works online and offline.
- It runs through two database functions, `admin_save_user()` and `admin_delete_user()`. The **Edge Function is gone**: the app never calls one, so "Failed to send a request to the Edge Function" can't happen.
- Logins are still Supabase Auth users (passwords stored only as bcrypt hashes), so every row-level security rule keeps working.
- The `app_users` view lists every account for browsing in Supabase.

**Existing database?** Run `supabase/upgrade_014_offline_inapp_users.sql` once. It is safe to run twice.
- Your existing logins, including your admin, keep working.
- If you deployed the `admin-users` Edge Function before, you can delete it in the Supabase dashboard; nothing uses it any more.
- A fresh `schema.sql` already includes this as section 17.

### Upgrade 014b — Fees: Full Paid, multi-select and Mark All Paid (no database change)

Both the **Academic Fee** and the **SPARENZA Fest Fund** tab offer three ways to record payments. Each
tab only ever writes to its own account (`fee_payments` or `fest_fund_payments`); the two never mix.

1. **One student**
   - **+ Add payment** takes any amount: part, the full ₹5,000, or extra above the target. Quick buttons fill in "Balance" or "Full".
   - Every payment has Date, Method (Cash / UPI / Bank / Cheque / Other), **Receipt no.** (empty = the next number) and Remarks.
   - **✓ Full Paid** on every unpaid or part-paid row records exactly the remaining balance (up to the target) in one click.
2. **Selected students:** tick the rows (or **Select all** in the list header). The action bar shows
   **Mark Selected Full Paid (X students)**; confirm the date and method.
3. **Mark All Paid** (toolbar) covers everyone in the current class filter (All / Class 7 / Class 9 …).
   The confirmation shows how many students still owe and the total.

Bulk payments only pay each student's remaining balance, so students who are already fully paid are
skipped and nothing is ever paid twice. Every payment, single or bulk, gets its own receipt number and can
be edited or deleted in that student's Payments list; Paid, Balance and Extra update at once.

**Do it straight in Supabase:** `supabase/snippets/mark_all_academic_fee_paid.sql` marks every student's
Academic Fee fully paid. It previews first, pays only the remaining balance, skips anyone already paid,
and adds nothing if run again. The SPARENZA Fest Fund is not touched.

### Upgrade 013 — Edit & delete everywhere, minus points, Academic Fee + SPARENZA Fest Fund

**Points & ranking**
- Each student's panel has two modes: **Add points (+)** and **Deduct / Minus points (−)**. In deduct
  mode, choose −1 / −2 / −3 / −5 / −10 or type a number, and write a reason (required). Tapping an
  activity in that mode takes its points away.
- After every award a strip offers **Undo** at once.
- Adding the same activity for the same student twice on the same day asks
  **"Already added today — add anyway?"**.
- Every point entry shows the activity, + / − points, the date and **Added by**, with ✏️ **Edit**
  (activity, + / −, points, reason, date) and 🗑️ **Delete / Undo** (with a confirmation). The total and
  class ranking update at once.
- **Full history** shows all of a student's entries with + / − totals. *Recent entries* is the feed
  for everyone, filterable by class, + / − and name.

**Fees: Academic Fee and SPARENZA Fest Fund** (two separate accounts per student and academic year)
- **Targets:**
  - Default ₹5,000 each (Settings → Fee & fund defaults), optionally per class.
  - A student can have their own target. The Academic Fee can be paid **yearly** or **monthly** (target ÷ months, with "due now").
- **Payments:** each payment is an installment of any amount, with date, method (cash, UPI, bank, cheque, other) and remarks, and gets a receipt number.
  - ✏️ edits or 🗑️ deletes any installment (with a confirmation).
  - **Paid**, **Balance** and **Extra** (paid beyond the target) are always worked out again.
- **Fees page:** separate tabs for the two accounts, totals, and filters (Balance / Fully paid / Extra).
  Clicking a student opens their full payment history. The student profile has the same view.
- **Parents and students** see both accounts with every installment and receipt, read-only.

**Edit (✏️) and Delete (🗑️) in every module.** Every delete asks in a confirmation dialog first.
- **Student directory:** edit all fields; delete a student with everything linked to them.
- **Attendance:** change any P / L / A / LV mark on any date, or **Clear attendance** for one period
  or the whole day (parents' absence alerts are corrected too).
- **Marks & exams:**
  - Edit and delete exams of both streams. An exam that has marks can be deleted too; the dialog says how many marks go with it.
  - Edit any mark, or 🗑️ clear one student's marks for the exam. A teacher only clears their own subjects.
  - Subjects are edited and deleted in Settings.
- **Fees & SPARENZA Fest Fund:** see above.
- **Timetable:** edit any slot, or ✕ **Clear slot**.
- **Homework & notices:** ✏️ edit (the form switches to edit mode) and 🗑️ delete.
- **Teacher remarks:** ✏️ edit and 🗑️ delete on the student profile.
- **SPARENZA Fest:** editions, teams, categories, programs, participants, entries and results can all be edited and deleted.
- **2027 admissions:** ✏️ edit an application (all fields) and 🗑️ delete it.
- **Teachers / Users & logins:** edit details, classes, subjects and password; delete accounts.
- **Settings:** classes, subjects, fee & fund defaults.

**Never fails silently.** An edit or delete that the database quietly skips (for example, a teacher
changing a class that isn't theirs) is reported as "couldn't save", and the screen reloads the real data.

**Existing database?** Run `supabase/upgrade_013_edit_delete_everywhere.sql` once. It is safe to run twice.
- **Fee tables:** it creates `fee_payments`, `fest_fund_payments` and `fee_targets`, with row-level security.
  Admin and teachers can change them; parents can read their own child's rows.
- **Old payments:** everything in `payments` is **copied** into `fee_payments` as Academic Fee
  installments (same receipt no., date and method). The old table is not changed.
- **Notifications:** parent notifications follow edits and deletes of points, remarks, marks and fee installments.
- **Exams:** deleting an exam deletes its marks first.
- **GRANTs:** select / insert / update / delete on every table for signed-in users. Row-level security still
  decides the rows: teachers keep to their own classes and subjects for attendance, marks and timetable;
  only admins change classes, settings and logins.
- **anon:** gets only what the public pages need (read classes & settings, send an admission form,
  read the SPARENZA scoreboard while it is live). Profiles, fees and marks are never public.

A fresh `schema.sql` already includes all of this as section 16. Run it before `npm run seed --force` on
an existing database.

### Upgrade 012 — Working week: Saturday – Thursday, Friday holiday

**Working days:** Saturday, Sunday, Monday, Tuesday, Wednesday, Thursday. **Friday is the weekly holiday** across the app.

- **Timetable:** the columns are Saturday → Thursday, in that order, with up to 12 periods a day. This applies to the admin edit grid and to the teacher, parent and student views. On phones the day buttons follow the same order.
  - Each cell has a **Subject dropdown** listing every subject from Settings, grouped as School subjects and Kitab subjects.
  - Each cell also has a **Teacher dropdown** filled from the Teachers page. A name typed in earlier that isn't in the Teachers list is kept and marked "(not in Teachers list)".
- **Attendance:** works normally from Saturday to Thursday, Sunday included.
  - On a Friday the page shows **"Weekly Holiday (Friday)"** instead of the student list.
  - Admins see a "Special class today — take attendance" switch for a Friday special class. Teachers just see the notice.
  - A Friday that already has attendance saved stays open.
- **Dashboards & calendars:** charts such as "Attendance, last 10 school days" leave Fridays out and include Sundays. The parents' and students' attendance calendar runs Saturday → Friday, with Friday greyed out. On a Friday, "Today" shows the holiday.

**Existing database?** Run `supabase/upgrade_012_working_week.sql` once. It is safe to run twice.
- The timetable may now use Sunday, and Friday is refused.
- Periods already saved for **Friday are moved to Sunday**, so nothing is lost. Check Sunday's column afterwards.
- It adds `teacher_names()`, which gives admins and teachers the teacher names only (no phone or email) for the dropdown.
- Attendance tables need no change.
- A fresh `schema.sql` already includes all of this as section 15.
- Run it before `npm run seed` on an old database, because the demo timetable uses Sunday.

### Upgrade 011 — Kitab Exam & School Exam (two exam streams)

**Exam categories** (Marks & exams → Manage exams):
- **Kitab Exam (കിതാബ് എക്സാം):** First Semester Examination, Second Semester Examination, Monthly Examination (optional/periodic, can repeat).
- **School Exam (സ്കൂൾ എക്സാം):**
  - Main Exams (പ്രധാന പരീക്ഷകൾ): Onam, Christmas and Annual Examination. Each one can be created only once per academic year.
  - Other Exams (മറ്റ് പരീക്ഷകൾ): Unit Examination (Unit Test 1, Unit Test 2 …, can repeat).
- To add an exam, choose the category first, then the exam type. The name fills in by itself and can be edited. A "Custom" type covers anything else.
- Once marks have been entered, an exam's category can no longer be changed.

**Subjects** (Settings → Subjects) belong to a stream: Kitab, School or Both. An exam only lists subjects of its own stream. Default Kitab subjects (Fiqh, Aqeedah, Akhlaq, Tajweed, Thareekh) are added and can be renamed or deleted.

**Separate results:** Kitab and School results never mix. Each has its own total, percentage, grade and class rank in:
- Marks & exams;
- the student profile (Academic tab);
- the Parent and Student portals (Results, Dashboard, Analysis);
- the printable Progress Card, which can print Kitab + School, Kitab only or School only.

The Points & ranking page counts activity points, not exam marks, so it is unchanged.

**Existing database?** Run `supabase/upgrade_011_exam_streams.sql` once. It is safe to run twice. Existing exams become School exams, and Onam/Christmas/Annual/Unit types are set from their old ids (t1, t2, an, ut…). All marks are kept. A fresh `schema.sql` already includes it as section 14.

### Upgrade 010 — Edit & delete students, delete classes

**Student directory:** every card has ✏️ **Edit** (admin & teachers) and 🗑 **Delete** (admins only); both are also inside the student's profile.
- **Edit** opens the full form, pre-filled. Duplicate roll numbers and admission numbers are blocked.
- **Delete** asks *"Are you sure you want to delete [Name]?"* and lists what will go with the student:
  - attendance, marks, fee receipts, points, remarks and notifications;
  - Aadhaar and medical notes.
  - Parent and student logins stay; only their link to this child is removed. A fest chest number stays as a guest entry.
  - The database does all of this in one step (`delete_student`), so links to other records never block the delete.

**Settings → Classes:** add new classes, or delete a class that has **no students** (for example Class 6).
- The confirmation lists what goes with the class: its admission applications, notices and homework, timetable and exam subject setup. The class is also removed from any teacher it was assigned to.
- A class that still has students is refused. Move the students first (Class promotion) or delete them.

**Existing database?** Run `supabase/upgrade_010_delete_students_classes.sql` once. It is safe to run twice. A fresh `schema.sql` already includes it as section 13.

### Upgrade 009 — Four roles, Teachers page & "View portal as"

**Roles:** Admin, Teacher, Parent, Student. The Committee Member role and the Committee page have been removed.

**Teachers** (admin menu):
- Add, edit and remove teacher logins: name, phone, login email, password, assigned classes and assigned subjects.
  - **Add:** creates the real login (role `teacher`) straight away.
  - **Edit:** can change the login email or set a new password.
- **Assigned classes/subjects** (empty means all):
  - The teacher sees only those classes everywhere.
  - In Marks, other subjects' boxes are read-only.
  - In the timetable they can fill only free periods or their own subjects.
- **Enforced in the database:** a teacher can save attendance and timetable only for their classes, and marks only for their classes and subjects. Admins always have full access.

**View portal as** (header, admins only):
- Choose **Admin · Teacher · Parent · Student**, optionally picking a specific account.
- An amber bar shows **Previewing as …** — tap it to return to Admin.
- Note: anything you change while previewing is saved with your admin account.

**Existing database?**
1. Run `supabase/upgrade_009_roles_teachers.sql` once. It is safe to run twice, and it replaces upgrade 008 (if you ran 008, its `subjects` column becomes `assigned_subjects`).
   - Committee logins become *parent* accounts with no children, so they see nothing. Remove them or give them a role in Users & logins.
   - The old committee members table is hidden from the public but kept. To delete it, run `drop table public.committee;` separately.
2. A fresh `schema.sql` already includes all of this. (Accounts are managed in the app since upgrade 014 — no Edge Function.)

### App icon & branding

The official logo appears in several places:
- the app header, the login page, fee receipts, progress cards and fest print sheets (`src/assets/logo.png`);
- the browser tab (`public/favicon.png`, `favicon-32.png`);
- the home screen when installed.

**Home-screen icons**
- **Android:** uses `public/manifest.json` with `icon-192.png` and `icon-512.png`. The logo sits on navy with about 12% padding, so round or squircle masks don't crop it.
- **iPhone/iPad:** uses `public/apple-touch-icon.png` (180×180).

**To install:**
- **Android Chrome:** ⋮ → *Add to Home screen / Install app*.
- **iPhone Safari:** Share → *Add to Home Screen*.

**To change the logo later:** replace these files with the same names and sizes:
- `src/assets/logo.png` and `public/logo.png`, with transparent rounded corners;
- the icon files above.

### Upgrade 006 — SPARENZA Fest management

**SPARENZA Fest** in the admin menu has these tabs. Admins and teachers can add, edit and delete in every tab.
- **Editions & points**
  - **Show SPARENZA Live Scoreboard** switch (the same switch is also in Settings).
  - Fest editions (SPARENZA 2026, 2027 …). Create, edit, **Switch** (choose which edition is shown) and delete. A new edition can copy the teams, categories and point rules of the current one, so each year's data stays archived.
  - Point rules for 1st/2nd/3rd and A/B/C grades, set separately for individual and group items. Changing them recalculates every score at once.
- **Teams & categories**
  - Teams: name (English/Malayalam), badge colour, captain/leader.
  - Categories: Senior, Junior, General … (as many as you need).
  - A team or category that is in use can't be deleted.
- **Programs**
  - Fields: name (English/Malayalam), category, stage/off-stage, individual/group, and the maximum per team.
  - **Bulk add programs**: paste one name per line (`English | മലയാളം`, or two columns from Excel). Programs that already exist are skipped.
  - Search, plus filters for category, stage/off-stage and pending/completed.
  - The 👥 button registers each team's participants for that program. The maximum per team is enforced in the app and again in the database.
- **Participants**
  - Chest numbers for students or guests, in a team and category. The app suggests the next number in each team's block (101…, 201…) and won't allow duplicates.
  - **Add a whole class** gives a full class chest numbers in one step, spread across the teams or all in one team.
- **Results entry**
  - Choose the 1st/2nd/3rd place winners (a participant, or a team for group items) and their grades. Ties and grade-only rows are allowed.
  - **Publish**, edit, or delete a result; the scores update straight away.
- **Live scoreboard**
  - Team leaderboard cards and a bar chart, and points by category.
  - **Kalaprathibha / Top scorers**: the best individual scorers in each category, counted from individual items only.
  - Searchable results with filters for program, team, category and chest number.
  - **Print scoreboard** and **Print results** produce A4 sheets.

**Who can see the scoreboard:**
- **While the live switch is on:** parents and students get a *SPARENZA Live* menu item and a banner on their dashboard. The public login page shows **SPARENZA Live Scoreboard & Results**, which needs no login and updates live.
- **After you switch it off:** these disappear. The database then also stops sharing the fest tables with anyone except staff.

**Existing database?**
1. Run `supabase/upgrade_006_sparenza_fest.sql` once, after upgrades 001–004. It is safe to run twice.
2. In Supabase → Database → Replication, check that the `fest_*` tables are in `supabase_realtime`. The script adds them when that publication exists.
3. A fresh `schema.sql` already includes all of this (section 11).

New tables: `fest_editions`, `fest_teams`, `fest_categories`, `fest_programs`, `fest_participants`, `fest_entries`, `fest_results`.
New settings: `fest_live`, `fest_edition`. Teachers may change these two settings; every other setting stays admin-only.

### Upgrade 007 — class-wise period timings (up to 12 periods)

*Settings → Period times* has a **Default (all classes)** schedule and a tab for each class.
- A class uses the default schedule until you press **Set separate timings**. After that it keeps its own
  start and end times and its own number of periods. Use this to stagger meal and break times.
- You can set up to 12 periods (P1–P12).
- **Copy from another class** fills the current tab from the default or from another class. Change what you
  need, then press **Save**.
- **Go back to default timings** removes a class's own schedule.
- The Timetable, period-wise Attendance, the student dashboard and the attendance calendar all show the
  timings for the selected class.

**Existing database?** Run `supabase/upgrade_007_class_periods.sql` once, after upgrade 005. It is safe to
run twice.
- It raises the period limit on `attendance` and `timetable` from 8 to 12.
- It adds the `class_periods` setting and a check on the stored shape.
- It grants table permissions to `authenticated`, plus read access to settings for `anon`.

Timings are saved in `app_settings`: `periods` (the default) and `class_periods` (`{"9": [{"start","end"}, …]}`),
so no new table is needed. A fresh `schema.sql` already includes all of this as section 10.

Progress cards: *Marks & exams* has a **Progress card** button on every student row and a
**Print all progress cards (class)** button. Parents and students get **Progress card — View / Print**
on their Marks page, and staff get the same button on the student profile.

### Who can see what (enforced in the database by RLS)

| | Admin | Teacher | Parent | Student |
|---|---|---|---|---|
| Students, fees, remarks | all | all (their classes shown) | own child | self |
| Attendance & timetable | edit | edit their classes | read own child | read self |
| Marks | edit | edit their classes & subjects | own child | self |
| Aadhaar & medical notes | edit | edit | last 4 digits only | last 4 digits only |
| Homework & notices | edit | edit | read | read + tick done |
| Exams setup | edit | edit | read | read |
| Class promotion, academic year | edit | — | — | — |
| SPARENZA fest | edit | edit | read while live | read while live (public too) |
| Points | add/delete | add/delete | own child + leaderboard totals | own + leaderboard totals |
| Notifications | — | — | own children | own |
| 2027 applications | all | all | can submit | — |
| Teachers, Users & logins, Settings, View portal as | edit | — | — | — |

## Deploy

Any static host works (Vercel, Netlify, Cloudflare Pages): build command `npm run build`,
output folder `dist`, and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables.
In Supabase → **Authentication → URL Configuration**, add the site's URL.

## Project layout

```
src/
  App.jsx                 boot (demo vs Supabase, login, profile) + portal shell & navigation
  main.jsx, index.css     entry point and global styles
  services/
    supabaseClient.js     creates the client from .env
    dataService.js        ← the only place that reads/writes school data (local or Supabase)
    usersService.js       accounts: profiles table + admin_save_user / admin_delete_user (no Edge Function)
    offline.js            offline copy (IndexedDB), sync queue, sync status, offline login check
  store/
    reducer.js            all state changes (one action type per user action)
    selectors.js          grades, ranks, fee status, averages, points totals & ranking
    notify.js             demo-mode copy of the database notification triggers
  data/
    constants.js          periods, academic-year months, exam calendar, default settings for new installs
    sampleData.js         demo data generator (also used by the seed script)
  lib/                    i18n (Malayalam/English), date & money helpers, WhatsApp texts
  components/             UI kit, charts, icons, fee receipt, homework list, admission form,
                          points.jsx (quick buttons, leaderboard), Notifications.jsx (bell),
                          StudentForm.jsx (add/edit student), ExamManager.jsx, ProgressCard.jsx (print)
  pages/
    admin/                Dashboard, Students, Attendance, Marks, Points, Fees, Posts, Admissions, Users
    parent/               Overview, Fees & notices
    student/              Dashboard, Analysis
    shared/MyPoints.jsx   parent/student points & rank
    fest/                 SPARENZA: setup, programs, participants, results, live scoreboard (lib/fest.js = scoring)
    shared/               Attendance calendar, Marks & progress card, Timetable, ClassBoard (notices / materials)
    Login.jsx
supabase/schema.sql       database, security rules, receipt numbers, photo bucket (sections 1–9)
supabase/upgrade_005_academic_suite.sql   upgrade for an existing database
supabase/upgrade_006_sparenza_fest.sql    SPARENZA fest module (after upgrade 004)
supabase/upgrade_007_class_periods.sql    class-wise period timings, 12 periods (after upgrade 005)
supabase/upgrade_009_roles_teachers.sql   4 roles (committee removed), teachers' classes & subjects
supabase/upgrade_010_delete_students_classes.sql   delete a student / an unused class safely
supabase/upgrade_011_exam_streams.sql              Kitab Exam / School Exam categories and types
supabase/upgrade_012_working_week.sql              Saturday–Thursday week (Friday holiday), teacher names for the timetable
supabase/upgrade_013_edit_delete_everywhere.sql    edit & delete everywhere, Academic Fee + SPARENZA Fest Fund, GRANTs
supabase/snippets/mark_all_academic_fee_paid.sql  optional: mark every student's Academic Fee fully paid (balance only)
supabase/upgrade_014_offline_inapp_users.sql      accounts managed in the app (no Edge Function), app_users view, GRANTs
supabase/upgrade_015_student_photos.sql           student photos in students.photo_url (no bucket), GRANTs
public/sw.js              service worker: the installed app opens and runs without internet
scripts/seed.mjs          loads the sample data into Supabase
```

### How a change flows

`page → dispatch(action) → reducer (screen updates at once) → DataService.apply(action) → Supabase`.
Writes run in order; if one fails the app shows a message and reloads from the database.
To add a feature: add an action in `store/reducer.js`, its database write in
`services/dataService.js`, and a column/table in `supabase/schema.sql`.

## Things to know

- **WhatsApp alerts** open WhatsApp with the message ready to send (`wa.me` link) — someone still
  taps Send. Fully automatic messages need the WhatsApp Business API (a paid provider such as
  Meta Cloud API or Twilio) called from a Supabase Edge Function.
- **Classes, subjects, fee & fund defaults, admission year and point activities** are managed in the app
  (Settings / Points pages). Still in code (`src/data/constants.js`): academic-year months
  (June–March), exam calendar and period times.
- **Receipt numbers** (`MH/26-27/0001`) come from a database sequence, so two people collecting
  fees at the same time never get the same number. A month can't be paid twice (unique constraint).
- **Photos** are shrunk to 200 × 200 (about 20 KB) in the browser and saved in `students.photo_url` — no Storage bucket needed (upgrade 015).
- **Marks** save as you type; for a large class consider a "Save" button if you prefer batch saving.
- In Supabase mode there is no "reset sample data"; use `npm run seed -- --force` instead.
