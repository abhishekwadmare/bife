> **Name change (Abhi, 10 Dec 2026):** the GitHub repo and site are named **bife**, not bife-exam-practice:
> repo `abhishekwadmare/bife`, site `https://abhishekwadmare.github.io/bife/` (Vite `base: '/bife/'`).
> The local folder stays `D:\Projects\bife-exam-practice` and is the main home for all of this site's resources.
> Wherever the brief below says `bife-exam-practice` for the repo or URL, read `bife`.

# BIFE Exam Practice Website – Build Brief (for Claude Code) · v3

**Owner:** Abhishek (Abhi) Wadmare, Computing Lecturer, BIFE (Bray Institute of Further Education).
**Written:** 9 Dec 2026 (v3 replaces v1 and v2).

**One website** where learners sign in with their college email, **ask to join modules**, and Abhi (admin) **approves each module request**. After each lesson, learners do that lesson's typed exam practice from the theory question bank. Built like Abhi's Study IELTS site (`D:\Projects\Official Cambridge Guide to IELTS`).

| Module | Code | QQI level | Group | Theory exam | Site section ready by |
|---|---|---|---|---|---|
| Computer Systems Hardware | 5N0548 | Level 5 | NB | **Thu 17 Dec**, 11:00–13:00, E3-07 | **Fri 11 Dec** |
| Network Infrastructure | 6N0733 | Level 6 | NC | **Fri 18 Dec**, 09:00–11:00, E3-10 | **Sun 13 Dec** |
| IT Administration | 6N0735 | Level 6 | NC | **Tue 22 Dec**, 09:00–11:00, E3-10 | **Tue 15 Dec** |

**Decisions so far (9 Dec 2026):**
- PowerPoint decks stay as they are. The MCQ checkpoints at the end of each video chapter stay.
- The printed MCQ sheets and the planned Forms quizzes are **dropped**; this website's typed practice replaces them.
- Practice is **typed answers from the question bank**, with optional keyword hints and step-by-step self-marking.
- **One-time practice:** nothing is scheduled for later; learners can reset a lesson and redo it.
- **Keep it simple to use.**
- **Logins:** college email, module enrolment approved by Abhi, Supabase (new separate project, EU region, minimal data).

---

## 0. Ground rules (read first)

1. **Exams come in this order: CSH (17 Dec) → NI (18 Dec) → IT Admin (22 Dec).** Build sections in that order. The lesson decks and videos in the module projects still come first; if time is short, cut website features, not lessons.
2. **The module descriptor is the master source.** The site only uses questions already in a module's question bank. Never write new exam content. Hints come from the bank's marking points and are approved by Abhi.
3. **Read-only inputs.** Read the banks from `D:\Projects\csh`, `D:\Projects\it admin`, `D:\Projects\Net infra`. Copy patterns and code from `D:\Projects\Official Cambridge Guide to IELTS` (auth, pending/approval, admin page, admin password resets, GitHub Actions deploy, Supabase migrations). **Never edit any of those folders**, and never read or copy its `.env.local`.
4. **Learner data: as little as possible.** See section 5. Before learners are invited, Abhi checks the set-up with KWETB's data protection officer (DPO); give him a one-page summary to send (section 5).
5. **Public repo, protected data.** Content comes from open QQI material (Abhi's decision), so the question data can be public. Learner data is protected by Supabase row-level security. Never show a bank item's `teacher_note`.
6. **Plain, friendly English** at each module's level; explain acronyms (Level 5 CSH learners are new to computers). Write exam acronyms the way the papers do (R.A.I.D., U.P.S.).
7. **Narrate the work** (1–2 sentences before each edit or script run, a summary after). **Decisions:** a few multiple-choice questions at a time (AskUserQuestion).
8. **Pilot first:** sign-up + enrolment + admin + the CSH section; show Abhi, get approval, then NI, then IT Admin.

## 1. Where things live

| Teams (each class → Classwork → "Theory Exam") | This website |
|---|---|
| Lesson decks (.pptx, unchanged) | Sign in, join modules, lesson practice after each lesson |
| Theory question bank (Word/PDF) | Practice papers in the real exam format |
| A **Link** to the website (+ → Link; https only) | Abhi's admin page: approvals, progress, most-missed questions, practice papers |

### Why it works this way (evidence from the 9 Dec research)
- **Recall from memory beats re-reading** in real classrooms (Yang et al. 2021, 222 studies), and **matching the exam format** helps. The exam is typed recall, so all practice is typed.
- **Self-marking point by point** is more honest than comparing with a whole model answer, so learners tick marking points **before** seeing the model answer.
- **Easy, low-stakes practice lowers exam nerves** (Yang et al. 2023).
- **MCQs stay only in the videos** (chapter checkpoints during the lesson); they practise recognising answers, not the exam skill.
- **Spacing helps**, but Abhi chose one-time practice; learners can reset and redo, and "Mixed: all lessons" and practice papers revisit older lessons.

## 2. Repo, stack and set-up

- **Repo:** `bife-exam-practice` under github.com/abhishekwadmare → `https://abhishekwadmare.github.io/bife-exam-practice/`. Folder `D:\Projects\bife-exam-practice`; copy this brief in as `CLAUDE.md`. **Claude Code creates and sets up the repo itself** with the GitHub CLI, once Abhi has signed it in (`gh auth status` must show `abhishekwadmare`; if not, ask Abhi to run `gh auth login` himself, never handle his GitHub password or token):
  - `git init`, first commit, then `gh repo create abhishekwadmare/bife-exam-practice --public --source . --push`.
  - Turn on Pages from GitHub Actions: `gh api -X POST repos/abhishekwadmare/bife-exam-practice/pages -f build_type=workflow` (or `PUT` if it already exists).
  - Store the Supabase settings as Actions variables: `gh variable set VITE_SUPABASE_URL` and `gh variable set VITE_SUPABASE_ANON_KEY` (values from Abhi; both are public).
  - Work on branches with a pull request per feature, as on Study IELTS; merging to `main` deploys. Tell Abhi the live URL after the first deploy.
- **Stack (same as Study IELTS):** React + TypeScript + Vite, Tailwind, Supabase JS client, GitHub Actions deploy to Pages on push to `main` (copy `.github/workflows/deploy.yml` and the SPA-on-Pages script). Keep animations light.
- **Supabase Auth settings:** turn **off** "Confirm email" (free Supabase email only reaches the project team, as found on Study IELTS); approval by Abhi replaces it.
- **Supabase:** a **new, separate free project** (not the IELTS one), **EU region** (Ireland or Frankfurt). Abhi creates it and gives the Project URL and anon key (both public); store them as Actions variables and in a git-ignored `.env.local`.
  - Free plan: projects with no activity for a week are paused (e.g. over Christmas); Abhi resumes it from the dashboard in January.
- **Content pipeline:** `scripts/build-data` reads the three banks and writes `src/content/<module>.json` (section 3). `scripts/check-content` validates it. Both run in CI.
- Test with Playwright at 390 px (phone) and 1366 px (college PC).

## 3. Data from the question banks

| Module | Source | Notes |
|---|---|---|
| CSH | `D:\Projects\csh\source\question_bank\data_aligned.json` | 6 sections = 6 lessons. Section A items are `[question, answer, LO]` (no IDs or points): make stable IDs (`csh.1.A1` …) matching any scheme in `D:\Projects\csh\quizzes\specs\*.yaml`. Mostly 1-mark terms: one point = the answer. Exam format: `source/module/Computer_System_Hardware_1_-_Theory_Exam_2025-26.txt` + its marking scheme. |
| NI | `D:\Projects\Net infra\bank\` once built | No bank yet. Until it exists, the NI section has the number drills (4.4) only. Exam format: `Tutor Folder/Assessments/Network Infrastructure Theory Exam 2026.docx` + 2025 marking scheme. |
| IT Admin | `D:\Projects\it admin\bank\data_aligned.json` | 6 sections = 6 lessons. Section A: `id`, `q`, `marks`, `answer`, `points` [[text, marks]], `accept`, `lo`, `chapter`, `exam`. Section B: `scenario` + `parts`. IDs frozen. Drop `teacher_note`. |

Normalised question: `{ id, module, lesson, part: "A"|"B", lo, type: "term"|"short"|"structured", marks, q, points: [{text, marks}], accept, answer, pastPaper }`; structured questions keep `scenario` and `parts`.

**Hints (`src/content/hints_<module>.json`), a ladder per question:**
- **Nudge** (one per question): points to the right area **with no answer words**, e.g. "Think about how far each cable can reach, and what it is made of."
- **Keywords** (one per marking point, 2–4 words), e.g. `["100 m vs kilometres", "light vs electricity"]`.
- **1-mark terms:** a **first-letters** clue instead of a keyword, e.g. "P\_\_\_\_ S\_\_\_\_\_ U\_\_\_".
- Drafted from the marking points by a script; **Abhi approves each module's list before it goes live** (table: ID, question, points, nudge, keywords). The check fails if a nudge contains answer key terms or there are more keywords than points.

## 4. What learners see

### 4.0 Accounts and enrolment
- **Sign up** form (one screen): **first name**, **last name**, **group** (NA / NB / NC, required), **college email** (must end in `@wicklowvec.ie`, enforced in the database, not just the form), password. Then the modules to join, **pre-ticked from the group**, which the learner can change:
  - NB (L5 Computer Science) → Computer Systems Hardware
  - NC (L6 Computer Networks) → Network Infrastructure + IT Administration
  - NA (L5 Computer Software Development) → none pre-ticked (no NA module on the site yet)
- Each module request is **Pending** until Abhi approves it. A learner can join more modules later ("Join another module").
- **Forgot password:** like Study IELTS, the learner asks, and Abhi sets a new password from the admin page (no email needed).

### 4.1 Lesson practice (after each lesson)
- Bank sections = lessons. Each lesson card has **Part A · Short questions** (in class right after the lesson, about 20–25 min) and **Part B · Structured questions** (at home). ★ past-paper questions first. All lessons are open from the start.

**One question, step by step:**
1. **Read and type.** Question, marks ("2 marks = 2 clear points"), text box, optional timer (about 1 min per mark; 60 s for 1-mark terms).
2. **Hints (optional):** work from the start. Under the button: *"Try first. Hints are fine in practice; your result will show you used one."* Order: **nudge → keyword 1 → keyword 2…** (first letters for 1-mark terms). Each click: a **fixed 5-second pause** with *"Picture the slide or clip where you saw this."*, then the hint. One hint at a time, only for the question on screen, no "show all".
3. **"I'm stuck, show me"** always available: goes straight to marking; result shows "Shown answer".
4. **"I'm done"** locks the answer.
5. **Mark it yourself, step 1:** marking points as tick-boxes with their marks; the site lightly highlights matching words from the answer ("we spotted: *fibre*, *100 m*"), **the learner decides** each tick. "1 point = 1 mark; vague answers don't earn it."
6. **Step 2:** model answer + "Also accept"; ticks can be changed once.
7. **Result:** "2 / 2, no hints", "1 / 2 with 1 hint" or "Shown answer". Saved to their account.

**One-time practice:** each question is answered once per round; nothing is scheduled for later. **Reset this part** starts a new round; the previous rounds are kept, and the card shows the best one ("Best: 14/16 · Last: 11/16, 3 hints").

### 4.2 Practice paper (real exam conditions)
- Built from the bank in each module's real format, weighted to ★ past-paper questions. Read CSH and NI formats from their past papers and confirm with Abhi. IT Admin: Section A 10 × 2 marks, Section B 2 × 10 (a 4, b 3, c 3), 2 hours; plus a "half paper" (1 hour).
- **No hints.** One timer; answers autosave to the account. At the end, the learner self-marks with the same two steps and sees total, % and band (IT Admin: Distinction 80%+, Merit 65–79%, Pass 50–64%; take CSH and NI bands from their papers).
- Abhi sees every submitted paper on the admin page.

### 4.3 Mixed practice
- "Mixed: all lessons": Part A questions from every lesson not yet answered this round.

### 4.4 NI number drills (no bank needed; generated in code)
- Binary ↔ decimal, binary addition, IP class / private or public / network address, subnetting (hosts per subnet, mask ↔ CIDR).
- **Worked example → faded (last step blank, then last two) → on your own**; always starts with the 128 64 32 16 8 4 2 1 table. Unit-test every generator. Add NI lesson practice when its bank exists.

### 4.5 Navigation: keep it simple (Abhi's rule)
```
Sign in → My modules (approved modules as cards; pending ones greyed "Waiting for approval"; "Join another module")
            └─ Module page
                 ├─ Lesson cards 1–6: [Part A] [Part B], progress, Reset ──tap──> question 1
                 ├─ Mixed: all lessons
                 ├─ Practice paper → Full / Half
                 └─ (NI) Number drills
```
- A learner with one module goes **straight to its module page** after signing in. Any practice starts **within 2 taps** of the module page.
- One question per screen; one main button at a time (*I'm done* → *Next question*); hints and "I'm stuck" smaller underneath. Always visible: "Question 4 of 16", back to lessons, module name. No menus, sidebars or tabs beyond this. Big tap targets (48 px+). Plain labels.
- Closing the tab resumes at the same question. End of a part: one summary (score, hints, "Shown answer" list with links to model answers) + *Back to lessons* / *Reset and try again*.
- Deep links for Teams: e.g. `/#/csh/lesson/3/A`.

## 5. Learner data and privacy (for KWETB's DPO)

**Stored (Supabase, EU region):** first name, last name, group (NA/NB/NC), college email, which modules they joined and their status, practice results (question ID, typed answer, ticks, score, hints used, date), practice papers. **Not stored:** student number, phone, date of birth, anything else. No analytics, no third-party trackers.

- **Who sees it:** each learner sees only their own data; Abhi (admin) sees all. Enforced by row-level security on every table (copy the IELTS policies, adapted).
- **Admin** is set once in the database (as in `supabase/make-admin.sql`); no admin password in the repo.
- **Retention:** Abhi can delete a learner (and all their data) from the admin page; plan to delete all learner accounts at the end of the academic year. A short **privacy notice** page, linked from sign-up, says all this in plain English.
- **Deliverable:** a one-page summary for Abhi to send to KWETB's DPO before inviting learners (what, where, why, who can see it, how long, how to delete).

## 6. Admin page (Abhi)

- **Requests:** pending module requests (full name, group, email, module, date) with **Approve / Reject**, plus "Approve all" for a module **filtered by group** (e.g. all NC requests for IT Administration). Flag a request whose group doesn't usually take that module (e.g. NB asking for IT Administration) so Abhi checks it.
- **Learners per module:** table of approved learners, sortable and filterable by group and surname: Part A / Part B done per lesson, best scores, hints used, "Shown answer" count, last active.
- **Most-missed questions per lesson:** the questions with the lowest self-marked scores or most "Shown answer" results, so Abhi can go over them in the next class.
- **Practice papers:** list per module; open one to read the answers and the learner's ticks; Abhi can add a short comment the learner sees.
- **Password reset requests** (as in IELTS) and **Remove learner** (deletes their data).
- **Export** a module's progress as CSV.

## 7. Database (adapt from IELTS `supabase/migrations`)

- `profiles` (id, email, first_name, last_name, group_code `NA|NB|NC`, is_admin, created_at): created on sign-up from the form's metadata; a trigger **rejects emails not ending in `@wicklowvec.ie`** and a missing name or group, **except emails in an `admin_emails` allow-list** (Abhi gives his staff email during set-up; group not required for admins). Learners can correct their own name and group; only the admin changes `is_admin`.
- `enrolments` (user_id, module, status pending|approved|rejected, requested_at, decided_at): learners insert their own `pending` rows only; only the admin changes status.
- `attempts` (user_id, module, question_id, lesson, part, round, answer, ticks jsonb, score, max_score, hints_used, shown_answer, created_at).
- `papers` (id, user_id, module, kind full|half, answers jsonb, ticks jsonb, score, max_score, started_at, submitted_at, admin_comment).
- `password_reset_requests` and `admin_set_password()` copied from IELTS.
- **RLS:** a learner can read/write their own `attempts`/`papers` **only for modules where their enrolment is approved**; the admin can read everything. Anonymous visitors can read nothing. Grants as in IELTS `0002_grants.sql`.
- Abhi runs the SQL in the Supabase SQL editor; give him the files and exact steps.

## 8. Look and feel
- Each module keeps its deck colours (IT Admin navy/teal/coral; read CSH and NI from their projects). A clean BIFE home page. Free-licence photos/icons, credited.
- Accessibility: sans-serif, body 18 px+ on phones, high contrast, keyboard use, ✓/✗ as well as colour, reduced motion respected.

## 9. Phases (ordered by exam date)

| Phase | What | Target |
|---|---|---|
| 1 (pilot) | Repo, Supabase SQL, sign-up (college email), join modules, admin approvals + password resets, privacy page + DPO summary, **CSH lesson practice** (Abhi approves CSH hints first) | **Fri 11 Dec**. Show Abhi, get approval |
| 2 | CSH practice paper; **NI number drills**; admin "learners per module" + "most-missed" | **Sun 13 Dec** |
| 3 | **IT Admin** lesson practice (Abhi approves its hints) + practice paper; admin practice-paper view | **Tue 15 Dec** |
| 4 | Link in each Teams class; phone check; NI lesson practice if its bank exists | Wed 16 Dec |
| Later | Big-screen class tools, drag-and-label, OSI sort, server-room scenario | After 22 Dec |

## 10. Done means
- Content check passes (IDs unique and in the bank; every question has answer, points and approved hints).
- Playwright tests at 390 px and 1366 px: sign-up rejects non-college emails; a pending learner can't open a module; approval opens it; hints come in order with a 5 s pause, one at a time, no "show all"; "I'm stuck" goes to marking; "I'm done" locks the answer; reset starts a new round and keeps the best; a new learner reaches Lesson 3 question 1 within 2 taps of the module page.
- RLS tests: learner A can't read learner B's data; a learner can't approve themselves; anonymous gets nothing.
- Abhi has approved the pilot, the hint lists, and sent the DPO summary.
- Give Abhi a 3-sentence "how to sign up" post for each Teams class.
