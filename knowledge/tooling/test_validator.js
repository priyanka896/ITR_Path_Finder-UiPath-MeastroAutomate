// Test harness — runs the validator script against both captured agent
// outputs (p11 DIVYA GOWDA + p07 NANDINI SARMA) and compares to ground truth.
// Usage: node test_validator.js

const fs = require('fs');
const path = require('path');

// --- Fixtures: the agent outputs captured from Debug runs -------------------
const AGENT_OUTPUT_P11 = {
  content: JSON.stringify({
    "employer_name": "Solvana Digital Services Private Limited",
    "employer_tan": "MUMM43590A",
    "employer_pan": "QJNCS1412M",
    "employee_name": "DIVYA GOWDA",
    "employee_pan": "UQZPL1826S",
    "assessment_year": "2026-27",
    "period": "01-Apr-2025 to 31-Mar-2026",
    "total_gross_salary": 1100000,
    "hra_exemption": 180000,
    "total_exempt_allowances": null,
    "standard_deduction": 50000,
    "professional_tax": 2500,
    "income_chargeable_salaries": 867500,
    "income_from_house_property": 0,
    "income_from_other_sources": 15000,
    "gross_total_income": 882500,
    "deduction_80c": 150000,
    "deduction_80d": 25000,
    "deduction_80ccd1b": 0,
    "deduction_80ccd2": 50000,
    "total_chapter_via": null,
    "total_taxable_income": null,
    "tax_on_total_income": null,
    "rebate_87a": null,
    "surcharge": null,
    "cess": null,
    "net_tax_payable": null,
    "tds": 45760
  })
};

const AGENT_OUTPUT_P07 = {
  content: JSON.stringify({
    "employer_name": "Solvana Precision Components Private Limited",
    "employer_tan": "BLRZ95267J",
    "employer_pan": "PGKCX4555B",
    "employee_name": "NANDINI SARMA",
    "employee_pan": "QGWPI0218R",
    "assessment_year": "2026-27",
    "period": "01-Apr-2025 to 31-Mar-2026",
    "total_gross_salary": 1350000,
    "hra_exemption": 240000,
    "total_exempt_allowances": 240000,
    "standard_deduction": 50000,
    "professional_tax": 2400,
    "income_chargeable_salaries": 1057600,
    "income_from_house_property": -150000,
    "income_from_other_sources": 0,
    "gross_total_income": 907600,
    "deduction_80c": 150000,
    "deduction_80d": 50000,
    "deduction_80ccd1b": 0,
    "deduction_80ccd2": 0,
    "total_chapter_via": null,
    "total_taxable_income": null,
    "tax_on_total_income": null,
    "rebate_87a": null,
    "surcharge": null,
    "cess": null,
    "net_tax_payable": null,
    "tds": 37461
  })
};

// --- Ground truth -----------------------------------------------------------
// --- Fixture 3: NEW REGIME (synthetic — exercises null 80C/80D which are legitimately absent)
// Scenario: KARTHIK SUBRAMANIAN, new regime AY 2026-27
//   gross=18,00,000, std_ded=75,000 (new regime), prof_tax=2,500, chargeable=17,22,500
//   GTI=17,22,500 (no house prop / other sources)
//   Chapter VI-A: only 80CCD(2) employer NPS = 1,80,000 (10% of basic, allowed in new regime)
//   taxable = 15,42,500
//   Tax: 0 (0-4L) + 20k (4-8L@5%) + 40k (8-12L@10%) + 51,375 (12-15.425L@15%) = 1,11,375
//   no 87A rebate (taxable > 12L), no surcharge, cess 4% = 4,455, net = 1,15,830
// Agent extracts most fields incl. chapter_via directly from Part B total line;
// misses the full tax-computation block (common pattern in Debug runs).
const AGENT_OUTPUT_NEW_REGIME = {
  content: JSON.stringify({
    "employer_name": "Nimbus Technologies Private Limited",
    "employer_tan": "DELH56789B",
    "employer_pan": "AAHCS4567K",
    "employee_name": "KARTHIK SUBRAMANIAN",
    "employee_pan": "ABCPS1234D",
    "assessment_year": "2026-27",
    "period": "01-Apr-2025 to 31-Mar-2026",
    "total_gross_salary": 1800000,
    "hra_exemption": null,
    "total_exempt_allowances": null,
    "standard_deduction": 75000,
    "professional_tax": 2500,
    "income_chargeable_salaries": 1722500,
    "income_from_house_property": null,
    "income_from_other_sources": null,
    "gross_total_income": 1722500,
    "deduction_80c": null,
    "deduction_80d": null,
    "deduction_80ccd1b": null,
    "deduction_80ccd2": 180000,
    "total_chapter_via": 180000,
    "total_taxable_income": 1542500,
    "tax_on_total_income": null,
    "rebate_87a": null,
    "surcharge": null,
    "cess": null,
    "net_tax_payable": null,
    "tds": 115830
  })
};

// --- Fixture 4: INVALID FORMATS (variant of P11 with intentionally broken identifiers)
// Exercises the section-5 PAN/AY regex path. employee_pan has 'Z' in a digit slot;
// assessment_year uses the wrong 4-digit-4-digit style instead of 4-2.
const AGENT_OUTPUT_INVALID_FORMAT = {
  content: JSON.stringify({
    "employer_name": "Solvana Digital Services Private Limited",
    "employer_tan": "MUMM43590A",
    "employer_pan": "QJNCS1412M",
    "employee_name": "DIVYA GOWDA",
    "employee_pan": "UQZPL18Z6S",
    "assessment_year": "2026-2027",
    "period": "01-Apr-2025 to 31-Mar-2026",
    "total_gross_salary": 1100000,
    "hra_exemption": 180000,
    "total_exempt_allowances": 180000,
    "standard_deduction": 50000,
    "professional_tax": 2500,
    "income_chargeable_salaries": 867500,
    "income_from_house_property": 0,
    "income_from_other_sources": 15000,
    "gross_total_income": 882500,
    "deduction_80c": 150000,
    "deduction_80d": 25000,
    "deduction_80ccd1b": 0,
    "deduction_80ccd2": 50000,
    "total_chapter_via": 225000,
    "total_taxable_income": 657500,
    "tax_on_total_income": 44000,
    "rebate_87a": null,
    "surcharge": null,
    "cess": 1760,
    "net_tax_payable": 45760,
    "tds": 45760
  })
};

// Ground truth is the actual Form 16 figure for fields the agent left null.
// P11 — verified from the chargeable-salary math: 1,100,000 - X - 50,000 - 2,500 = 867,500 → X = 180,000
const GROUND_TRUTH_P11 = {
  total_exempt_allowances: 180000,
  total_chapter_via: 225000,
  total_taxable_income: 657500,
  tax_on_total_income: 44000,
  cess: 1760,
  net_tax_payable: 45760
};
// P07 — old regime, negative house property, includes untracked 80E (70k) + others (20k)
// Validator cannot recover 290000 without that extra data; it will derive sum-of-4 = 200000
// and flag for human review (correct behaviour: honest rather than silent).
const GROUND_TRUTH_P07 = {
  total_chapter_via: 290000,
  total_taxable_income: 617600,
  tax_on_total_income: 36020,
  cess: 1441,
  net_tax_payable: 37461
};
const GROUND_TRUTH_NEW_REGIME = {
  total_exempt_allowances: 0,
  hra_exemption: 0,
  income_from_house_property: 0,
  income_from_other_sources: 0,
  tax_on_total_income: 111375,
  rebate_87a: 0,
  surcharge: 0,
  cess: 4455,
  net_tax_payable: 115830
};
const GROUND_TRUTH_INVALID_FORMAT = {
  rebate_87a: 0,
  surcharge: 0
};

// --- Run the validator against a mock $vars ---------------------------------
function runValidator(agentOutput) {
  const $vars = { extract_form16: { output: agentOutput } };
  const scriptSource = fs.readFileSync(path.join(__dirname, 'form16_validator.js'), 'utf8');
  // Wrap in a function to allow `return` at top level
  const wrapper = new Function('$vars', '"use strict";\n' + scriptSource);
  return wrapper($vars);
}

// --- Compare + report -------------------------------------------------------
function report(name, agentOutput, groundTruth) {
  console.log('\n' + '='.repeat(70));
  console.log('TEST: ' + name);
  console.log('='.repeat(70));
  const result = runValidator(agentOutput);
  if (result.error) {
    console.log('ERROR:', result.error);
    return;
  }
  const v = result.validated;
  const s = result.summary;

  console.log('\nSummary:');
  console.log('  by_provenance:', JSON.stringify(s.by_provenance));
  console.log('  still_missing:', s.still_missing);
  console.log('  needs_review (' + s.needs_review_count + '):', s.needs_review_fields);
  console.log('  validation_issues:', s.validation_issues);
  console.log('  ready_for_downstream:', s.ready_for_downstream);

  console.log('\nRecovery check — fields that were null in agent output:');
  const agentJson = JSON.parse(agentOutput.content);
  const nullFromAgent = Object.keys(agentJson).filter(k => agentJson[k] === null);
  for (const k of nullFromAgent) {
    const final = v[k];
    const expected = groundTruth[k];
    const match = expected != null && final.value != null && Math.abs(final.value - expected) <= 1;
    const mark = match ? '✓' : (final.value !== null ? '≈' : '✗');
    const expectedStr = expected != null ? String(expected) : '-';
    console.log('  ' + mark + '  ' + k.padEnd(28) + ' agent=null  final=' + String(final.value).padEnd(10) + ' expected=' + expectedStr.padEnd(10) + '  (' + final.provenance + ')');
  }
}

report('P11 — DIVYA GOWDA / Solvana Digital (old regime)', AGENT_OUTPUT_P11, GROUND_TRUTH_P11);
report('P07 — NANDINI SARMA / Solvana Precision (old regime, negative house prop, untracked 80E)', AGENT_OUTPUT_P07, GROUND_TRUTH_P07);
report('NEW REGIME — KARTHIK SUBRAMANIAN / Nimbus Tech (new regime, 80CCD(2) only)', AGENT_OUTPUT_NEW_REGIME, GROUND_TRUTH_NEW_REGIME);
report('INVALID FORMAT — broken employee_pan + assessment_year', AGENT_OUTPUT_INVALID_FORMAT, GROUND_TRUTH_INVALID_FORMAT);
