# Feasibility gate — ITR Pathfinder

Nothing enters `design.md` that has not passed this gate. Every row is
`Confirmed` (with evidence), `Partial` (with limits), or `Unsupported`
(with a pre-decided fallback).

Legend:
- **Confirmed** — tested in this tenant or demonstrated in a doc from UiPath.
- **Partial** — works but with constraints that affect the design.
- **Unsupported** — not available on our tier; a fallback is specified.
- **Pending (CLI)** — I can test this autonomously; still to run.
- **Pending (UI)** — needs clicks in Studio Web; see "User action required."

## Part B — Platform capability spikes

### 1. Maestro Automate project (Flow) end-to-end hello-world

**Status: Confirmed** (runtime available; hello-world canvas opened)

**Evidence from CLI:**
- `uip maestro flow` is the command group for Flow projects (Maestro Automate),
  as distinct from `uip maestro bpmn` and `uip maestro case` (Orchestrate).

**Evidence from UI (2026-10-20):**
- Studio Web "Welcome to Maestro Automate" modal confirms the runtime exists
  on tenant `Priyanka896`. Caption: "Build and deploy short-running workflows
  and task automations including AI agents and APIs."
- Canvas shows `Solution 2 → Flow → new.flow` with a Manual trigger placed.
- Bottom-of-canvas runtime switcher is set to **Maestro Automate** (green).
- Extension availability line in-modal: "Available as an extension for VS
  Code, also published on the Open VSX Registry. Coming soon to UiPath Studio
  Desktop." — matches our Open VSX install.

---

### 2. User-facing form + flow trigger

**Status: Partial** (architecture pivot confirmed; Apps form details pending)

**Evidence from UI (2026-10-20):**
- The Change Trigger menu lists: Scheduled, Connector trigger, HTTP Webhook,
  Incoming call (PREVIEW), Conversation trigger (PREVIEW), Queue trigger.
- **No native "Form" trigger exists** on a Maestro Automate Flow.
- The left panel in Studio Web contains an **Apps** section. The intended
  pattern is: build the form in UiPath Apps and have it POST to the Flow via
  **HTTP Webhook** on submit.

**Architecture pivot:** R1 is still correct about user story and fields; the
form artifact lives in Apps and triggers the Flow via HTTP Webhook. This
needs to be pinned in `design.md` under the trigger section.

**User action required (UI):**
- Open **Apps** in the left panel and create a tiny two-field form (name +
  dropdown). Confirm these field types exist in Apps: text, number, date,
  dropdown/radio, currency, file upload, **conditional visibility** on fields
  based on another field's value.
- Confirm the file-upload field in Apps supports **multiple files per field**.
- Confirm Apps form submission can POST to a Flow's HTTP Webhook trigger
  with a defined JSON body shape (so the Flow receives
  `normalized_income_inputs`-shaped data).

**Fallback if Apps conditional visibility is unsupported:** build two Apps
forms (one per intake mode), each with its own HTTP Webhook URL to the same
Flow. R1 is adjusted at design time to show two entry URLs.

**Fallback if multi-file upload is unsupported in Apps:** cap at 4 employers
with 4 separate single-file upload fields (Employer 1–4 Form 16).

---

### 3. Document extraction (Form 16 PDF) with per-field confidence

**Status: Confirmed-pending-training** (correct path identified; model to train)

**Correction (2026-10-20):** Earlier note that extraction routes via `RPA
Workflow` was wrong. The native Flow node is **`Extract`** under
`Document processing` on the canvas. Extract is **not preview** and uses
a UiPath IXP model under the hood.

**Evidence from UiPath docs:**
- Extract node reference:
  https://docs.uipath.com/maestro/automation-cloud/latest/user-guide/node-extract
- Document processing overview:
  https://docs.uipath.com/maestro/automation-cloud/latest/user-guide/document-processing
- Returns `ExtractionResult.ResultsDocument.Fields[]`, each field carrying
  `FieldName`, `IsMissing`, and `Values[0].Value` + `Values[0].Confidence`
  + `Values[0].OcrConfidence` (both 0.0 to 1.0).
- Supports a dedicated error-handle edge → direct fit for R3.6 "unreadable
  document → human".
- Requires both **IXP** and **Document Understanding** services enabled on
  the tenant (Admin → Tenant → Services), even when only using IXP models.

**Community edition limits (per DU public endpoint docs):**
- 2 pages max per document (our Form 16 is 1 page)
- 4 MB max per document (our Form 16 is 2.5 KB)
- 50 requests/hour per account (plenty for 5-persona eval set)

**User action required (UI):**
1. In Admin → Tenant → Services, confirm both **IXP** and **Document
   Understanding** are enabled.
2. In IXP, create a custom extractor project targeted at Form 16.
3. Define the 22 fields (schema mirrors
   `itr-pathfinder-knowledge/tooling/extract_form_16.py` FIELDS list).
4. Upload the two synthetic Form 16 PDFs from
   `itr-pathfinder-knowledge/sample-docs/` and label all fields on both.
   Generate 2-3 more synthetic variants if the model wants a bigger
   training set (our generator parameterises everything).
5. Train, evaluate, deploy to the POC folder.
6. In the Flow canvas, add an **Extract** node from Document processing,
   select the deployed model, bind the document input from the webhook
   payload.
7. Script node downstream reads
   `$vars.<extractNode>.output.ExtractionResult.ResultsDocument.Fields`
   using the normalized-lookup pattern from the docs.

**Verifier (upgrade — not fallback):** the Python regex extractor we
already built becomes a downstream **verifier** Script node. For each IXP
field, re-match the regex against the raw PDF text; equal values boost
confidence, disagreements get flagged. This gives us the "LLM extracts,
rules verify" story that satisfies "every part pulling its weight."

**Fallback if IXP training is unworkable in the time budget:** wrap the
Python extractor as a `uip codedagent`, invoked from the Flow's Agent
node, and flag in the writeup as a Community-tier limitation. This is a
degradation, not a win path.

---

### 4. Agent node returning schema-validated structured JSON

**Status: Partial** (agent + tools surface confirmed; schema enforcement to verify)

**Evidence from CLI:**
- `uip codedagent` exists with `init / new / add / debug / eval / run /
  publish` and a `list-models` subcommand.
- `uip codedagent eval` runs an evaluation set against the agent — this is
  how R13's agent evaluation cases will execute.

**Evidence from UI (2026-10-20):**
- Add Node menu shows `Agent`, `Agent tools`, and a variant
  `Conversational agent`. Tools can be attached to agents, enabling
  tool-using patterns if needed (not required for Signals / Deduction Hints
  agents, which are structured-output only).

**User action required (UI):**
- Open the `Agent` node configuration. Confirm a structured-output schema
  field (JSON schema) exists and that outputs failing the schema surface as
  errors rather than being silently stringified.
- Record which LLM models the "list-models" surface shows (`uip codedagent
  list-models`) and the daily/monthly LLM-call quota for Community.

**Fallback if structured output is not enforced at the node:** wrap the
agent in a `Function` node that validates against a schema and loops with a
fix-prompt on failure, up to `R_AGENT` retries, then `error_logged`.

---

### 5. Code / script node

**Status: Partial** (two surfaces identified; shape to be opened)

**Evidence from UI (2026-10-20):**
- Add Node menu shows **`Function (PREVIEW)`** for inline custom code and
  **`API Workflow`** as a sub-flow invocation for externalised logic.
- `Function` being PREVIEW is a risk: feature could change before the
  2026-11-30 submission deadline.

**User action required (UI):**
- Add a `Function` node. Record: allowed language(s), available standard
  libraries, max execution time, whether network calls are allowed, whether
  side effects (file I/O, stdin) are blocked. Record the PREVIEW banner /
  known limitations shown in the configuration panel.
- Add an `API Workflow` node. Confirm it can host the AIS JSON parser and
  the tax calculator (both deterministic Python/TS).

**Fallback if `Function` is too restrictive, unstable, or disappears from
preview:** move the AIS parser and tax calculator into an API Workflow
project; the Flow invokes it via the `API Workflow` node. API Workflows are
first-class, not Preview.

---

### 6. Data entity for the rules table

**Status: Blocked** (DF enabled but setup in progress; pivoting to bucket fallback)

**Evidence from UI (2026-10-20):**
- Add Node menu shows a top-level **`Data`** node for Data Fabric read/write
  from inside a Flow.
- Connector list also includes **`UiPath Data Fabric`** — second path if
  needed.
- Tenant **Priyanka896** (ID `37298981-2e56-4e52-b0e4-4022d57eb70d`, EU
  region) has the `dataservice` entry **Enabled**, but the DF CLI returns
  "Data Fabric setup is still in progress. Please retry after a few minutes."
  This is a platform-side provisioning delay, not a tenant-admin action.

**Pivot in effect (fallback adopted):** persistence uses a **folder-scoped
Storage Bucket** in folder `POC` (`e311fd65-c8d9-4369-8a07-7e48a21e58c7`),
with one JSON file per run named `<run_id>.json`, alongside Form 16 PDFs in
the same bucket. R11 (audit trail) is satisfied — any durable per-run
record store qualifies; R11.1 does not mandate Data Fabric specifically.

**Follow-on (not blocking):** when DF setup completes, migrate the bucketed
JSON records into an `itr_runs` entity and update the `Data` node reads
accordingly. `itr_rules` will go into DF when available; until then it ships
as a versioned JSON file in the Maestro project loaded by a `Function` node
at run start.

**User action required (UI):**
- Monitor the DF CLI readiness check (Autopilot provided the exact command).
- Once DF responds successfully, migrate from bucket records to a DF entity
  in a separate task.

---

### 7. Human task with custom fields and timeout

**Status: Partial** (API confirmed; UI config pending)

**Evidence from CLI:**
- `uip tasks` manages Action Center tasks: `assign / complete / get / list /
  reassign / unassign / users`. Human nodes write to Action Center.

**User action required (UI):**
- Add a Human node to the canvas.
- Confirm the task form supports: showing the recommended form + reasons +
  summary table (for the approval screen), accepting approve/correct/reject
  actions, and editable fields for corrections.
- Confirm timeout and reminder behaviour: can the node resume after N hours
  with a reminder, and expire after a further M? Record the maximums.

**Fallback if long timeouts are not supported:** collapse R8.5 to a single
synchronous wait with one timeout and no reminder.

---

### 8. Email + Drive/Sheets connectors; idempotency

**Status: Partial** (availability broadly confirmed; idempotency to test)

**Evidence from UI (2026-10-20):**
- Connector list (connection triggers / nodes) includes:
  **Microsoft Outlook 365**, **Microsoft OneDrive & SharePoint**, **Microsoft
  Teams**, **Google Drive** (confirmed by user), **Slack**, **Zoom**,
  **Zoho Mail**, **Zendesk**, and many more. Gmail-specific needs
  confirmation; Outlook is the safe default.
- Our worksheet delivery can target: **Google Drive** (save file + share
  link) or **OneDrive/SharePoint**, with email via **Outlook 365**.

**User action required (UI):**
- From the connector list, add a Google Drive connection — go through the
  OAuth consent and confirm it binds to a Google account.
- Confirm an Outlook 365 or Gmail connector is available for sending the
  checklist/worksheet email.
- Test the idempotency pattern: send the same email twice with the same
  `run_id` tag — does the connector dedupe, or must we dedupe in-flow by
  reading `itr_runs.delivered_at` first?

**Fallback if no connector-level dedupe:** `itr_runs` row carries a
`delivered_at` timestamp; the delivery step reads it first and skips if
present. (R10.6 already requires this at the flow level.)

---

### 9. Per-node retry and error handling

**Status: Partial** (dedicated node type found; need to open it)

**Evidence from UI (2026-10-20):**
- Add Node menu shows a top-level **`Control`** node, which is the Maestro
  Automate way to express branches, loops, retries, and error paths without
  stuffing those settings into every node.
- A separate **`Wait for event`** node exists for signalling patterns.

**User action required (UI):**
- Open a `Control` node. Record what sub-types are available (if/else,
  switch, retry-with-backoff, try/catch, parallel, loop, etc.).
- On any functional node (Agent, Connector, RPA Workflow), confirm settings
  for per-node retry count, backoff, and an on-error edge.

**Fallback if `Control` is less expressive than expected:** wrap each risky
call in a `Function` or `API Workflow` with explicit try/retry logic and
backoff values pulled from a config entity.

---

### 10. Evaluations — datasets, evaluators, run

**Status: Partial** (surfaces visible in Studio Web; shape to be confirmed)

**Evidence from CLI:**
- `uip codedagent eval` runs an evaluation set against an agent (agent-level
  only).

**Evidence from UI (2026-10-20):**
- Four tabs visible at the bottom of the Flow canvas: **Executions**,
  **Datasets**, **Evaluators**, **Eval runs**. The flow-level eval surface
  exists; the shape of a dataset row and an evaluator still needs to be
  opened and recorded.

**User action required (UI):**
- Click **Datasets** tab; create a tiny two-row dataset and record its field
  shape (what represents an input row, how expected outputs are attached).
- Click **Evaluators** tab; record the evaluator types available (exact
  match, numeric tolerance, custom script, LLM-judge, etc.).
- Click **Eval runs** tab; run the small dataset once end-to-end and record
  how pass/fail is reported and exported.

**Fallback if flow-level dataset/evaluator shape doesn't fit our personas:**
build a script-driven harness in the knowledge repo that posts each persona
through the Flow's Form trigger via the published form URL and asserts on
the resulting `itr_runs` row.

---

### 11. Runtime limits — max run duration and max human-task wait

**Status: Pending (docs/UI)**

**User action required:**
- Look up Community-edition documentation or tenant admin pages for Maestro
  Automate max run duration and max human-task wait (idle time) before
  cancellation.
- This single result decides R8.5's shape.

**Fallback:** if the budget is tight, R8.5 collapses to a single synchronous
wait with one timeout and no reminder; set `T_APPROVAL` to a value that fits
inside the budget.

---

### 12. Cost — Community credit pool and daily LLM-call quota

**Status: Pending (UI)**

**User action required:**
- In tenant → Usage / Consumption page: record the Community monthly credit
  pool, the daily LLM-call quota (reported in some sources as 250–350
  calls/day), and the units consumed by: one agent call, one DU extraction,
  one connector call, one eval run.
- Compute the number of eval runs across 12 personas we can afford per day.

**Fallback:** stage evaluations — run the full 12-persona set once per
milestone end rather than on every change; run smaller focused evaluation
subsets during the day.

---

## Part C — Pre-decided fallbacks (summary)

Collecting fallbacks from the rows above for quick scanning:

| Capability | Fallback if Unsupported / Partial |
|---|---|
| Maestro Automate runtime selector | Post forum question; block design until answered |
| Multi-file upload in Form trigger | Up to 4 separate per-employer upload fields |
| Document Understanding with per-field confidence | Script-node PDF text parse + regex, more fields through human validation |
| Agent structured output enforcement | Schema validation in a wrapping script, retry on fail |
| Script node language/library limits | Externalise to `uip api-workflow` published API |
| Data Fabric entity for rules | Versioned `itr_rules.json` loaded at run start |
| Long human-task timeout | Single synchronous wait, no reminder (R8.5 fallback) |
| Connector-level idempotency | `itr_runs.delivered_at` dedupe field |
| Per-node retry/error branching | Try/retry script wrapper with backoff config |
| Flow-level evaluations | Script harness posts personas via Form URL, asserts on `itr_runs` |

## Part D — Design rules (binding on `design.md`)

1. `design.md` cites a row of this file (section number) for every platform
   decision.
2. Capability-to-requirement traceability table included in `design.md`
   showing which requirement depends on which feasibility row.
3. "Contest criteria mapping" section in `design.md` ties each judging
   criterion weighting (30 / 40 / 30) to a concrete design element and the
   log/evaluator that proves it.
4. Any change to the platform approach after design approval requires a dated
   entry in `docs/design-changes.md` with reason and compliance check.

## Stop conditions (pause and ask the user before proceeding)

- The contest runtime (Maestro Automate) is not what we're building in.
- A required capability is `Unsupported` with no acceptable fallback.
- A regulation clause conflicts with a requirement.
- Any `[VERIFY]` item in `requirements.md` cannot be resolved from an
  authoritative source and the forum thread has not responded within 72 hours.

## User action required — summary of UI spikes

Run these in Studio Web (`cloud.uipath.com/Priyanka896/Priyanka896/`) and
paste the result for each. The exact words to look for are given in the row.

1. Bottom-of-canvas dropdown next to the runtime selector — does it list
   "Maestro Automate"? (Row 1)
2. Create a Flow with a Form trigger. Which input field types are available?
   Can one upload field accept multiple files? (Row 2)
3. Add a Document Understanding node. Does the output include a `confidence`
   per field? (Row 3)
4. Add an Agent node. Can you define a JSON output schema, and what LLM
   models are listed? (Row 4)
5. Add a Script node. What language and standard libraries are available?
   (Row 5)
6. Open Data Fabric. Can you create an entity? Can a Flow read from it by a
   compound key? (Row 6)
7. Add a Human node. What timeout maximums are allowed? Can the form show
   custom fields and support approve/correct/reject actions? (Row 7)
8. Check connectors list. Gmail / Outlook / Google Drive / Google Sheets
   available? (Row 8)
9. On any node, open settings. Does it have retry count + backoff + error
   branch? (Row 9)
10. Open the "Evaluators" / "Eval runs" tab (bottom of the Studio Web view).
    Can it evaluate a whole Flow? (Row 10)
11. Tenant admin or docs — maximum run duration and maximum human-task wait
    for Maestro Automate on Community. (Row 11)
12. Tenant Usage/Consumption page — current monthly credit balance, daily
    LLM-call quota, per-call costs for DU / agent / connector / eval run.
    (Row 12)

Fill the rows above as you go. Paste back; I'll review and update statuses,
then — only then — write `design.md`.
