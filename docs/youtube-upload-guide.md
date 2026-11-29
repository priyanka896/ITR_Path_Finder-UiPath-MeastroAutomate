# YouTube Upload Guide — ITR Pathfinder Demo

Ready-to-paste content for the Unlisted demo video that will be linked
from the forum submission.

---

## Steps

1. **youtube.com → sign in** with the account you want the submission linked to.
2. **Camera-plus icon (top right) → Upload video**.
3. Drag in the MP4. Fields fill while the upload runs.
4. **Details**: title, description, thumbnail (below).
5. **Video elements**: skip.
6. **Checks**: wait for "No issues found" on the copyright scan.
7. **Visibility**: select **Unlisted**.
8. Save.
9. Copy the shareable URL → paste into the forum Demo video field.
10. **Test in an incognito window.** Must play without login.

---

## Title

```
ITR Pathfinder — UiPath Maestro Automate Challenge Submission (Agents at Work)
```

---

## Description

```
ITR Pathfinder is a UiPath Maestro Automate workflow for Indian salaried taxpayers. It reads a Form 16 PDF, computes tax under both the Old and the New regimes for Assessment Year 2026-27, and emails a personalised recommendation with specific rupee savings. When the taxpayer's case doesn't fit the simple ITR-1 form, the flow routes to a specific-reason CA referral instead of producing a flawed recommendation.

Built as a submission to the Agents at Work · Maestro Automate Challenge (October-November 2026).

What the video covers:

00:00 Problem, canvas overview
00:45 Autonomous Agent extraction from Form 16 (28 fields)
01:45 Validator Script with provenance tagging
02:30 Supplements Quick Form and statutory deduction caps
03:20 Decisions and both-regime tax calculation
04:15 Email composition, delivery, and PII masking
05:30 The "knows when to refuse" moment — CA referral path
06:30 Resilience: retry edges, fallback terminals, Maestro Evaluations
08:00 Coding-agent collaboration
08:30 Node diversity and close

Built with:
- UiPath Maestro Automate
- UiPath Autopilot and the Kiro IDE for coding-agent collaboration
- UiPath Integration Service (Gmail connector)
- UiPath Action Center (Human Tasks / Quick Forms)
- UiPath GenAI Activities (Content Generation, Gemini)
- External review: Claude Code

Submitted to: UiPath Community Forum — Agents at Work: The Maestro Automate Challenge
Forum post: [paste the forum thread URL after you publish]
Repository: [paste your GitHub URL]

Numbers shown in the demo come from a real Form 16 layout. Taxpayer name and PAN are synthetic test data; no real PII is depicted.
```

**Timestamps note:** scrub through once after uploading. Adjust each number to the actual second where that scene starts in your 9-minute recording. First must be `00:00`, each chapter must be at least 10 seconds long, or YouTube won't activate the chapters bar.

---

## Tags

```
UiPath, Maestro Automate, Agents at Work, Maestro Automate Challenge, UiPath Autopilot, Kiro IDE, Form 16, ITR filing, tax automation, Indian tax, AY 2026-27, workflow automation, AI agents, Content Generation, human in the loop, Gmail integration, process automation
```

---

## Thumbnail

Pick one of YouTube's auto-generated options **if it shows the canvas**.
Otherwise upload a custom one: 1280×720 PNG, under 2 MB.

Suggested custom thumbnail: a split showing the blue savings email on the left and the red refusal email on the right — visually tells the "two paths" story in one image. Overlay the title "ITR Pathfinder" in large text.

---

## Visibility and advanced settings

- **Visibility**: Unlisted (not Private, not Public)
- **Comments**: Disable (Advanced settings → Comments and ratings → Hold all comments / Disable)
- **Age restriction**: No
- **Audience**: "No, it's not made for kids"
- **Captions**: let YouTube auto-generate (ready within ~2 hours)

---

## Post-upload checklist

- [ ] Unlisted URL opens in incognito without a login prompt
- [ ] Chapters bar visible in the player; all 10 markers jump correctly
- [ ] Audio audible without maxing system volume
- [ ] Description renders without raw markdown
- [ ] Thumbnail readable at YouTube's small card size
- [ ] URL pasted into `docs/forum-submission.md` under "Demo video of your workflow running"
- [ ] URL pasted into the GitHub `README.md` if the repo links out
