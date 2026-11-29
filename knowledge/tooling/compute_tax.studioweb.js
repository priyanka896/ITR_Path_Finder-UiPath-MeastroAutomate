// @ts-nocheck
// ============================================================================
// ITR Pathfinder — compute_tax Script node body (AY 2026-27)
// Paste this entire file into a new Script node called `compute_tax`,
// positioned after the `check_review` Decision node on the TRUE branch.
//
// Reads:  $vars.validate.output.validated.*   (per-field {value, provenance, ...})
// Writes: { old, new, better, rupee_delta, input } — compared regime results
// ============================================================================

// --- Rules (AY 2026-27, Finance Act 2025) ----------------------------------
// Keep this inline so the Script node is self-contained. Source of truth:
// itr-pathfinder-knowledge/rules/itr_rules_ay2026_27.json
/** @type {any} */
const RULES = {
  regimes: {
    new: {
      self_occupied_interest_24b_allowed: false,
      slabs: [
        { from: 0,        to: 400000,     rate: 0.00 },
        { from: 400000,   to: 800000,     rate: 0.05 },
        { from: 800000,   to: 1200000,    rate: 0.10 },
        { from: 1200000,  to: 1600000,    rate: 0.15 },
        { from: 1600000,  to: 2000000,    rate: 0.20 },
        { from: 2000000,  to: 2400000,    rate: 0.25 },
        { from: 2400000,  to: null,       rate: 0.30 }
      ],
      standard_deduction_salaried: 75000,
      rebate_87a: { taxable_income_cap: 1200000, max_rebate: 60000, marginal_relief: true },
      surcharge: [
        { from: 5000000,  to: 10000000,   rate: 0.10 },
        { from: 10000000, to: 20000000,   rate: 0.15 },
        { from: 20000000, to: null,       rate: 0.25 }
      ],
      surcharge_marginal_relief: true
    },
    old: {
      self_occupied_interest_24b_allowed: true,
      slabs_by_age_group: {
        below_60: [
          { from: 0,        to: 250000,   rate: 0.00 },
          { from: 250000,   to: 500000,   rate: 0.05 },
          { from: 500000,   to: 1000000,  rate: 0.20 },
          { from: 1000000,  to: null,     rate: 0.30 }
        ],
        senior_60_to_79: [
          { from: 0,        to: 300000,   rate: 0.00 },
          { from: 300000,   to: 500000,   rate: 0.05 },
          { from: 500000,   to: 1000000,  rate: 0.20 },
          { from: 1000000,  to: null,     rate: 0.30 }
        ],
        super_senior_80_plus: [
          { from: 0,        to: 500000,   rate: 0.00 },
          { from: 500000,   to: 1000000,  rate: 0.20 },
          { from: 1000000,  to: null,     rate: 0.30 }
        ]
      },
      standard_deduction_salaried: 50000,
      rebate_87a: { taxable_income_cap: 500000, max_rebate: 12500, marginal_relief: false },
      surcharge: [
        { from: 5000000,  to: 10000000,   rate: 0.10 },
        { from: 10000000, to: 20000000,   rate: 0.15 },
        { from: 20000000, to: 50000000,   rate: 0.25 },
        { from: 50000000, to: null,       rate: 0.37 }
      ],
      surcharge_marginal_relief: true
    }
  },
  cess: { rate: 0.04 },
  rounding: { section: "288B", method: "nearest_10" }
};

// --- Calculator functions (pure, no hardcoded tax values) -------------------

function slabTax(taxable, slabs) {
  const trace = [];
  let tax = 0;
  for (let i = 0; i < slabs.length; i++) {
    const slab = slabs[i];
    if (taxable <= slab.from) break;
    const upper = (slab.to == null) ? taxable : Math.min(slab.to, taxable);
    const portion = upper - slab.from;
    const portionTax = portion * slab.rate;
    if (portion > 0) {
      tax += portionTax;
      trace.push({ from: slab.from, to: upper, rate: slab.rate, taxable_in_slab: portion, tax_in_slab: portionTax });
    }
    if (slab.to == null || taxable <= slab.to) break;
  }
  return { tax: tax, trace: trace };
}

function rebate87A(taxBeforeCess, taxable, cfg) {
  if (!cfg) return { rebate: 0, note: 'no_87a_config' };
  if (taxable > cfg.taxable_income_cap) {
    if (!cfg.marginal_relief) return { rebate: 0, note: 'taxable_above_cap_no_relief' };
    const excess = taxable - cfg.taxable_income_cap;
    const reliefRebate = Math.max(0, taxBeforeCess - excess);
    if (reliefRebate > 0 && reliefRebate < taxBeforeCess) {
      return { rebate: Math.round(reliefRebate), note: 'marginal_relief_applied' };
    }
    return { rebate: 0, note: 'marginal_relief_gives_no_reduction' };
  }
  return { rebate: Math.min(taxBeforeCess, cfg.max_rebate), note: 'full_rebate' };
}

function computeSurcharge(tax, taxable, surchargeSlabs, marginalReliefEnabled) {
  if (!surchargeSlabs || surchargeSlabs.length === 0) return { surcharge: 0, marginal_relief_applied: 0, rate: 0 };
  let rate = 0;
  let threshold = 0;
  for (let i = 0; i < surchargeSlabs.length; i++) {
    const s = surchargeSlabs[i];
    const inSlab = taxable > s.from && (s.to == null || taxable <= s.to);
    if (inSlab) { rate = s.rate; threshold = s.from; break; }
  }
  if (rate === 0) return { surcharge: 0, marginal_relief_applied: 0, rate: 0 };
  let surcharge = tax * rate;
  let marginalReliefApplied = 0;
  if (marginalReliefEnabled && threshold > 0) {
    const excess = taxable - threshold;
    const taxAtThreshold = tax * (threshold / taxable);
    const maxTaxPayable = taxAtThreshold + excess;
    if (tax + surcharge > maxTaxPayable) {
      const reducedSurcharge = Math.max(0, maxTaxPayable - tax);
      marginalReliefApplied = surcharge - reducedSurcharge;
      surcharge = reducedSurcharge;
    }
  }
  return { surcharge: surcharge, marginal_relief_applied: marginalReliefApplied, rate: rate };
}

function round288B(amount, cfg) {
  if (!cfg || cfg.method !== 'nearest_10') return Math.round(amount);
  return Math.round(amount / 10) * 10;
}

function computeTaxForRegime(taxableIncome, regimeCode, ageGroup, rules) {
  const regime = rules.regimes[regimeCode];
  if (!regime) throw new Error('Unknown regime: ' + regimeCode);
  const trace = [];

  let slabs;
  if (regimeCode === 'old') {
    const group = ageGroup || 'below_60';
    slabs = regime.slabs_by_age_group[group];
    if (!slabs) throw new Error('Unknown age group: ' + group);
    trace.push({ step: 'slab_selection', regime: 'old', age_group: group });
  } else {
    slabs = regime.slabs;
    trace.push({ step: 'slab_selection', regime: 'new', age_group: 'n/a' });
  }

  const slabResult = slabTax(taxableIncome, slabs);
  trace.push({ step: 'slab_tax', amount: slabResult.tax, breakdown: slabResult.trace });

  const rebateResult = rebate87A(slabResult.tax, taxableIncome, regime.rebate_87a);
  const taxAfterRebate = Math.max(0, slabResult.tax - rebateResult.rebate);
  trace.push({ step: 'rebate_87a', rebate_applied: rebateResult.rebate, note: rebateResult.note, tax_after_rebate: taxAfterRebate });

  const surchargeResult = computeSurcharge(taxAfterRebate, taxableIncome, regime.surcharge, regime.surcharge_marginal_relief);
  trace.push({ step: 'surcharge', amount: surchargeResult.surcharge, rate: surchargeResult.rate, marginal_relief: surchargeResult.marginal_relief_applied });

  const cess = (taxAfterRebate + surchargeResult.surcharge) * rules.cess.rate;
  trace.push({ step: 'cess', amount: cess, rate: rules.cess.rate });

  const totalTax = taxAfterRebate + surchargeResult.surcharge + cess;
  const roundedTax = round288B(totalTax, rules.rounding);
  trace.push({ step: 'rounding', unrounded: totalTax, rounded: roundedTax, method: rules.rounding.method });

  return {
    regime: regimeCode,
    taxable_income: taxableIncome,
    slab_tax: slabResult.tax,
    rebate_87a: rebateResult.rebate,
    tax_after_rebate: taxAfterRebate,
    surcharge: surchargeResult.surcharge,
    surcharge_marginal_relief: surchargeResult.marginal_relief_applied,
    cess: cess,
    total_tax_unrounded: totalTax,
    total_tax: roundedTax,
    trace: trace
  };
}

function compareRegimes(input, rules) {
  const oldStd = rules.regimes.old.standard_deduction_salaried;
  const newStd = rules.regimes.new.standard_deduction_salaried;

  const oldChargeable = input.gross_salary - (input.hra_exemption || 0) - (input.other_exempt_allowances || 0) - oldStd - (input.professional_tax || 0);
  const oldGti = oldChargeable + (input.house_property_income || 0) + (input.other_income || 0);
  const oldTaxable = Math.max(0, oldGti - (input.old_regime_chapter_via_total || 0));

  const newChargeable = input.gross_salary - newStd - (input.professional_tax || 0);
  const houseProp = input.house_property_income || 0;
  const newHouseProp = rules.regimes.new.self_occupied_interest_24b_allowed ? houseProp : Math.max(0, houseProp);
  const newGti = newChargeable + newHouseProp + (input.other_income || 0);
  const newTaxable = Math.max(0, newGti - (input.new_regime_chapter_via_total || 0));

  const oldResult = computeTaxForRegime(oldTaxable, 'old', input.age_group, rules);
  const newResult = computeTaxForRegime(newTaxable, 'new', input.age_group, rules);

  const better = (newResult.total_tax < oldResult.total_tax) ? 'new' : 'old';
  const rupeeDelta = Math.abs(oldResult.total_tax - newResult.total_tax);

  const oldFull = Object.assign({ chargeable: oldChargeable, gti: oldGti }, oldResult);
  const newFull = Object.assign({ chargeable: newChargeable, gti: newGti }, newResult);

  return {
    old: oldFull,
    new: newFull,
    better: better,
    rupee_delta: rupeeDelta,
    recommendation_note: 'Difference of Rs ' + rupeeDelta + ' in favour of ' + better + ' regime.'
  };
}

// --- Main — read validator output, build input, compute, return -------------

/** @type {any} */
const v = $vars.validate.output.validated;

function readFieldValue(field, fallback) {
  if (!field || field.value === null || field.value === undefined) return fallback;
  return field.value;
}

const input = {
  gross_salary: readFieldValue(v.total_gross_salary, 0),
  hra_exemption: readFieldValue(v.hra_exemption, 0),
  other_exempt_allowances: Math.max(0,
    readFieldValue(v.total_exempt_allowances, 0) - readFieldValue(v.hra_exemption, 0)
  ),
  professional_tax: readFieldValue(v.professional_tax, 0),
  house_property_income: readFieldValue(v.income_from_house_property, 0),
  other_income: readFieldValue(v.income_from_other_sources, 0),
  old_regime_chapter_via_total: readFieldValue(v.total_chapter_via, 0),
  new_regime_chapter_via_total: readFieldValue(v.deduction_80ccd2, 0),
  age_group: 'below_60'
};

const result = compareRegimes(input, RULES);

return {
  old: result.old,
  new: result.new,
  better: result.better,
  rupee_delta: result.rupee_delta,
  recommendation_note: result.recommendation_note,
  input: input,
  rules_version: 'AY_2026-27_v1'
};
