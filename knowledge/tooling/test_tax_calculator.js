// ============================================================================
// Test harness — ITR-1 tax calculator (AY 2026-27)
// ============================================================================
// Three canonical scenarios, each with hand-computed expected totals.
// Usage: node test_tax_calculator.js
// ============================================================================

const fs = require('fs');
const path = require('path');
const { computeTax, compareRegimes } = require('./tax_calculator');

const rules = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'rules', 'itr_rules_ay2026_27.json'), 'utf8')
);

function assertEq(label, actual, expected, tolerance) {
  tolerance = tolerance || 0;
  const diff = Math.abs(actual - expected);
  const pass = diff <= tolerance;
  const mark = pass ? '✓' : '✗';
  console.log('  ' + mark + ' ' + label.padEnd(45) +
              ' actual=' + String(actual).padStart(10) +
              '  expected=' + String(expected).padStart(10) +
              (pass ? '' : '  DIFF=' + diff));
  return pass;
}

function sectionHeader(title) {
  console.log('\n' + '='.repeat(70));
  console.log(title);
  console.log('='.repeat(70));
}

// ============================================================================
// CASE 1 — Rebate 87A zone (both regimes produce zero tax)
// ============================================================================
// Scenario: Salaried, age 28 (below_60). Gross salary 7,50,000. 80C 150000,
// 80D 25000. Professional tax 2500. No HRA, no house property, no other income.
//
// OLD REGIME:
//   chargeable = 750000 - 0 - 50000 - 2500 = 697500
//   GTI = 697500 + 0 + 0 = 697500
//   taxable = 697500 - 175000 = 522500
//   Slab tax (below_60):
//     0-250000: 0
//     250000-500000: 250000 * 5% = 12500
//     500000-522500: 22500 * 20% = 4500
//     total slab tax = 17000
//   Rebate 87A: taxable 522500 > 500000 cap → no rebate (no marginal relief in old)
//   Surcharge: 0 (below 50L)
//   Cess: 17000 * 4% = 680
//   Total: 17000 + 680 = 17680 → rounded 288B to 17680
//
// NEW REGIME:
//   chargeable = 750000 - 75000 - 2500 = 672500
//   GTI = 672500
//   taxable = 672500 (no VI-A in new regime for this case)
//   Slab tax (new):
//     0-400000: 0
//     400000-672500: 272500 * 5% = 13625
//     total = 13625
//   Rebate 87A: taxable 672500 ≤ 1200000 → rebate = min(13625, 60000) = 13625
//   Tax after rebate: 0
//   Surcharge: 0; Cess: 0; Total: 0
//
// WINNER: New regime wins by 17680
// ============================================================================

sectionHeader('CASE 1 — Rebate 87A zone (new wins 17,680)');

const case1 = compareRegimes({
  gross_salary: 750000,
  hra_exemption: 0,
  other_exempt_allowances: 0,
  professional_tax: 2500,
  house_property_income: 0,
  other_income: 0,
  old_regime_chapter_via_total: 175000, // 80C 150k + 80D 25k
  new_regime_chapter_via_total: 0,
  age_group: 'below_60'
}, rules);

console.log('\nOld regime:');
let p1 = assertEq('taxable', case1.old.taxable_income, 522500);
p1 &= assertEq('slab tax', case1.old.slab_tax, 17000);
p1 &= assertEq('rebate 87A', case1.old.rebate_87a, 0);
p1 &= assertEq('cess', Math.round(case1.old.cess), 680);
p1 &= assertEq('total tax (rounded)', case1.old.total_tax, 17680);

console.log('\nNew regime:');
p1 &= assertEq('taxable', case1.new.taxable_income, 672500);
p1 &= assertEq('slab tax', case1.new.slab_tax, 13625);
p1 &= assertEq('rebate 87A', case1.new.rebate_87a, 13625);
p1 &= assertEq('total tax (rounded)', case1.new.total_tax, 0);

console.log('\nComparison:');
p1 &= assertEq('better regime', case1.better === 'new' ? 1 : 0, 1);
p1 &= assertEq('rupee delta', case1.rupee_delta, 17680);

// ============================================================================
// CASE 2 — Mid-income where regimes compete; home loan under old regime helps
// ============================================================================
// Scenario: Salaried age 32. Gross 15,00,000. HRA 2,00,000 (both received and
// exempt under section 10(13A) — simplifying). 80C 150000, 80D 25000.
// Home loan interest 200000 (under old regime only, section 24(b)).
// Standard deduction, prof tax 2500. No surcharge zone.
//
// OLD REGIME:
//   chargeable = 1500000 - 200000 - 0 - 50000 - 2500 = 1247500
//   GTI = 1247500 + (-200000) + 0 = 1047500  (house property interest -200k)
//   VI-A = 150000 + 25000 = 175000
//   taxable = 1047500 - 175000 = 872500
//   Slab:
//     0-250000: 0
//     250000-500000: 250000 * 5% = 12500
//     500000-872500: 372500 * 20% = 74500
//     total = 87000
//   Rebate: taxable > 5L → 0
//   Surcharge: 0; Cess: 87000 * 4% = 3480
//   Total: 90480 → rounded to 90480
//
// NEW REGIME:
//   chargeable = 1500000 - 75000 - 2500 = 1422500
//   GTI = 1422500 + 0 + 0 = 1422500  (no section 24(b) on self-occupied in new regime)
//   taxable = 1422500 (no VI-A)
//   Slab:
//     0-400000: 0
//     400000-800000: 400000 * 5% = 20000
//     800000-1200000: 400000 * 10% = 40000
//     1200000-1422500: 222500 * 15% = 33375
//     total = 93375
//   Rebate: taxable > 12L cap. Marginal relief check:
//     excess = 1422500 - 1200000 = 222500
//     tax 93375, excess 222500 → max relief rebate = max(0, 93375 - 222500) = 0
//   Surcharge: 0; Cess: 93375 * 4% = 3735
//   Total: 97110 → rounded to 97110
//
// WINNER: Old regime wins by 6630
// ============================================================================

sectionHeader('CASE 2 — Mid-income with home-loan interest (old wins 6,630)');

const case2 = compareRegimes({
  gross_salary: 1500000,
  hra_exemption: 200000, // old regime only
  other_exempt_allowances: 0,
  professional_tax: 2500,
  house_property_income: -200000,
  other_income: 0,
  old_regime_chapter_via_total: 175000,
  new_regime_chapter_via_total: 0,
  age_group: 'below_60'
}, rules);

console.log('\nOld regime:');
let p2 = assertEq('taxable', case2.old.taxable_income, 872500);
p2 &= assertEq('slab tax', case2.old.slab_tax, 87000);
p2 &= assertEq('cess', Math.round(case2.old.cess), 3480);
p2 &= assertEq('total tax (rounded)', case2.old.total_tax, 90480);

console.log('\nNew regime:');
p2 &= assertEq('taxable', case2.new.taxable_income, 1422500);
p2 &= assertEq('slab tax', case2.new.slab_tax, 93375);
p2 &= assertEq('rebate 87A (marginal)', case2.new.rebate_87a, 0);
p2 &= assertEq('total tax (rounded)', case2.new.total_tax, 97110);

console.log('\nComparison:');
p2 &= assertEq('better regime', case2.better === 'old' ? 1 : 0, 1);
p2 &= assertEq('rupee delta', case2.rupee_delta, 6630);

// ============================================================================
// CASE 3 — High income (surcharge zone)
// ============================================================================
// Scenario: Salaried, age 45. Gross 60,00,000. 80C 150000, 80D 25000.
// No HRA, no house property, no other income. Prof tax 2500.
// This puts taxable in the 50L-1Cr surcharge zone (10%).
//
// NEW REGIME (more interesting for high income):
//   chargeable = 6000000 - 75000 - 2500 = 5922500
//   GTI = 5922500
//   taxable = 5922500 (no VI-A)
//   Slab (new):
//     0-400000: 0
//     400000-800000: 400000 * 5% = 20000
//     800000-1200000: 400000 * 10% = 40000
//     1200000-1600000: 400000 * 15% = 60000
//     1600000-2000000: 400000 * 20% = 80000
//     2000000-2400000: 400000 * 25% = 100000
//     2400000-5922500: 3522500 * 30% = 1056750
//     total = 1356750
//   Rebate: taxable > 12L → 0 (way over)
//   Surcharge: 5922500 > 5000000 and ≤ 10000000 → 10%
//     surcharge = 1356750 * 10% = 135675
//     Marginal relief check: threshold 5000000, excess 922500
//     tax-at-threshold (approx) = 1356750 * 5000000/5922500 = 1145294
//     max tax payable = 1145294 + 922500 = 2067794
//     tax + surcharge = 1356750 + 135675 = 1492425 ≤ 2067794 → no relief needed
//   Cess: (1356750 + 135675) * 4% = 59697
//   Total: 1356750 + 135675 + 59697 = 1552122 → rounded 1552120
// ============================================================================

sectionHeader('CASE 3 — Surcharge zone (new regime, 60L income)');

const case3New = computeTax(5922500, 'new', 'below_60', rules);

let p3 = assertEq('slab tax', case3New.slab_tax, 1356750);
p3 &= assertEq('rebate 87A', case3New.rebate_87a, 0);
p3 &= assertEq('surcharge (10% zone)', Math.round(case3New.surcharge), 135675);
p3 &= assertEq('marginal relief', case3New.surcharge_marginal_relief, 0);
p3 &= assertEq('cess (4%)', Math.round(case3New.cess), 59697);
p3 &= assertEq('total tax (rounded)', case3New.total_tax, 1552120);

// ============================================================================

sectionHeader('Summary');
const allPassed = p1 && p2 && p3;
console.log(allPassed ? '\n✓ All test cases passed.' : '\n✗ One or more test cases failed.');
process.exit(allPassed ? 0 : 1);
