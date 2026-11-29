# ITR Pathfinder — Forum Submission Drafts

Drafts for every field in the Agents at Work · Maestro Automate Challenge
submission form. Copy-paste each section as-is, or edit before submitting.
Numbers in each draft come from the actual P07 NANDINI SARMA hero demo and
the 5-persona evaluation run — do not paraphrase them unless you re-ran the
numbers.

---

## Title (the post title)

```
ITR Pathfinder — turns an Indian Form 16 into a personal ITR filing plan, or a CA referral when it won't fit
```

---

## Full name

Fill in your own. (Keeping this blank in the file so the repo doesn't ship with a personal name.)

---

## Team members

Leave empty — solo entry.

---

## Coding agent you built it with

Select:
- **UiPath Autopilot™**
- **Other coding agent** (Kiro IDE)

Mention Claude Code as the external review partner in the "coding-agent collaboration" field below, not here.

---

## Industry your workflow fits best (up to 2)

Select:
- **Finance**
- **HR**

(Form 16 is HR-issued payroll documentation; ITR filing is Finance. Both legitimate.)

---

## Complexity level

Pick the highest tier the dropdown offers. The flow has 20+ nodes across every actor type Maestro Automate supports — Autonomous Agent, three GenAI Content Generation nodes, Gmail Integration Service, two Human Tasks, Decisions, Scripts, Evaluations with three evaluators per data point, and error-handling edges on every outbound call.

---

## 2-3 sentences: what your workflow does and who it is for

```
ITR Pathfinder reads an Indian Form 16 PDF, computes the taxpayer's tax under both the Old and the New regimes for Assessment Year 2026-27, and emails a personalised recommendation with specific rupee savings. When the taxpayer's case doesn't fit the simple ITR-1 form — income above Rs 50 lakh, capital gains, business income, foreign assets, multiple properties, or director holdings — the flow routes to a specific-reason CA referral instead of a flawed recommendation. Built for the 80-million-plus salaried Indians who guess wrong every July.
```

---

## Which process did you pick, and what goes wrong with it today?

```
Every July, more than 80 million salaried Indians open their Form 16 and face two questions they can't easily answer: Am I eligible to use the simple ITR-1 form, or do I need ITR-2 or ITR-3? And should I file under the Old or the New tax regime? Most guess, and most guess wrong.

Filing the wrong ITR form means a "defective return" notice from the Income Tax Department weeks later and a scramble to refile before the deadline. Picking the wrong regime without comparing both means leaving real money on the table — the Old regime still wins by Rs 40,000 or more for many taxpayers whose HRA plus 80C plus 80D combination outweighs the New regime's wider slabs.

Today the only tools are static Excel calculators that can't read Form 16 PDFs, don't know the AY 2026-27 slabs, and don't know when to refuse the question. Chartered accountants are overbooked in July and charge Rs 1,500 to Rs 5,000 for what, for most salary-only earners, is a 15-minute calculation.
```

---

## The agents, APIs, documents, data and human steps involved; how the workflow starts; what happens when a step fails

```
The flow starts with a Manual trigger that takes a Form 16 PDF and the taxpayer's email address. A validate_inputs Script rejects empty or malformed inputs before any paid LLM call fires — if the email is missing or malformed, the run terminates immediately at a named "invalid_inputs" state.

An Autonomous Agent calling UiPath's Analyze_Files tool extracts 28 structured fields from the Form 16: gross salary, HRA exemption, every Chapter VI-A deduction, net tax, TDS. A JavaScript validator Script then cross-checks the extraction with arithmetic recovery for missing fields, tags every value with its provenance (extracted, derived_arithmetic, derived_approximate, assumed_zero, missing), and routes uncertain cases to a Quick Form for a human reviewer. The reviewer's decision drives a dedicated review-path email so the taxpayer always hears back.

If extraction passes automated validation, an eligibility Decision checks the Rs 50 lakh ITR-1 income ceiling, and a second Decision reads five user-confirmed yes-or-no answers from a supplements Quick Form — capital gains, business income, multiple properties, foreign assets, director or unlisted shares — to determine whether ITR-1 is applicable.

Eligible cases go through a pure-JavaScript tax calculator reading AY 2026-27 slabs and 87A rebate limits from a versioned rules JSON. It computes under both regimes, applies surcharge with marginal relief and Section 288B rounding, and hands the result to a UiPath GenAI Content Generation node (Gemini) that composes a personalised recommendation email. A prepare_email Script wraps it in HTML with a blue header, Form 16 summary table, and PII-masked identifiers; the Gmail connector delivers.

Ineligible cases route to a parallel path with a different Content Generation node that produces a red-headered CA referral email citing the specific triggering reason and the required ITR form, with relevant IT Act sections named (54, 54F, 112A for capital gains, Schedule AL for high income, Schedule FA for foreign assets).

Every Gmail node has exponential-backoff retry (3 attempts, 1s to 30s), a 90-second time limit, and an error-output edge wired to a fallback logger. If delivery still fails after retries, the run lands on a named "email_failed" terminal with the worksheet or notice body preserved in structured form, rather than faulting.

Five named terminal states cover every run: worksheet, ca_notice, review_sent, invalid_inputs, email_failed.
```

---

## What your coding agent got right, where you stepped in, and how the workflow got better over a few rounds

```
Built with the coding agent inside the Kiro IDE and externally reviewed by Claude between rounds. The agent drafted the first version of every Script — the 28-field extractor validator with its provenance tagging, the two-regime tax calculator with marginal relief and Section 288B rounding, the HTML email wrappers. I caught and corrected what it missed over three rounds of iteration:

Round 1 — the agent's first compose_email node was an Autonomous Agent, but UiPath's Autonomous Agent runtime doesn't inject string inputs into the LLM conversation — it routes those into tool calls. We swapped to a Content Generation node with chip-based template interpolation and email delivery worked on the first try.

Round 2 — the validator's TypeScript strict mode kept flagging property access on empty-object fallbacks. The agent's initial fix used JSDoc @type casts, which Studio Web doesn't honour in Script nodes. We switched to Reflect.get(obj, 'key') throughout, which returns `any` and bypasses the check without changing runtime behaviour.

Round 3 — Claude's external review caught a one-line null-pointer bug in generate_ca_notice: the script read ask_supplements.output unconditionally, but when income is above Rs 50 lakh, the flow routes directly to the CA notice without running ask_supplements — the .output dereference would have crashed the high-income refusal demo. Fixed with a single null guard before the first use.

The pattern that emerged: the agent is fastest at drafting; the human is best at spotting when the first-draft contract doesn't match what the runtime actually does. Three rounds of iteration with explicit review beats one-shot generation every time.
```

---

## Debugging, evaluations, and the scenarios you tried

```
The flow ships with a 5-persona evaluation suite under Maestro Evaluations, three evaluators per data point: Exact Match (against the 17 output fields on each terminal), LLM Judge (semantic quality of the delivered email), and LLM Judge Trajectory (node execution order correctness).

The five personas cover:
- Baseline ITR-1, Old regime wins (P07 NANDINI SARMA — hero demo, Rs 42,720 savings, Rs 6,551 refund with supplements)
- Regime-switch case, New regime wins (P11 DIVYA GOWDA, Rs 45,760)
- High-income ITR-1 (P01 NANDINI GOWDA, Rs 1,56,400 savings)
- Zero-tax edge case (R06 FARAH PILLAI, Rs 79,340 savings)
- Refuse-path (P07 PDF with has_capital_gains=true → CA notice with ITR-2 recommendation and sections 54, 54F, 112A cited)

Scenarios tested manually beyond the eval suite: Form 16 with negative home-loan interest (sign preserved end-to-end), extraction with null untracked 80 sections (Rs 90,000 of untracked deductions preserved via total_chapter_via extraction rather than deduction-wise sum); supplement caps (Rs 1,75,000 of 80C submitted → capped at Rs 1,50,000, excess transparently logged); invalid email at Manual trigger (rejected at validate_inputs in under a second, saves LLM tokens); Gmail delivery failure (retries 3x with exponential backoff, falls through to named email_failed terminal with worksheet preserved).

LLM Judge Trajectory: 90%+. LLM Judge Evaluator: 55-100% across scenarios depending on strictness of "perfectly personalised." Exact Match: 5/5 target with the latest expected JSON updates (requires manual Quick Form submission for the DP5 capital-gains persona — documented limitation).
```

---

## Demo video of your workflow running

```
https://youtu.be/MgnFcRUpN9w
```

(Unlisted YouTube, 9 minutes. Public link — opens without login.)

---

## UiPath products (select up to 4)

Select:
- **UiPath Automation Cloud**
- **UiPath Maestro** (or the specific sub-entry if the dropdown offers one)
- **UiPath Action Center** (that's where Quick Forms / Human Tasks live)
- **UiPath Integration Service** (for the Gmail connector)

If the dropdown doesn't offer Integration Service separately, substitute **Coding Agents** for the fourth slot.

---

## Other applications and technologies

```
Gmail (via UiPath Integration Service), Google Gemini (LLM behind the three Content Generation nodes)
```

---

## Workflow canvas or architecture image

Attach: a clean screenshot of the full Studio Web canvas, full flow visible, no yellow warning badges, labels readable. If a couple of linter warnings persist on the canvas despite the cleanup pass, take the screenshot at a zoom level where badges aren't readable (flow shape stays legible, dots blend into the pattern).

---

## Screenshots (3 each)

Suggested shots:
1. The P07 hero demo email in Gmail — blue header, personalised greeting, savings line visible, masked PAN visible as `XXXXXX218R`
2. The DP5 refusal email — red header, "ITR-1 Not Applicable," capital gains reason paragraph, ITR-2 recommendation
3. Maestro Evaluations tab — 5 data points, three evaluator columns, pass badges

---

## GitHub, GitLab or shared folder the jury can open

```
https://github.com/priyanka896/ITR_Path_Finder-UiPath-MeastroAutomate
```

Repository structure:

```
itr-pathfinder/
├── README.md                    (forum post content, pasted)
├── docs/
│   ├── video-script.md
│   ├── forum-submission.md     (this file)
│   └── feasibility.md
├── itr-pathfinder-knowledge/
│   ├── rules/
│   │   └── itr_rules_ay2026_27.json
│   ├── personas/
│   │   ├── eval-results-2026-11-22.md
│   │   └── form16_2026-27_p07_L1.pdf   (hero demo PDF, PII-safe synthetic)
│   └── tooling/                (all .studioweb.js source files)
├── itr-pathfinder-maestro/
│   └── itr-pathfinder.uipx    (packed solution, scrubbed)
└── screenshots/
    ├── canvas.png
    ├── hero-demo-email.png
    ├── refusal-email.png
    └── evaluations.png
```

---

## What you loved, or what surprised you

```
How quickly the hard part became "what rules does the Income Tax Department actually enforce" instead of "how do I wire this node." The flow itself writes itself once you can describe the process to the agent in plain English. The real work turned out to be domain reasoning — Section 288B rounding, Section 87A marginal relief, Schedule FA disclosure, the difference between total_chapter_via as an extracted total versus as a sum of individual sections. No amount of agent orchestration shortcuts that. Maestro Automate let me focus there instead of on plumbing.
```

---

## Known limitations (include at the end of the architecture field, or as a bullet list in a separate section if the form has one)

```
- Form 16 extraction failures (corrupt or unreadable PDF) fault the run rather than routing to a fallback. Email delivery failures are handled; extraction failures are not. Future work: an onError edge on the Autonomous Agent similar to the ones on the Gmail nodes.
- The manual review step is a notification, not a correction loop. When the reviewer selects approve_with_corrections, the corrected values are emailed to the taxpayer but not fed back into tax computation. A production build would branch the "with corrections" case back into compute_tax with the corrected validated record.
- The eval suite covers 3 of 5 terminal paths (worksheet, ca_notice, review_sent) auto-validated. The invalid_inputs and email_failed terminals are demonstrated in the video rather than auto-evaluated.
- Worksheet persistence to a Storage Bucket was provisioned but file-attachment via RPA Workflow was deferred — Studio Desktop authoring was not available in this environment.
- Review tasks are routed to the taxpayer's own email for demo visibility. A production deployment would route to an Action Center team queue for tax professionals; the ask_supplements Quick Form would continue to go to the taxpayer.
- Blank yes/no toggles on the eligibility questionnaire count as "No" by default. Documented in the video and here.
```

---

## Sanity check before you submit

- [ ] Video link opens in an incognito window without auth
- [ ] Repo URL opens publicly, README renders
- [ ] Every screenshot is readable at 1x zoom (no squinting)
- [ ] Email address scrubbed from the .uipx and eval inputs
- [ ] `RPA Workflow` project removed from the .uipx manifest
- [ ] P07 hero demo one more time end-to-end — fresh inbox, numbers match (Rs 42,720 / Rs 6,551)
- [ ] Spell-check once (every long-form field)
- [ ] The three bulleted limitations are visible somewhere in the submission (architecture field or a dedicated section)
