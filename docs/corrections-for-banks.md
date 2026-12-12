# Mistakes found in the review of 12 December 2026

The website is already correct: it applies the fixes in `scripts/reviews/corrections.json` when it is built.
The module folders are read-only for this project, so the originals below still have the mistakes.

## 1. Question banks (fix in each `data_aligned.json` and booklet)

| Question | Mistake | Correction |
|---|---|---|
| IT Admin 3.B1(b) | "Multimode is enough for 400 m at 10 Gbps" | Only O.M.4 multimode reaches 400 m at 10 Gbps (O.M.3: 300 m). Otherwise single-mode. |
| IT Admin 5.A3 | Accepts "Backup to a RAID array" | R.A.I.D. inside the same server is not a backup (your own question 4.A11 says why). A separate device, such as a N.A.S., is. |
| NI 6.B1(b) | Tagged LO11 | It is about virtualisation: LO12. |
| CSH 6.A1 | Defragmenting given first as *hardware* maintenance, with no warning | Put cleaning dust and checking fans first; defragment mechanical disks only, never an S.S.D. |

## 2. Old marking schemes (the banks already have the right answer, except where section 1 says)

**Computer Systems Hardware 2025-26**
- A5: "Defrag" is software housekeeping for mechanical disks only (see above).
- A9: G.P.U. is *Graphics* Processing Unit, not "Graphical".
- B2(b): C.M.O.S. is a small memory chip kept alive by a battery, not a "firmware chip" (the firmware is in the flash/E.E.P.R.O.M. chip).
- B2(b): E.E.P.R.O.M. is *Electrically* Erasable, not "Electronically".
- The cover says 2 hours, and the 17 December slot is 11:00–13:00, but the module descriptor says **1.5 hours**. The site's timer uses 1.5 hours. (NI and IT Admin: 2 hours in the descriptor, paper and site.)

**Network Infrastructure 2025**
- A2: a logical topology is *how the data flows*, not "the topology that is created by software".
- A5: asks *why* the number of bits differs, but the answer only gives the numbers. Why: the 32-bit IPv4 addresses ran out.
- A6: O.S.I. is Open Systems *Interconnection*.
- A8: R.A.I.D. is redundancy, not a true backup.
- B1(a): "7 layers" is followed by the four T.C.P./I.P. layers; the seven O.S.I. layers are not listed.
- B3(a): D.N.S. is Domain Name *System*.

**IT Administration 2025**
- A3: "Cat 6 is superior" for speed is wrong: fibre is faster.
- A5: U.T.P. and plenum are not opposites. Plenum describes the fire-safe jacket, and plenum-rated U.T.P. exists. It is the standard P.V.C. jacket that gives off toxic fumes.
- B2(b): M.T.B.F. is the average time a system *works* between failures, not "the times that a system is unavailable".
- B2(c): "backup to RAID": as above, only if it is a separate device.
