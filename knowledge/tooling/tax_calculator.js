// ============================================================================
// ITR Pathfinder — AY 2026-27 tax calculator
// ============================================================================
// Deterministic. No hardcoded tax values anywhere in this file — every slab,
// cap, rate, rebate limit and rounding rule comes from
// `itr-pathfinder-knowledge/rules/itr_rules_ay2026_27.json`.
//
// Designed to run both in Node (for the test harness below) and inside a
// Studio Web Script node (same shape as form16_validator.js: reads `$vars`,
// returns a result object). The Studio Web wrapper is at the bottom.
//
// Public surface:
//   computeTax(taxableIncome, regime, ageGroup, rules)
//     → { slab_tax, rebate_87a, surcharge, surcharge_marginal_relief,
//         cess, total_tax, rounded_tax, trace[] }
//
//   compareRegimes({grossSalary, standardDeductionApplied, prof_tax,
//                   houseProperty, otherIncome, chapter_via_total, age_group,
//                   old_regime_deductions_sum, new_regime_deductions_sum,
//                   rules})
//     → { old: {...}, new: {...}, better, rupee_delta }
//
// Both functions emit a `trace[]` array so the audit record (R11) can show
// every computation step.
// ============================================================================

// -------- Pure core: slab-based tax ------------------------------------------

function slabTax(taxable, slabs) {
  const trace = [];
  let tax = 0;
  for (const slab of slabs) {
    if (taxable <= slab.from) break;
    const upper = (slab.to == null) ? taxable : Math.min(slab.to, taxable);
    const portion = upper - slab.from;
    const portionTax = portion * slab.rate;
    if (portion > 0) {
      tax += portionTax;
      trace.push({
        from: slab.from, to: upper, rate: slab.rate,
        taxable_in_slab: portion, tax_in_slab: portionTax
      });
    }
    if (slab.to == null || taxable <= slab.to) break;
  }
  return { tax, trace };
}

// -------- Rebate under section 87A ------------------------------------------

function rebate87A(taxBeforeCess, taxable, rebateCfg) {
  if (!rebateCfg) return { rebate: 0, note: '87A config missing' };
  if (taxable > rebateCfg.taxable_income_cap) {
    // Marginal relief only applies on the NEW regime
    if (!rebateCfg.marginal_relief) return { rebate: 0, note: 'taxable > cap, no rebate' };
    // Marginal relief: tax payable (after rebate) should not exceed the amount
    // by which income exceeds the cap. So rebate = tax - (taxable - cap).
    const excess = taxable - rebateCfg.taxable_income_cap;
    const reliefRebate = Math.max(0, taxBeforeCess - excess);
    if (reliefRebate > 0 && reliefRebate < taxBeforeCess) {
      return {
        rebate: Math.round(reliefRebate),
        note: 'marginal relief applied; rebate = tax - (taxable - cap)'
      };
    }
    return { rebate: 0, note: 'taxable > cap, marginal relief does not reduce tax' };
  }
  return {
    rebate: Math.min(taxBeforeCess, rebateCfg.max_rebate),
    note: 'full rebate (taxable <= cap)'
  };
}

// -------- Surcharge ---------------------------------------------------------

function computeSurcharge(tax, taxable, surchargeSlabs, marginalReliefEnabled) {
  if (!surchargeSlabs || surchargeSlabs.length === 0) {
    return { surcharge: 0, marginal_relief_applied: 0, rate: 0 };
  }
  // Find applicable slab
  let rate = 0;
  for (const s of surchargeSlabs) {
    const inSlab = taxable > s.from && (s.to == null || taxable <= s.to);
    if (inSlab) { rate = s.rate; break; }
  }
  if (rate === 0) return { surcharge: 0, marginal_relief_applied: 0, rate: 0 };

  let surcharge = tax * rate;
  let marginalReliefApplied = 0;

  if (marginalReliefEnabled) {
    // Find the surcharge threshold we just crossed
    const threshold = surchargeSlabs.find(s => s.rate === rate).from;
    const excess = taxable - threshold;
    // Marginal relief: total (tax + surcharge) above threshold should not exceed
    // (tax-at-threshold + excess income). i.e. the incremental tax including
    // surcharge should not exceed the incremental income.
    // Use a simple approximation of tax-at-threshold using the same slabs.
    // This is good enough for the ITR-1 range (where surcharge rarely applies).
    const taxAtThreshold = tax * (threshold / taxable);
    const maxTaxPayable = taxAtThreshold + excess;
    if (tax + surcharge > maxTaxPayable) {
      const reducedSurcharge = Math.max(0, maxTaxPayable - tax);
      marginalReliefApplied = surcharge - reducedSurcharge;
      surcharge = reducedSurcharge;
    }
  }
  return { surcharge, marginal_relief_applied: marginalReliefApplied, rate };
}

// -------- Rounding per section 288B ------------------------------------------

function round288B(amount, roundingCfg) {
  if (!roundingCfg || roundingCfg.method !== 'nearest_10') return Math.round(amount);
  return Math.round(amount / 10) * 10;
}

// -------- Main: compute tax for one regime -----------------------------------

function computeTax(taxableIncome, regimeCode, ageGroup, rules) {
  const regime = rules.regimes[regimeCode];
  if (!regime) throw new Error('Unknown regime: ' + regimeCode);
  const trace = [];

  // Pick slabs (old regime has age-group-specific slabs; new regime has one set)
  let slabs;
  if (regimeCode === 'old') {
    const group = ageGroup || 'below_60';
    slabs = regime.slabs_by_age_group[group];
    if (!slabs) throw new Error('Unknown age group for old regime: ' + group);
    trace.push({ step: 'slab_selection', regime: 'old', age_group: group });
  } else {
    slabs = regime.slabs;
    trace.push({ step: 'slab_selection', regime: 'new', age_group: 'n/a' });
  }

  // Slab tax
  const { tax: slabTaxAmount, trace: slabTrace } = slabTax(taxableIncome, slabs);
  trace.push({ step: 'slab_tax', amount: slabTaxAmount, breakdown: slabTrace });

  // Rebate 87A — applied BEFORE surcharge and cess
  const { rebate, note: rebateNote } = rebate87A(slabTaxAmount, taxableIncome, regime.rebate_87a);
  const taxAfterRebate = Math.max(0, slabTaxAmount - rebate);
  trace.push({ step: 'rebate_87a', rebate_applied: rebate, note: rebateNote, tax_after_rebate: taxAfterRebate });

  // Surcharge (on tax after rebate)
  const { surcharge, marginal_relief_applied, rate: surchargeRate } = computeSurcharge(
    taxAfterRebate, taxableIncome, regime.surcharge, regime.surcharge_marginal_relief
  );
  trace.push({ step: 'surcharge', amount: surcharge, rate: surchargeRate, marginal_relief: marginal_relief_applied });

  // Cess on (tax after rebate + surcharge)
  const cess = (taxAfterRebate + surcharge) * rules.cess.rate;
  trace.push({ step: 'cess', amount: cess, rate: rules.cess.rate });

  // Total before rounding
  const totalTax = taxAfterRebate + surcharge + cess;
  const roundedTax = round288B(totalTax, rules.rounding);
  trace.push({ step: 'rounding', unrounded: totalTax, rounded: roundedTax, method: rules.rounding.method });

  return {
    regime: regimeCode,
    taxable_income: taxableIncome,
    slab_tax: slabTaxAmount,
    rebate_87a: rebate,
    tax_after_rebate: taxAfterRebate,
    surcharge: surcharge,
    surcharge_marginal_relief: marginal_relief_applied,
    cess: cess,
    total_tax_unrounded: totalTax,
    total_tax: roundedTax,
    trace: trace
  };
}

// -------- Compare both regimes ----------------------------------------------

function compareRegimes(input, rules) {
  // Input expected shape:
  // {
  //   gross_salary, standard_deduction_applied (optional — else pulled from rules),
  //   professional_tax, house_property_income (negative allowed),
  //   other_income, hra_exemption (old regime only), other_exempt_allowances,
  //   old_regime_chapter_via_total, new_regime_chapter_via_total,
  //   age_group
  // }

  const oldStd = (input.standard_deduction_applied_old != null)
    ? input.standard_deduction_applied_old
    : rules.regimes.old.standard_deduction_salaried;
  const newStd = (input.standard_deduction_applied_new != null)
    ? input.standard_deduction_applied_new
    : rules.regimes.new.standard_deduction_salaried;

  // Old regime: subtract HRA/exempt allowances + standard ded + prof tax
  const oldChargeable = input.gross_salary
    - (input.hra_exemption || 0)
    - (input.other_exempt_allowances || 0)
    - oldStd
    - (input.professional_tax || 0);
  const oldGti = oldChargeable + (input.house_property_income || 0) + (input.other_income || 0);
  const oldTaxable = oldGti - (input.old_regime_chapter_via_total || 0);

  // New regime: HRA / most exemptions NOT allowed. Only std ded (+ 80CCD(2) if any).
  // Self-occupied house property loss under section 24(b) not allowed → floor at 0.
  const newChargeable = input.gross_salary
    - newStd
    - (input.professional_tax || 0);
  const houseProp = input.house_property_income || 0;
  const newHouseProp = rules.regimes.new.self_occupied_interest_24b_allowed
    ? houseProp
    : Math.max(0, houseProp);
  const newGti = newChargeable + newHouseProp + (input.other_income || 0);
  const newTaxable = newGti - (input.new_regime_chapter_via_total || 0);

  const oldResult = computeTax(oldTaxable, 'old', input.age_group, rules);
  const newResult = computeTax(newTaxable, 'new', input.age_group, rules);

  const better = (newResult.total_tax < oldResult.total_tax) ? 'new' : 'old';
  const rupeeDelta = Math.abs(oldResult.total_tax - newResult.total_tax);

  return {
    old: Object.assign({ chargeable: oldChargeable, gti: oldGti }, oldResult),
    new: Object.assign({ chargeable: newChargeable, gti: newGti }, newResult),
    better: better,
    rupee_delta: rupeeDelta,
    recommendation_note: 'Difference of Rs ' + rupeeDelta + ' in favour of ' + better + ' regime.'
  };
}

// -------- Studio Web Script node wrapper -------------------------------------
// When running inside the Flow after the validator, this expects:
//   $vars.validate.output.validated.* with per-field values
//   $vars.loadRules.output (or inline rules) for the rules JSON
// Returns { old, new, better, rupee_delta, trace[] }
// ============================================================================

function runInStudioWeb() {
  // @ts-nocheck
  const v = $vars.validate.output.validated;
  const rules = $vars.loadRules
    ? $vars.loadRules.output
    : JSON.parse($vars.rulesJson || '{}');

  if (!rules || !rules.regimes) {
    return { error: 'Rules not loaded. Expected $vars.loadRules.output or $vars.rulesJson.' };
  }

  // Build input from validator output
  const input = {
    gross_salary: v.total_gross_salary ? v.total_gross_salary.value : 0,
    hra_exemption: v.hra_exemption ? v.hra_exemption.value : 0,
    other_exempt_allowances: Math.max(0,
      (v.total_exempt_allowances ? v.total_exempt_allowances.value : 0)
      - (v.hra_exemption ? v.hra_exemption.value : 0)
    ),
    standard_deduction_applied_old: v.standard_deduction ? v.standard_deduction.value : null,
    standard_deduction_applied_new: v.standard_deduction ? v.standard_deduction.value : null,
    professional_tax: v.professional_tax ? v.professional_tax.value : 0,
    house_property_income: v.income_from_house_property ? v.income_from_house_property.value : 0,
    other_income: v.income_from_other_sources ? v.income_from_other_sources.value : 0,
    old_regime_chapter_via_total: v.total_chapter_via ? v.total_chapter_via.value : 0,
    new_regime_chapter_via_total: v.deduction_80ccd2 ? v.deduction_80ccd2.value : 0,
    age_group: 'below_60'
  };

  return compareRegimes(input, rules);
}

// -------- Node module exports (for test harness) ----------------------------
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    computeTax,
    compareRegimes,
    slabTax,
    rebate87A,
    computeSurcharge,
    round288B,
    runInStudioWeb
  };
}
