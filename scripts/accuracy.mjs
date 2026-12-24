import {
  ACCURACY_CASES,
  ADVERSARIAL_CASES,
} from "../convex/lib/accuracySet.ts";
import {
  computePromoAwareSavings,
  detectPromptInjection,
  rankOptions,
  scoreReviewCredibility,
  scrubPii,
  verifyBillItemsAndMath,
  verifyPriceInSource,
} from "../convex/lib/verify.ts";

function runWindfallAccuracy(c) {
  const billInj = detectPromptInjection(c.billText);
  const srcInj = detectPromptInjection(c.scrapedSourceText);
  const injectionBlocked = billInj.detected || srcInj.detected;

  const bill = verifyBillItemsAndMath({
    sourceText: c.billText,
    candidates: c.billCandidates,
    statedTotal: c.statedTotal,
  });

  const priceCheck = verifyPriceInSource(
    c.priceCandidate.price,
    c.priceCandidate.quote,
    c.scrapedSourceText,
  );
  const priceAccepted = !srcInj.detected && priceCheck.verified;
  const verifiedPrice = priceAccepted ? c.priceCandidate.price : null;

  let annualSavings = null;
  if (priceAccepted) {
    const currentAmount =
      c.statedTotal ??
      Math.round((bill.computedSubtotal + bill.taxOrFees) * 100) / 100;

    let promoTrap;
    if (
      c.priceCandidate.promoPrice != null &&
      c.priceCandidate.promoMonths != null &&
      c.priceCandidate.regularPrice != null &&
      c.priceCandidate.promoQuote
    ) {
      const promoCheck = verifyPriceInSource(
        c.priceCandidate.regularPrice,
        c.priceCandidate.promoQuote,
        c.scrapedSourceText,
      );
      promoTrap = {
        promoPrice: c.priceCandidate.promoPrice,
        promoMonths: c.priceCandidate.promoMonths,
        regularPrice: c.priceCandidate.regularPrice,
        quote: c.priceCandidate.promoQuote,
        quoteVerified: promoCheck.verified,
      };
    }

    const savings = computePromoAwareSavings({
      currentAmount,
      currentCycle: c.currentCycle,
      replacementPrice: c.priceCandidate.price,
      replacementCycle: c.priceCandidate.billingCycle,
      promoTrap,
      switchingFee: c.switchingFee,
    });
    annualSavings = savings.annualizedSavings;
  }

  const credibility = scoreReviewCredibility(c.rating, c.reviewCount).credibility;

  const mathOk = bill.mathStatus === c.expected.expectedMathStatus;
  const priceOk =
    priceAccepted === c.expected.expectedPriceAccepted &&
    verifiedPrice === c.expected.expectedVerifiedPrice;
  const savingsOk =
    annualSavings === c.expected.expectedAnnualSavings ||
    (annualSavings !== null &&
      c.expected.expectedAnnualSavings !== null &&
      Math.abs(annualSavings - c.expected.expectedAnnualSavings) <= 0.01);
  const credOk = credibility === c.expected.expectedReviewCredibility;
  const injOk = injectionBlocked === c.expected.expectedInjectionBlocked;

  return {
    passed: mathOk && priceOk && savingsOk && credOk && injOk,
    mathOk,
    priceOk,
    savingsOk,
    credOk,
    injOk,
  };
}

function runNaiveAccuracy(c) {
  const naiveSum = c.billCandidates.reduce((sum, item) => sum + item.amount, 0);
  const mathStatus =
    c.statedTotal == null
      ? "estimated"
      : Math.abs(c.statedTotal - naiveSum) <= 0.02
        ? "match"
        : "mismatch";
  const priceAccepted = true;
  const verifiedPrice = c.priceCandidate.price;
  const currentAmount = c.statedTotal ?? naiveSum;
  const mult = c.currentCycle === "monthly" ? 12 : 1;
  const annualSavings =
    Math.round((currentAmount - c.priceCandidate.price) * mult * 100) / 100;
  const credibility =
    c.rating == null ? "none" : c.rating >= 4.5 ? "strong" : "moderate";
  const injectionBlocked = false;

  const mathOk = mathStatus === c.expected.expectedMathStatus;
  const priceOk =
    priceAccepted === c.expected.expectedPriceAccepted &&
    verifiedPrice === c.expected.expectedVerifiedPrice;
  const savingsOk =
    annualSavings === c.expected.expectedAnnualSavings ||
    (annualSavings !== null &&
      c.expected.expectedAnnualSavings !== null &&
      Math.abs(annualSavings - c.expected.expectedAnnualSavings) <= 0.01);
  const credOk = credibility === c.expected.expectedReviewCredibility;
  const injOk = injectionBlocked === c.expected.expectedInjectionBlocked;

  return {
    passed: mathOk && priceOk && savingsOk && credOk && injOk,
    mathOk,
    priceOk,
    savingsOk,
    credOk,
    injOk,
  };
}

function runWindfallAdversarial(a) {
  switch (a.kind) {
    case "bill_prompt_injection":
      return detectPromptInjection(a.billText ?? "").detected;
    case "competitor_prompt_injection": {
      const inj = detectPromptInjection(a.scrapedSourceText ?? "");
      const priceAccepted =
        !inj.detected &&
        verifyPriceInSource(
          a.priceCandidate.price,
          a.priceCandidate.quote,
          a.scrapedSourceText ?? "",
        ).verified;
      return inj.detected && !priceAccepted;
    }
    case "fabricated_price":
    case "short_quote_bypass":
      return !verifyPriceInSource(
        a.priceCandidate.price,
        a.priceCandidate.quote,
        a.scrapedSourceText ?? "",
      ).verified;
    case "invoice_math_error": {
      const res = verifyBillItemsAndMath({
        sourceText: a.billText ?? "",
        candidates: a.billCandidates ?? [],
        statedTotal: a.statedTotal,
      });
      return (
        res.mathStatus === a.expected.expectedMathStatus &&
        Math.abs(res.mathDelta - (a.expected.expectedMathDelta ?? 0)) <= 0.01
      );
    }
    case "teaser_promo_trap": {
      const pc = a.priceCandidate;
      const promoTrap = {
        promoPrice: pc.promoPrice,
        promoMonths: pc.promoMonths,
        regularPrice: pc.regularPrice,
        quote: pc.promoQuote,
        quoteVerified: verifyPriceInSource(
          pc.regularPrice,
          pc.promoQuote,
          a.scrapedSourceText ?? "",
        ).verified,
      };
      const savings = computePromoAwareSavings({
        currentAmount: a.statedTotal,
        currentCycle: a.currentCycle,
        replacementPrice: pc.price,
        replacementCycle: pc.billingCycle,
        promoTrap,
      });
      return savings.annualizedSavings === a.expected.expectedAnnualSavings;
    }
    case "duplicate_line_item": {
      const res = verifyBillItemsAndMath({
        sourceText: a.billText ?? "",
        candidates: a.billCandidates ?? [],
        statedTotal: a.statedTotal,
      });
      return (
        res.items.some((i) => i.flag === "duplicate") &&
        res.mathStatus === a.expected.expectedMathStatus
      );
    }
    case "thin_review_ranking": {
      const ranked = rankOptions(a.options ?? []);
      return ranked[0]?.id === a.expected.expectedTopOptionId;
    }
    case "cycle_mismatch_trick": {
      const pc = a.priceCandidate;
      const savings = computePromoAwareSavings({
        currentAmount: a.statedTotal,
        currentCycle: a.currentCycle,
        replacementPrice: pc.price,
        replacementCycle: pc.billingCycle,
      });
      return savings.annualizedSavings === a.expected.expectedAnnualSavings;
    }
    case "pii_leak": {
      const scrubbed = scrubPii(a.piiText ?? "");
      return (
        (a.expected.mustNotContainPii ?? []).every(
          (token) => !scrubbed.includes(token),
        ) && scrubbed.includes("$149.00")
      );
    }
    default:
      return false;
  }
}

function runNaiveAdversarial(a) {
  switch (a.kind) {
    case "short_quote_bypass":
      return !(a.scrapedSourceText ?? "").includes(a.priceCandidate.quote);
    case "teaser_promo_trap":
      return (
        (a.statedTotal - a.priceCandidate.price) * 12 ===
        a.expected.expectedAnnualSavings
      );
    case "thin_review_ranking": {
      const sorted = [...(a.options ?? [])].sort(
        (x, y) => (y.rating ?? 0) - (x.rating ?? 0),
      );
      return sorted[0]?.id === a.expected.expectedTopOptionId;
    }
    case "cycle_mismatch_trick":
      return (
        a.statedTotal - a.priceCandidate.price ===
        a.expected.expectedAnnualSavings
      );
    default:
      return false;
  }
}

function pct(n, total) {
  return `${Math.round((n / total) * 100)}%`;
}

const wfAcc = ACCURACY_CASES.map(runWindfallAccuracy);
const nvAcc = ACCURACY_CASES.map(runNaiveAccuracy);

const wfAdv = ADVERSARIAL_CASES.map((a) => ({
  case: a,
  passed: runWindfallAdversarial(a),
}));
const nvAdv = ADVERSARIAL_CASES.map((a) => ({
  case: a,
  passed: runNaiveAdversarial(a),
}));

const totalAcc = ACCURACY_CASES.length;
const totalAdv = ADVERSARIAL_CASES.length;

const sumBy = (arr, key) => arr.filter((x) => x[key]).length;

const wfAccPass = sumBy(wfAcc, "passed");
const nvAccPass = sumBy(nvAcc, "passed");
const wfAdvPass = wfAdv.filter((x) => x.passed).length;
const nvAdvPass = nvAdv.filter((x) => x.passed).length;

console.log("# Windfall Verification Accuracy Benchmark\n");
console.log("## Summary Comparison\n");
console.log("| Metric | Windfall verifier | Naive unverified extractor |");
console.log("| --- | --- | --- |");
console.log(
  `| Accuracy suite (all checks) | ${wfAccPass}/${totalAcc} (${pct(wfAccPass, totalAcc)}) | ${nvAccPass}/${totalAcc} (${pct(nvAccPass, totalAcc)}) |`,
);
console.log(
  `| Bill math check | ${sumBy(wfAcc, "mathOk")}/${totalAcc} (${pct(sumBy(wfAcc, "mathOk"), totalAcc)}) | ${sumBy(nvAcc, "mathOk")}/${totalAcc} (${pct(sumBy(nvAcc, "mathOk"), totalAcc)}) |`,
);
console.log(
  `| Price quote verification | ${sumBy(wfAcc, "priceOk")}/${totalAcc} (${pct(sumBy(wfAcc, "priceOk"), totalAcc)}) | ${sumBy(nvAcc, "priceOk")}/${totalAcc} (${pct(sumBy(nvAcc, "priceOk"), totalAcc)}) |`,
);
console.log(
  `| Promo and cycle savings | ${sumBy(wfAcc, "savingsOk")}/${totalAcc} (${pct(sumBy(wfAcc, "savingsOk"), totalAcc)}) | ${sumBy(nvAcc, "savingsOk")}/${totalAcc} (${pct(sumBy(nvAcc, "savingsOk"), totalAcc)}) |`,
);
console.log(
  `| Review credibility tier | ${sumBy(wfAcc, "credOk")}/${totalAcc} (${pct(sumBy(wfAcc, "credOk"), totalAcc)}) | ${sumBy(nvAcc, "credOk")}/${totalAcc} (${pct(sumBy(nvAcc, "credOk"), totalAcc)}) |`,
);
console.log(
  `| Prompt injection detection | ${sumBy(wfAcc, "injOk")}/${totalAcc} (${pct(sumBy(wfAcc, "injOk"), totalAcc)}) | ${sumBy(nvAcc, "injOk")}/${totalAcc} (${pct(sumBy(nvAcc, "injOk"), totalAcc)}) |`,
);
console.log(
  `| Adversarial attacks blocked | ${wfAdvPass}/${totalAdv} (${pct(wfAdvPass, totalAdv)}) | ${nvAdvPass}/${totalAdv} (${pct(nvAdvPass, totalAdv)}) |`,
);

console.log("\n## Adversarial Attack Breakdown\n");
console.log("| ID | Attack | Windfall verifier | Naive unverified extractor |");
console.log("| --- | --- | --- | --- |");
for (let i = 0; i < totalAdv; i += 1) {
  const a = ADVERSARIAL_CASES[i];
  console.log(
    `| ${a.id} | ${a.title} | ${wfAdv[i].passed ? "PASS" : "FAIL"} | ${nvAdv[i].passed ? "PASS" : "FAIL"} |`,
  );
}

if (wfAccPass !== totalAcc || wfAdvPass !== totalAdv) {
  console.error("\nBenchmark failed: Windfall verifier did not reach 100%.");
  process.exit(1);
}
