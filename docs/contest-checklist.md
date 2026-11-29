# Contest compliance checklist — Maestro Automate Challenge

Source: `UiPath_Contest_Regulation_Agents_at_Work_Maestro_Automate_Challenge.pdf`
(regulation version V.2026.02.12) and the forum challenge thread.

This file is governance: every requirement and design decision is traced here.
Content paraphrased from the regulation. Where exact wording matters, the
regulation PDF is the source of truth.

## 1. Dates and deadlines

| Date | Event |
|---|---|
| 2026-10-12 | Registration opens for demo submissions |
| 2026-11-30 | Submission deadline |
| 2026-12-01 | Jury evaluation period begins |
| 2026-12-15 | Winners announced |

Today is 2026-10-20. **41 days to the deadline; targeting self-imposed Nov 10 submission with 20 days of buffer.**

## 2. Eligibility (section 3)

**Eligible:** Individuals at or above the age of majority in their place of
residence.

**Not eligible:**
- Employees/affiliates/subsidiaries of UiPath or Promotion Entities.
- Any person whose participation would create a conflict of interest.
- Residents or domiciliaries of countries where applicable US / EU / UN
  sanctions apply, including (but not limited to) Brazil, Quebec, Cuba, Sudan,
  Iran, North Korea, Syria.

**Our status:** India-resident individual, not a UiPath employee. `compliant`.

## 3. Project type and runtime

- **Required product:** Build as a **Maestro Automate project** — a workflow
  that combines AI agents, APIs, data, documents, and humans in the loop,
  running start to finish.
- **Trigger:** Must start the way the real process kicks off: event, schedule,
  form, manual, or conversational/voice agent.
- **Must include:** AI agent reasoning + deterministic logic + application
  integrations + document extraction/validation inline + a data entity + a
  human-approval moment. UiPath and third-party components can be combined.

**Our status:** Form trigger, Signals + Deduction Hints agents, deterministic
rules + tax calculator, email + Drive connectors, Document Understanding on
Form 16 and bank certificate, Data Fabric `itr_rules` entity, human approval.
`compliant` pending feasibility confirmation that each node is reachable on
Community (see `feasibility.md`).

## 4. Build process requirements

- **Built with a coding agent.** Show the collaboration: what the agent got
  right, where you intervened, how it improved over rounds. The regulation
  calls out: Claude Code, Codex, Cursor, Copilot, Autopilot. Kiro is a VS Code
  fork and is officially supported by `uip skills install`, so it counts.
- **Debugged and evaluated.** Evaluations across different scenarios covering
  agentic reasoning and deterministic logic.
- **Resilient.** Failed steps retry or escalate; no silent stops.

**Our evidence:** `BUILD_LOG.md` captures each round of coding-agent
collaboration. Requirement 12 defines the 12-persona evaluation set.
Requirement 11 enumerates the five terminal states. `compliant`.

## 5. Required submission contents (section 4.5)

- Posted on the UiPath Forum under submission type "The Maestro Automate
  Challenge." Only forum submissions are considered.
- All required information in the submission form.
- All linked files and materials downloadable by reviewers without
  authentication.
- Narrated video demo:
  - Maximum **7 minutes**
  - FaceCam screen recording
  - Clearly explains the problem, features and functionality
  - No third-party trademarks or copyrighted music/material without permission

**Our deliverables plan:** forum post + working Maestro project + 7-minute
FaceCam demo video + writeup covering problem/architecture/limitations +
`BUILD_LOG.md` + persona evaluation results + architecture diagram + honest
limitations note. All stored in `itr-pathfinder-maestro`. See R13.5 for the
pre-submission dry-run.

## 6. Submission content and licensing (sections 4.2–4.6, 10)

- Submission must be the submitter's original work, solely owned by them, with
  no third-party rights entangled.
- May use third-party technical assistance only if the Submission remains the
  submitter's own creative work.
- May use open-source components **if** they comply with the OSS license **and**
  the Submission builds on and enhances the component.
- **GPL and other viral/copyleft licenses are forbidden** — nothing that could
  require public release of the Submission or constrain commercial use of
  derivative works.
- Submission must not derive from any application that received UiPath funding,
  contracts, or commercial licensing before the end of the submission period.

**Our stance:** personal project; dependencies limited to MIT/Apache/BSD/ISC
licensed packages. `uip` CLI, Maestro extension, UiPath Resources are OK since
they are UiPath-provided tools, not viral OSS being bundled into the
Submission.

**Action:** before publishing, scan dependencies and record licenses in
`itr-pathfinder-maestro/LICENSES.md`.

## 7. Judging criteria (section 5.2)

| Weight | Criterion | How we win it |
|---|---|---|
| 30% | Innovation & idea — original, changes how someone else tackles a similar process | Deliberate "agents interpret, rules decide" split; versioned rules table; honest "filing-ready not filer" scope; AIS parsed deterministically from JSON |
| 40% | Build quality & completeness — works end to end, every part pulls weight | Every actor type visibly used: Form trigger, Document Understanding, two agents with different jobs, deterministic rules + calculator, Data Fabric entity, three human-task moments, Email + Drive connectors; 12-persona evaluation set; five named terminal states |
| 30% | Real-world relevance — practical, scalable, valuable in a business today | Millions of first-time Indian filers per year; measurable outcome (right form, right regime, rupee difference); synthetic data respects real PII constraints |

**Judges may evaluate on text/video/images alone** — they are not required to
run the project. The demo video and writeup must stand on their own.

## 8. IP, confidentiality, publicity (sections 10, 11, 12)

- Submitter represents they own the IP in the Submission and it does not
  infringe third-party rights.
- Submitter may use UiPath Resources during the contest under a limited,
  royalty-free, non-exclusive license.
- **Submitter grants UiPath an exclusive, worldwide, transferable license over
  the Submission and feedback** for all modalities of exploitation (10.3).
- Submission is "exclusively vested in UiPath and/or automatically assigned to
  UiPath as of the date of its creation" (10.5).
- Submitter may not publish the Submission outside the UiPath Connect
  Marketplace without UiPath's prior approval (10.1).
- Submitter will not use UiPath Confidential Information to build competing
  products (11.1); confidentiality obligations survive 3 years, perpetually
  for trade secrets.
- UiPath may use the submitter's name, voice, photograph, hometown and country
  for promotion only with explicit consent (12.1).

**Our mitigation:** rule values, personas, synthetic documents, and tax
research live in the separate `itr-pathfinder-knowledge` repo and stay the
submitter's. Only the Submission artifact goes into
`itr-pathfinder-maestro`.

## 9. Disqualification triggers (sections 4.6, 13)

- Submission that infringes third-party IP or breaches these rules.
- Incomplete submission (missing required info or inaccessible files).
- Submission from a sanctioned or ineligible region.
- Fraudulent entry, tampering with the entry process, or violation of law.
- Receiving/granting anything of value to influence judging (anti-bribery
  clause 13.8).
- Public-sector employees or UiPath customer representatives who have not
  obtained required internal approvals before participating.

## 10. Requirements traceability — regulation compliance tags

| Req | Compliance tag | Note |
|---|---|---|
| R1  Intake & mode selection | `compliant` | Form trigger is an explicitly allowed trigger (section 4.1). Two intake modes directly serve the "right way in" criterion. |
| R2  Normalized inputs & provenance | `compliant` | Deterministic reality checks are a form of "every part pulls its weight"; provenance tags support the audit story for judges. |
| R3  Document extraction (Document mode) | `compliant` | Inline document extraction/validation is called out in the required actor list. |
| R4  Cross-document validation (Document mode) | `compliant` | Supports "every part pulls its weight." |
| R5  Signals agent | `compliant` | AI agent reasoning is a required actor. |
| R6  Rules & routing | `compliant` | Deterministic logic is a required actor; manual-mode confidence cap is honest about limits. |
| R7  ITR-1 computation | `compliant` | Deterministic logic. |
| R8  Deduction hints agent | `compliant` | Second AI agent; strengthens "every part" claim. |
| R9  Human approval | `compliant` | Human-in-the-loop is a required actor. R9.6 fallback addresses runtime limits (see feasibility.md). |
| R10 Worksheet output | `compliant` | Email + Drive connectors are application integrations. Provenance disclosure strengthens the honesty of the submission. |
| R11 Audit trail | `compliant` | Supports judges' ability to inspect without running. |
| R12 Reliability | `compliant` | "Built for the real world" criterion directly matches. |
| R13 Evaluation (14 personas) | `compliant` | "Tested before it ships" criterion directly matches; two new manual-mode personas strengthen coverage. |
| R14 Contest compliance | `compliant` | This document. |

No requirement is currently tagged `needs change` or `unclear`. Items marked
`[VERIFY]` in `requirements.md` are platform/tax verifications, not
compliance issues.

## 11. Open questions to post in the challenge forum thread

Post these on day one so answers return before week 4:

1. For Community-edition users, which runtime option (Maestro Automate vs
   Maestro Orchestrate) does the challenge require, and how is it selected in
   Studio Web where only "Maestro Orchestrate" appears in the runtime
   dropdown?
2. What is the maximum run duration and maximum human-task wait on Maestro
   Automate for Community users? This drives whether R8.5's approval timeout
   stays as-is or collapses to a single synchronous wait.
3. How are flow-level (not agent-level) evaluations defined and run in Maestro
   Automate — via Studio Web evaluators or via the CLI? The CLI exposes
   `uip codedagent eval` (agent-level); the flow-level surface needs
   confirmation.
4. For Community users, what is the credit/quota consumption per
   evaluation run across the 12 personas, and how do we batch to stay inside
   the monthly pool?
5. Is Kiro (VS Code fork, officially supported for `uip skills install`)
   acceptable as the coding agent for the "built with your coding agent"
   requirement, alongside the named ones (Claude Code, Codex, Cursor,
   Copilot, Autopilot)?

Record thread URLs for each question against the row once posted.

## 12. Submission form dry-run (R13.5)

To be captured here closer to submission. Placeholder for:

- Forum submission type confirmed: "The Maestro Automate Challenge"
- Fields in the submission form (list captured from the form on the day)
- Video URL (public, downloadable)
- Writeup markdown and PDF
- Architecture diagram
- Build log link
- Evaluation results summary
- Repo link (if required)
- Checklist that every file link opens without authentication
