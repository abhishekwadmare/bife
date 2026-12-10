# BIFE Exam Practice website: data protection summary

**For:** Kildare and Wicklow ETB Data Protection Officer
**From:** Abhishek Wadmare, Computing Lecturer, Bray Institute of Further Education
**Date:** December 2026 · **Site:** https://abhishekwadmare.github.io/bife/

**What it is.** A small website where my QQI learners (groups NB and NC) practise typed answers to theory exam questions after each lesson, before their exams on 17, 18 and 22 December 2026. It replaces paper MCQ sheets and planned Forms quizzes.

**What personal data is stored.** First name, last name, group (NA/NB/NC), college email (@wicklowvec.ie only, enforced by the database), which modules they asked to join and whether I approved them, and their practice results (question ID, typed answer, the marking points they ticked, score, hints used, date). **Not stored:** student number, phone, date of birth, or anything else. No analytics, no advertising, no tracking cookies, no third-party fonts or scripts.

**Where.** Supabase (a managed PostgreSQL database), **EU region (Ireland/Frankfurt)**, free plan, in a project used only for this site. Passwords are stored hashed by Supabase; I cannot read them. The website itself is static pages on GitHub Pages; it holds no learner data.

**Why (purpose and basis).** To support teaching and assessment preparation for QQI modules 5N0548, 6N0733 and 6N0735: learners see their own progress, and I see which questions the class finds hard so I can revise them in class. Use is voluntary practice, not assessment.

**Who can see it.** Each learner sees only their own data. I (the one admin account) see all learners' data. This is enforced in the database by row-level security on every table, and was tested: one learner cannot read another's data, a learner cannot approve themselves, and anonymous visitors can read nothing. No one else has access.

**How long.** Until the end of the 2026-27 academic year, when all learner accounts and data are deleted. A learner can ask me at any time to delete their account; one click on the admin page deletes it and all their data.

**Transparency.** A plain-English privacy notice is linked from the sign-up form (https://abhishekwadmare.github.io/bife/#/privacy).

**Questions for you.** Is this set-up acceptable, and is there anything you would like me to change or add (for example wording in the privacy notice) before I invite learners?
