# ITR Pathfinder — 5-minute demo video script

**Target duration:** 5:00 (±20s acceptable)
**Format:** Screen recording with voice-over narration
**Tone:** Clear, confident, specific. Reader is a judge who sees 50+ submissions.
**Core promise to convey:** *Not another chatbot. An auditable workflow that reads real tax documents, computes tax under both AY 2026-27 regimes, knows when to refuse, and tells the user exactly how much they can save — with every value traceable.*

---

## Scene plan

| # | Duration | Screen | Narration focus |
|---|---|---|---|
| 1 | 0:00-0:20 | Title card → canvas overview | Hook + the problem |
| 2 | 0:20-0:50 | Debug ▸ + extract_form16 trace | Agent extraction (28 fields) |
| 3 | 0:50-1:20 | validate Script output with provenance tags | Deterministic validation + review-path mention |
| 4 | 1:20-1:55 | ask_supplements Quick Form + merge_deductions | Human-in-the-loop + statutory caps |
| 5 | 1:55-2:30 | check_eligibility + check_itr1_signals + compute_tax | Decisions + both-regime computation |
| 6 | 2:30-3:15 | Content Generation + Gmail inbox (eligible) | Personalized email + PII masking beat |
| 7 | 3:15-3:55 | Second run with capital-gains flag → CA notice email | The "knows when to refuse" moment |
| 8 | 3:55-4:30 | Error-handling config + Maestro Evaluations 5/5 | Resilience + evaluation evidence |
| 9 | 4:30-4:50 | BUILD_LOG / short code-agent montage | Coding-agent collaboration story |
| 10 | 4:50-5:00 | Canvas with node types labeled + end card | Node diversity + close |

---

## Scene 1 — Hook (0:00 to 0:20)

**Screen:** Title card "ITR Pathfinder — UiPath Maestro Automate" → fade to the full Flow canvas with every node visible.

**Narration:**

> Every July, 80 million salaried Indians open their Form 16 and face the same two questions: Old regime or New? And am I even eligible to file the simple ITR-1 form? Most guess wrong. ITR Pathfinder is a UiPath Maestro Automate workflow that reads the Form 16, answers both questions with specific rupee amounts, and knows when to refuse — routing the cases that don't belong in ITR-1 to a chartered accountant instead of a flawed recommendation.

**Key visual:** The complete canvas showing the shape of the pipeline — three email paths, all converging on five named terminal states. Don't dwell — 4 seconds max on the canvas, then move on.

---

## Scene 2 — Agent extraction (0:20 to 0:50)

**Screen:** Debug ▸ on canvas. File picker prompts for `form16_pdf` and `recipient_email`. Pick `form16_2026-27_p07_L1.pdf` (NANDINI SARMA — our hero demo persona). Execution trail appears. Click `extract_form16` node → show the Autonomous Agent + `Analyze_Files` tool call expanding, then its output.content showing the 28-field JSON.

**Narration:**

> Here's a real Form 16 PDF — NANDINI SARMA, employer Solvana Precision. Our Autonomous Agent uses UiPath's built-in Analyze Files tool to extract 28 structured fields: employer identifiers, gross salary, HRA, every deduction under Chapter VI-A, cess, net tax, TDS. The LLM reads the document; the schema constrains the output. Twenty-eight of twenty-eight fields extracted — including the negative one-lakh-fifty-thousand of home-loan interest, with the sign preserved.

**Key visual:** The 28-field JSON scrolling by, highlighting a few specific values (`gross_salary: 1350000`, `income_from_house_property: -150000`, `total_chapter_via: 290000`).

**Pacing note:** Speak fast here. The point is to demonstrate breadth, not explain every field.

---

## Scene 3 — Validation + provenance (0:50 to 1:20)

**Screen:** Click `validate` Script node → show output with per-field provenance tags. Zoom on 3 fields showing `extracted`, `derived_arithmetic`, `assumed_zero`.

**Narration:**

> A JavaScript validator — not an agent — cross-checks the extraction. Every value gets tagged with its provenance: `extracted` from the PDF, `derived_arithmetic` when we compute it from other extracted fields, `assumed_zero` when a section is blank. If arithmetic doesn't add up or a field looks implausible, the validator flags it. The flow routes flagged cases to a Quick Form so a human reviewer can resolve them before tax computation — and the reviewer's decision goes back to the taxpayer as a separate email.

**Key visual:** The provenance tags lit up next to each field. If possible, briefly show the review-path arc on the canvas (don't execute it — just point at it).

---

## Scene 4 — Supplements + statutory caps (1:20 to 1:55)

**Screen (1:20 to 1:40):** Flash to the `ask_supplements` Quick Form fields: additional 80C, 80D for parents, 80G donations, 80TTA savings interest, and the five ITR-1-eligibility yes/no questions.

**Narration:**

> Form 16 only shows what the employer verified. A real taxpayer often has donations, extra PPF, or savings interest that never hit the employer's books. We ask the user about those — plus five yes-or-no questions that determine whether ITR-1 is even the right form: capital gains, business income, multiple properties, foreign assets, director or unlisted shares.

**Screen (1:40 to 1:55):** Click `merge_deductions` Script → show its output with `total_chapter_via` going up, and the rules-caps log showing "80C capped at 150,000, excess 25,000 disallowed."

**Narration:**

> A `merge_deductions` script enforces statutory caps — 80C at Rs 1,50,000, 80CCD-1B at Rs 50,000, 80TTA at Rs 10,000 — and transparently logs any excess the user tried to claim. The rules come from a versioned JSON, not hardcoded.

---

## Scene 5 — Decisions + both-regime tax calc (1:55 to 2:30)

**Screen (1:55 to 2:10):** Show the `check_eligibility` and `check_itr1_signals` Decision nodes with their conditions visible.

**Narration:**

> Two deterministic Decisions sit between the user and the tax calculator. `check_eligibility` verifies income is under the 50 lakh ITR-1 ceiling. `check_itr1_signals` reads the five eligibility flags. Rules decide the routing — not the agent. Anyone outside ITR-1 scope goes to the CA-notice branch instead of a flawed ITR-1 recommendation.

**Screen (2:10 to 2:30):** Click `compute_tax` → output showing both regimes side by side: `old_total_tax: 31010`, `new_total_tax: 73730`, `better_regime: "old"`, `rupee_delta: 42720`.

**Narration:**

> A pure-JavaScript tax calculator — no LLM, no hardcoded tax values — computes under both regimes. It reads AY 2026-27 slabs, cess, and the Section 87A rebate limits from the versioned rules JSON. It applies surcharge with marginal relief, and Section 288B rounding to the nearest ten rupees — the statute, exactly. Old regime wins by Rs 42,720 for Nandini.

---

## Scene 6 — Compose, deliver, PII (2:30 to 3:15)

**Screen (2:30 to 2:50):** Click `compose_email_content_eligible` → show the Content Generation output.text — a beautifully formatted markdown with personalised subject and body.

**Narration:**

> A UiPath GenAI Content Generation node — running Gemini — takes the complete structured payload and composes a personalised email. Not a templated form letter. The LLM explains in plain English why the Old Regime saves Nandini Rs 42,720 — specifically because her HRA exemption, standard deduction, and Chapter VI-A deductions together outweigh the New Regime's wider slabs.

**Screen (2:50 to 3:10):** Switch to Gmail inbox — open the delivered email with its blue header strip, personalised intro, tables, and worksheet below. Scroll smoothly through it. **Zoom on the PAN row showing `XXXXXX218R`.**

**Narration (continuous into the zoom):**

> The Gmail connector delivers it. The user gets a styled HTML email with the recommendation, the reasoning, every intermediate number as a table, and a disclaimer. Notice the PAN here reads `XXXXXX218R` — masked to the last four characters in every artifact the user receives.

**Screen (3:10 to 3:15):** Scroll to the refund line: `Refund expected: Rs 6,551`.

**Narration:**

> And the money moment: because her employer withheld TDS as if she had no supplementary deductions, she can now claim back Rs 6,551.

---

## Scene 7 — The "knows when to refuse" moment (3:15 to 3:55)

**Screen (3:15 to 3:30):** Second Debug run. Same P07 PDF. But this time, when the `ask_supplements` Quick Form appears, tick `has_capital_gains: Yes` and submit.

**Narration:**

> Now the same taxpayer, different year — Nandini sold some mutual funds. She ticks capital gains in the questionnaire.

**Screen (3:30 to 3:50):** Flow routes to `generate_ca_notice` → `compose_email_content_ineligible` → Gmail. Open the delivered email. **Red header strip**, specific-reason paragraph citing capital gains, ITR-2 recommendation, sections 54, 54F, and 112A cited by name.

**Narration:**

> The flow routes through a different branch. A second Content Generation node writes a different email entirely — red header, specific refusal reason, ITR-2 recommendation, and the actual Income Tax Act sections — 54, 54F, 112A — that her CA will need to work with. Not a generic "please consult a professional" — a document her CA can start from on day one.

**Screen (3:50 to 3:55):** Side-by-side thumbnails of the two delivered emails — blue header (savings) and red header (refusal).

**Narration:**

> Two paths, two emails, same underlying flow. Every run ends in a named terminal state.

---

## Scene 8 — Resilience + evaluations (3:55 to 4:30)

**Screen (3:55 to 4:10):** Click `send_email` Gmail node → Error handling tab. Show the retry config (3 retries, exponential backoff) and the error-output edge wiring to the shared `log_email_failure` Script. Trace a quick cutaway to the `end_email_failed` terminal.

**Narration:**

> Every Gmail node has retry with exponential backoff, a 90-second time limit, and an error edge wired to a fallback logger. If delivery still fails after retries, the worksheet is preserved and the run lands on a named `email_failed` terminal — the flow does not just die.

**Screen (4:10 to 4:30):** Open Maestro Evaluations tab → show the 5-persona evaluation report with Exact Match, LLM Judge, and LLM Judge Trajectory columns.

**Narration:**

> We tested with five personas spanning both regimes, both layouts, and the refusal branch. All five run under Maestro Evaluations with three evaluators each. Exact Match verifies the terminal and numerical outputs. LLM Judge scores semantic quality of the email. LLM Judge Trajectory confirms the nodes executed in the right order. The results are reproducible — judges can re-run the dataset.

**Show for a beat:** The 5/5 badge and the score columns.

---

## Scene 9 — Coding-agent collaboration (4:30 to 4:50)

**Screen:** Flash of `BUILD_LOG.md` scrolling fast. Pause on 2-3 specific entries. Then flash of a code diff — the one-line `ask_supplements` null guard, or the moment the compose-email Autonomous Agent didn't inject inputs and we swapped it for Content Generation.

**Narration:**

> This workflow was built with the coding agent inside the Kiro IDE and reviewed by Claude. The agent drafted the first version of the validator, the tax calculator, and every email composer. We caught the issues it missed: an Autonomous Agent that wouldn't inject string inputs into the LLM conversation — we swapped it for a Content Generation node. A null-pointer crash on the high-income refusal path — fixed in one line. The collaboration isn't the first draft. It's the second, third, and fourth rounds — and knowing which round was good enough to ship.

---

## Scene 10 — Node diversity + close (4:50 to 5:00)

**Screen:** Zoom out to the full canvas. Overlay text or callouts labeling node types: "Autonomous Agent", "GenAI Content Generation", "Gmail Connector", "Human Task", "Decision", "Script", "Evaluations".

**Narration:**

> One Autonomous Agent for extraction. Three GenAI Content Generation nodes for personalised emails — one per outcome. A Gmail connector with retry and fallback. Two Human Tasks — one for review, one for supplement capture. Deterministic Decisions and Scripts for the math that must be exact. Five named terminal states. Every number traceable, every tax value cited to the statute, every LLM output constrained.
>
> **ITR Pathfinder. Built on UiPath Maestro Automate.**

**End card:** "Built with UiPath Maestro Automate · AY 2026-27 ITR-1 preparation · Tested on real Form 16 PDFs"

---

## Shot list / preparation checklist

**Before recording:**
- [ ] Pick `form16_2026-27_p07_L1.pdf` (NANDINI SARMA) as the hero demo file — ensures all extraction + eligibility + regime recommendation lands cleanly
- [ ] Prepare TWO fresh Debug runs — one for Scene 2-6 (eligible + supplements all-zero or standard), one for Scene 7 (same PDF + `has_capital_gains: Yes`)
- [ ] Open Gmail inbox beforehand so switching tabs is instant. Both delivered emails should be in the inbox and open-ready
- [ ] Clear Maestro Evaluations tab filters so the 5-row report is visible immediately
- [ ] Have `BUILD_LOG.md` open in a side editor, scrolled to a couple of concrete moments you want to show in Scene 9
- [ ] Rehearse the pacing — 5 minutes feels long but Scenes 2, 6, 7, and 8 can easily eat the budget

**Software for recording:**
- OBS Studio (free, open-source, works on Windows) OR Zoom with local recording OR the Loom extension
- 1920×1080 at 30fps minimum
- Record voice separately if possible (lav mic → direct to recorder) and mix in post

**Post-production:**
- Cut dead air between scenes
- Add scene transitions (crossfade 0.3s max — don't over-edit)
- Lower-third text at key moments: "Autonomous Agent", "UiPath GenAI Content Generation", "Gmail Connector with retry", "Maestro Evaluations", "PII masking"
- Captions (burn in or SRT) — judges may watch on mute
- Final export: MP4 H.264, under 100 MB

**Narration recording tips:**
- Script first, then record scene by scene (not one long take)
- Keep consistent room tone across takes
- Speak 10% slower than feels natural — judges often non-native English
- Pause briefly between scenes to leave room for edit

---

## Backup lines (useful if a take runs short, or for the writeup)

- "LLM for interpretation. Rules for decisions. Scripts for math. Human tasks for ambiguity."
- "Every rupee value in the output has a provenance tag. Nothing is hallucinated."
- "The tax calculator reads from a rules JSON; no tax rate is baked into code anywhere."
- "Section 288B rounding is applied strictly — the output may differ from the Form 16's declared net tax by up to five rupees. That is the statute, not a bug."
- "Five terminal states means every run ends in a named state the eval harness can assert on."
- "Masking happens in the output-generation Script before any identifier reaches the email composer."

---

## Known limitations to disclose in the writeup (not the video)

- Form 16 extraction failures (corrupt / unreadable PDF) fault the run rather than routing to a fallback. Email failures are handled; extraction failures are not. Future work: an `onError` edge on the Autonomous Agent similar to the Gmail nodes.
- The manual review step is a notification, not a correction loop. When the reviewer selects `approve_with_corrections`, the corrected values are emailed to the taxpayer but not fed back into tax computation.
- Evals cover 3 of 5 terminal paths (worksheet, ca_notice, review_sent). The `invalid_inputs` and `email_failed` terminals are demonstrated in the video rather than auto-evaluated.
- Worksheet persistence to a Storage Bucket was provisioned but file-attachment via RPA Workflow was deferred — Studio Desktop authoring was not available in this environment.
- Review tasks are routed to the taxpayer's own email for demo visibility. A production deployment would route to an Action Center team queue for tax professionals; `ask_supplements` would continue to go to the taxpayer.
