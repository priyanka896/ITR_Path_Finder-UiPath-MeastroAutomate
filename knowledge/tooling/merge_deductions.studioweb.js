// @ts-nocheck
// ============================================================================
// ITR Pathfinder — merge_deductions (AY 2026-27)
// ============================================================================
// Preserves Form 16's total_chapter_via (including untracked 80 sections like
// 80E, 80G beyond donations) as the authoritative base, then ADDS accepted
// user-supplied supplements on top.
//
// All statutory caps are INLINED from itr_rules_ay2026_27.json — NO hardcoded
// values in flow logic. If rules change, update the RULES block here (same
// pattern as tax_calculator.studioweb.js).
//
// R2.2 compliance: supplements submitted by the user are tagged
// provenance="user_entered" in the returned per-field detail so downstream
// (worksheet, email) can surface the source transparently.
// ============================================================================

const RULES_DEDUCTION_CAPS = {
  "ay": "2026-27",
  "source": "itr-pathfinder-knowledge/rules/itr_rules_ay2026_27.json / deduction_caps_old_regime",
  "80C_combined": 150000,
  "80CCD_1B_additional": 50000,
  "80TTA_cap": 10000,
  "80D_parents_below_60": 25000,
  "80D_parents_60_plus": 50000
};

const v = $vars.validate.output.validated;
const supp = $vars.ask_supplements.output;

function readVal(field) {
  return (field && field.value !== null && field.value !== undefined) ? field.value : 0;
}

const original_80c = readVal(v.deduction_80c);
const original_80ccd1b = readVal(v.deduction_80ccd1b);
const original_chapter_via = readVal(v.total_chapter_via);

const supp_80c = Number(supp.additional_80c) || 0;
const supp_80d_parents = Number(supp.additional_80d_parents) || 0;
const supp_80d_parents_senior = supp.additional_80d_parents_senior === true;
const supp_80ccd1b = Number(supp.additional_80ccd1b) || 0;
const donation_80g = Number(supp.donation_80g) || 0;
const savings_80tta = Number(supp.savings_interest_80tta) || 0;
const other_amount = Number(supp.other_amount) || 0;
const other_description = supp.other_description || "";

// Headroom per section
const headroom_80c = Math.max(0, RULES_DEDUCTION_CAPS["80C_combined"] - original_80c);
const headroom_80ccd1b = Math.max(0, RULES_DEDUCTION_CAPS["80CCD_1B_additional"] - original_80ccd1b);
const cap_80d_parents = supp_80d_parents_senior
  ? RULES_DEDUCTION_CAPS["80D_parents_60_plus"]
  : RULES_DEDUCTION_CAPS["80D_parents_below_60"];

// Accepted amounts after applying caps
const accepted_80c = Math.min(supp_80c, headroom_80c);
const accepted_80d_parents = Math.min(supp_80d_parents, cap_80d_parents);
const accepted_80ccd1b = Math.min(supp_80ccd1b, headroom_80ccd1b);
const accepted_80g = donation_80g; // per-donor variability — user must verify with CA
const accepted_80tta = Math.min(savings_80tta, RULES_DEDUCTION_CAPS["80TTA_cap"]);
const accepted_other = other_amount; // user's responsibility to verify

const supplement_total =
  accepted_80c +
  accepted_80d_parents +
  accepted_80ccd1b +
  accepted_80g +
  accepted_80tta +
  accepted_other;

const merged_chapter_via = original_chapter_via + supplement_total;

// Warnings for disallowed amounts
const warnings = [];
if (supp_80c > accepted_80c) warnings.push("80C over cap: Rs " + (supp_80c - accepted_80c) + " disallowed (combined 80C limit Rs " + RULES_DEDUCTION_CAPS["80C_combined"] + ")");
if (supp_80d_parents > accepted_80d_parents) warnings.push("80D parents over cap: Rs " + (supp_80d_parents - accepted_80d_parents) + " disallowed (cap Rs " + cap_80d_parents + " for parents " + (supp_80d_parents_senior ? "60+" : "below 60") + ")");
if (supp_80ccd1b > accepted_80ccd1b) warnings.push("80CCD(1B) over cap: Rs " + (supp_80ccd1b - accepted_80ccd1b) + " disallowed (Rs " + RULES_DEDUCTION_CAPS["80CCD_1B_additional"] + " limit)");
if (savings_80tta > accepted_80tta) warnings.push("80TTA over cap: Rs " + (savings_80tta - accepted_80tta) + " disallowed (Rs " + RULES_DEDUCTION_CAPS["80TTA_cap"] + " limit)");

// Reminders about things the calculator doesn't fully verify
const reminders = [];
if (accepted_80g > 0) reminders.push("80G: donations accepted at 100% in this calculator; some donees qualify for 50% deduction only. Verify with your CA against the specific trust/fund.");
if (accepted_other > 0) reminders.push("Other deduction (" + (other_description || "unspecified") + "): accepted at your stated amount; eligibility and cap not verified by this workflow. Verify with your CA.");

return {
  original_chapter_via_from_form16: original_chapter_via,
  merged_chapter_via: merged_chapter_via,
  supplement_total_added: supplement_total,
  has_supplements: supplement_total > 0,
  user_entered_breakdown: {
    accepted_80c: { value: accepted_80c, provenance: "user_entered", source: "ask_supplements.additional_80c" },
    accepted_80d_parents: { value: accepted_80d_parents, provenance: "user_entered", source: "ask_supplements.additional_80d_parents" },
    accepted_80ccd1b: { value: accepted_80ccd1b, provenance: "user_entered", source: "ask_supplements.additional_80ccd1b" },
    accepted_80g: { value: accepted_80g, provenance: "user_entered", source: "ask_supplements.donation_80g" },
    accepted_80tta: { value: accepted_80tta, provenance: "user_entered", source: "ask_supplements.savings_interest_80tta" },
    accepted_other: { value: accepted_other, provenance: "user_entered", source: "ask_supplements.other_amount", description: other_description }
  },
  cap_warnings: warnings,
  reminders: reminders,
  rules_source: RULES_DEDUCTION_CAPS["source"]
};
