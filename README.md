# ITR Pathfinder

A UiPath Maestro Automate workflow for Indian salaried taxpayers. Reads a
Form 16 PDF, computes tax under both the Old and New regimes for Assessment
Year 2026-27, and emails a personalised recommendation with specific rupee
savings. When the taxpayer's case doesn't fit the simple ITR-1 form, routes
to a specific-reason CA referral instead of a flawed recommendation.

Submission to the [Agents at Work · Maestro Automate Challenge](https://forum.uipath.com)
(October–November 2026).

---

## Quick links

- **Demo video (unlisted YouTube, 9 min)**: https://youtu.be/MgnFcRUpN9w
- **Repository**: https://github.com/priyanka896/ITR_Path_Finder-UiPath-MeastroAutomate
- **Forum submission post**: *paste URL after publication*
- **Full package**: [`itr-pathfinder.uis`](./itr-pathfinder.uis) — import into Studio Web via `Solutions → Upload`
- **Build log**: [`BUILD_LOG.md`](./BUILD_LOG.md)
- **Technical deep-dive**: [`docs/technical-details.md`](./docs/technical-details.md)

---

## Architecture at a glance

```mermaid
flowchart TD
    MT([Manual trigger<br/>form16_pdf + recipient_email]) --> VI{{"validate_inputs<br/>(Script)"}}
    VI --> CIV{check_inputs_valid}
    CIV -->|invalid| EII([end_invalid_inputs])
    CIV -->|valid| EXT["extract_form16<br/>(Autonomous Agent<br/>+ Analyze_Files)"]
    EXT --> VAL{{"validate<br/>(Script with<br/>provenance tagging)"}}
    VAL --> CR{check_review}

    CR -->|needs review| RF[/review_form16<br/>Quick Form/]
    RF --> BRP{{build_review_email_payload}}
    BRP --> CRC["compose_review_email_content<br/>(Content Generation, Gemini)"]
    CRC --> PRE{{prepare_review_email}}
    PRE --> SER[(send_email_review<br/>Gmail)]
    SER -->|success| ERS([end_review_sent])
    SER -.->|error| LERF{{log_email_failure_review}}
    LERF --> EEFR([end_email_failed])

    CR -->|no review| CE{check_eligibility<br/>income ≤ 50L?}
    CE -->|> 50L| GCN{{"generate_ca_notice<br/>(Script)"}}
    CE -->|≤ 50L| AS[/ask_supplements<br/>Quick Form<br/>5 Y/N + 7 numeric/]
    AS --> MD{{"merge_deductions<br/>(statutory caps)"}}
    MD --> CIS{check_itr1_signals}
    CIS -->|any flag true| GCN
    CIS -->|clean| CT{{"compute_tax<br/>(Old vs New regime)"}}

    GCN --> BPI{{build_email_payload_ineligible}}
    BPI --> CECI["compose_email_content_ineligible<br/>(Content Generation, Gemini)"]
    CECI --> PEI{{prepare_email_ineligible}}
    PEI --> SEI[(send_email_ineligible<br/>Gmail)]
    SEI -->|success| ECN([end_ca_notice])
    SEI -.->|error| LEF

    CT --> GW{{"generate_worksheet<br/>(markdown + PII masking)"}}
    GW --> BPE{{build_email_payload_eligible}}
    BPE --> CECE["compose_email_content_eligible<br/>(Content Generation, Gemini)"]
    CECE --> PE{{prepare_email}}
    PE --> SE[(send_email<br/>Gmail)]
    SE -->|success| EW([end_worksheet])
    SE -.->|error| LEF{{log_email_failure}}
    LEF --> EEF([end_email_failed])

    classDef agent fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef script fill:#e0e7ff,stroke:#4f46e5,color:#1e1b4b
    classDef human fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef gmail fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef decision fill:#f3e8ff,stroke:#9333ea,color:#581c87
    classDef terminal fill:#f3f4f6,stroke:#6b7280,color:#1f2937

    class EXT agent
    class CRC,CECI,CECE agent
    class VI,VAL,BRP,PRE,BPI,PEI,BPE,PE,GW,GCN,MD,CT,LEF,LERF script
    class RF,AS human
    class SER,SEI,SE gmail
    class CIV,CR,CE,CIS decision
    class MT,EII,ERS,ECN,EW,EEF,EEFR terminal
```

**Legend**: 🟡 Autonomous Agent / GenAI · 🟣 Decision · 🔵 Script · 🟢 Human Task · 🔴 Gmail · ⚪ Trigger / Terminal · Dotted lines = error-output edges with retry fallback

---

## Repository layout

```
itr-pathfinder-repo/
├── itr-pathfinder.uis          The scrubbed, deployable Maestro solution package
├── BUILD_LOG.md                Chronological build journal with every design decision
├── README.md                   This file
├── docs/
│   ├── requirements.md         EARS requirements spec (14 requirements)
│   ├── video-script.md         5-minute demo narration script (also used for 9-min version)
│   ├── forum-submission.md     Drafts for every forum field, ready to paste
│   ├── youtube-upload-guide.md Upload steps, title, description, settings
│   ├── feasibility.md          Early-stage feasibility analysis
│   └── contest-checklist.md    Submission checklist
├── knowledge/
│   ├── rules/
│   │   └── itr_rules_ay2026_27.json    AY 2026-27 slabs, cess, surcharge, 87A
│   ├── tooling/                        Source of truth for every Script node
│   │   ├── *.studioweb.js              Studio Web Script node bodies
│   │   ├── form16_validator.js         Local Node.js test harness for validator
│   │   ├── tax_calculator.js           Local Node.js test harness for calculator
│   │   ├── test_*.js                   Test suites
│   │   ├── ask_supplements.schema.json Quick Form schema for the supplements step
│   │   └── content_generation_prompts.md  All three LLM prompts
│   └── personas/
│       ├── eval-results-2026-11-22.md  Evaluation run with 5 data points
│       └── persona-*.json              Persona definitions
├── data/
│   ├── form16_2026-27_p07_L1_hero_demo.pdf        Hero demo (NANDINI SARMA)
│   ├── form16_2026-27_p11_L2_regime_switch.pdf    New regime wins case
│   └── form16_2026-27_p01_L1_high_savings.pdf     Rs 1,56,400 savings case
└── screenshots/
    └── (added before submission — canvas, hero email, CA notice email, evals)
```

---

## Five named terminal states

Every run ends in exactly one of these:

| Terminal | Meaning |
|---|---|
| `worksheet` | ITR-1 eligible, happy path — recommendation email delivered |
| `ca_notice` | ITR-1 ineligible — specific-reason CA referral email delivered |
| `review_sent` | Manual reviewer acted on an uncertain extraction — outcome email delivered |
| `invalid_inputs` | Rejected at the input gate — no LLM call fired |
| `email_failed` | Gmail retries exhausted — worksheet/notice preserved in structured form |

---

## Running the demo

### Prerequisites
- UiPath Automation Cloud Community tenant (free)
- Gmail account + the UiPath Gmail Integration Service connection configured

### Steps
1. **Studio Web**: open your tenant, go to **Solutions → Upload**, pick
   [`itr-pathfinder.uis`](./itr-pathfinder.uis). Studio Web will import the
   solution into your personal workspace.
2. Open the **Flow** project (`form16-intake.flow`).
3. In the Manual trigger, set:
   - `recipient_email` = any address you can read email on (replace the
     `demo@example.com` placeholder)
   - `form16_pdf` = upload any Form 16 PDF from [`/data/`](./data/) in this
     repo, or your own
4. Hit **Debug ▶**. The run will:
   - Validate the inputs
   - Call the Autonomous Agent to extract 28 fields from the PDF
   - Validate the extraction, flag anything uncertain for review
   - Route via the eligibility Decision
   - Pause at `ask_supplements` for you to answer the supplement questions
     (leave all zeros / No to run the simple happy path)
   - Compute tax under both regimes
   - Compose and deliver the recommendation email via Gmail

Expect the email in your inbox within ~15 seconds of submitting the Quick Form.

### Running the "knows when to refuse" demo
Same flow, but at the `ask_supplements` Quick Form, tick
`has_capital_gains = Yes`. The flow routes to `generate_ca_notice` and
delivers a red-headered ITR-2 referral email instead.

---

## Judging criteria alignment

| Criterion | How this submission addresses it |
|---|---|
| **Innovation (30%)** | Automated ITR form selection + Old/New regime optimiser + specific-reason CA referral in one flow. Solves a pain point faced by 80M+ salaried Indians every July. |
| **Build quality (40%)** | Five named terminal states, three email delivery paths, retry + fallback on every Gmail node, 5-persona evaluation suite with three evaluators (Exact Match + two LLM Judges). Every rupee value in generated artifacts is tagged with provenance. |
| **Real-world relevance (30%)** | Hero demo surfaces Rs 42,720 in regime-switch savings and Rs 6,551 refund on a real Form 16 layout. Addresses defective-return risk from wrong ITR form choice. Per-run cost model matches UiPath Maestro Automate positioning. |

---

## Known limitations (disclosed in the submission writeup)

- **Form 16 extraction failures** fault the run rather than routing to a
  fallback. Email delivery failures are handled; extraction failures are not.
  Future work: `onError` edge on the Autonomous Agent similar to the Gmail
  nodes.
- **Manual review** is currently a notification, not a correction loop.
  `approve_with_corrections` emails the corrected values but doesn't feed
  them back into `compute_tax`.
- **Evals cover 3 of 5 terminal paths** auto-validated (worksheet, ca_notice,
  review_sent). The `invalid_inputs` and `email_failed` terminals are
  demonstrated in the video.
- **Worksheet persistence** to a Storage Bucket was provisioned but
  file-attachment via RPA Workflow was deferred — Studio Desktop authoring
  was not available in this environment.
- **Review tasks** route to the taxpayer's own email for demo visibility.
  Production would route to an Action Center team queue for tax
  professionals; `ask_supplements` would continue to go to the taxpayer.
- **Blank yes/no toggles** on the eligibility questionnaire count as "No"
  by default.

---

## Built with

- UiPath Maestro Automate
- UiPath Autopilot + Kiro IDE (coding-agent collaboration)
- UiPath Integration Service (Gmail connector)
- UiPath Action Center (Human Tasks / Quick Forms)
- UiPath GenAI Content Generation (Gemini)
- External review: Claude Code

---

## PII handling

Employee PAN, employer PAN, and employer TAN are masked to their last four
characters (e.g. `XXXXXX218R`) in every artifact the taxpayer and
downstream LLM composer see — the markdown worksheet, the CA notice, the
review email. Raw identifiers remain in the extraction Agent's output and
the validator's output (visible in the Automation Cloud execution trace,
not in any delivered artifact). The taxpayer's name is retained unmasked
for personalised salutation.

The deployable `.uis` in this repo has been scrubbed of personal email
addresses and Studio Web userProfile state. The `recipient_email` in the
eval set defaults to `demo@example.com` — replace with your own test
address before running evaluations.

---

## License

Released for review as part of the UiPath Agents at Work · Maestro Automate
Challenge. See the forum submission for reuse terms.
