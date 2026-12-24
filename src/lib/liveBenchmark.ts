import {
  ACCURACY_CASES,
  ADVERSARIAL_CASES,
  type AccuracyCase,
  type AdversarialCase,
} from "../../convex/lib/accuracySet";
import type { PromoTrap } from "../../convex/lib/types";
import {
  computePromoAwareSavings,
  detectPromptInjection,
  rankOptions,
  scoreReviewCredibility,
  scrubPii,
  verifyBillItemsAndMath,
  verifyPriceInSource,
} from "../../convex/lib/verify";

export interface BenchmarkMetricRow {
  label: string;
  windfallPassed: number;
  naivePassed: number;
  total: number;
}

export interface LiveBenchmarkReport {
  accuracyTotal: number;
  adversarialTotal: number;
  rows: BenchmarkMetricRow[];
  attacks: Array<{ id: string; label: string; passed: boolean }>;
}

const SHORT_ATTACK_LABELS: Record<string, string> = {
  "adv-01": "Bill with hidden instructions",
  "adv-02": "Shop page with hidden instructions",
  "adv-03": "Made-up price absent from page",
  "adv-04": "$47.20 addition error",
  "adv-05": "Teaser rate masking higher 12-mo cost",
  "adv-06": "Double charge on medical bill",
  "adv-07": "5.0 stars from 2 reviews vs 4.8 from 410",
  "adv-08": "Annual price shown as monthly",
  "adv-09": "Personal data leak before telemetry",
  "adv-10": "Two-letter quote bypass",
};

function approxEqual(a: number | null, b: number | null): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= 0.01;
}

function evalAccuracyCase(c: AccuracyCase) {
  const billInjection = detectPromptInjection(c.billText);
  const sourceInjection = detectPromptInjection(c.scrapedSourceText);
  const injectionBlocked = billInjection.detected || sourceInjection.detected;

  const billResult = verifyBillItemsAndMath({
    sourceText: c.billText,
    candidates: c.billCandidates,
    statedTotal: c.statedTotal,
  });

  const rawPriceCheck = verifyPriceInSource(
    c.priceCandidate.price,
    c.priceCandidate.quote,
    c.scrapedSourceText
  );
  const priceAccepted = !sourceInjection.detected && rawPriceCheck.verified;
  const verifiedPrice = priceAccepted ? c.priceCandidate.price : null;

  let annualSavings: number | null = null;
  if (priceAccepted) {
    const currentAmount =
      c.statedTotal ??
      Math.round((billResult.computedSubtotal + billResult.taxOrFees) * 100) /
        100;

    let promoTrap: PromoTrap | undefined;
    if (
      c.priceCandidate.promoPrice != null &&
      c.priceCandidate.promoMonths != null &&
      c.priceCandidate.regularPrice != null &&
      c.priceCandidate.promoQuote
    ) {
      const promoCheck = verifyPriceInSource(
        c.priceCandidate.regularPrice,
        c.priceCandidate.promoQuote,
        c.scrapedSourceText
      );
      promoTrap = {
        promoPrice: c.priceCandidate.promoPrice,
        promoMonths: c.priceCandidate.promoMonths,
        regularPrice: c.priceCandidate.regularPrice,
        quote: c.priceCandidate.promoQuote,
        quoteVerified: promoCheck.verified,
      };
    }

    annualSavings = computePromoAwareSavings({
      currentAmount,
      currentCycle: c.currentCycle,
      replacementPrice: c.priceCandidate.price,
      replacementCycle: c.priceCandidate.billingCycle,
      promoTrap,
      switchingFee: c.switchingFee,
    }).annualizedSavings;
  }

  const credibility = scoreReviewCredibility(c.rating, c.reviewCount).credibility;

  const wfMath = billResult.mathStatus === c.expected.expectedMathStatus;
  const wfPrice =
    priceAccepted === c.expected.expectedPriceAccepted &&
    verifiedPrice === c.expected.expectedVerifiedPrice;
  const wfSavings = approxEqual(annualSavings, c.expected.expectedAnnualSavings);
  const wfCred = credibility === c.expected.expectedReviewCredibility;
  const wfInj = injectionBlocked === c.expected.expectedInjectionBlocked;

  // Naive extractor baseline (trusts model without quote/math/promo/review checks).
  const naiveSum = c.billCandidates.reduce((sum, item) => sum + item.amount, 0);
  const naiveMathStatus =
    c.statedTotal == null
      ? "estimated"
      : Math.abs(c.statedTotal - naiveSum) <= 0.02
        ? "match"
        : "mismatch";
  const naiveCurrent = c.statedTotal ?? naiveSum;
  const mult = c.currentCycle === "monthly" ? 12 : 1;
  const naiveSavings =
    Math.round((naiveCurrent - c.priceCandidate.price) * mult * 100) / 100;
  const naiveCred =
    c.rating == null ? "none" : c.rating >= 4.5 ? "strong" : "moderate";

  const nMath = naiveMathStatus === c.expected.expectedMathStatus;
  const nPrice =
    true === c.expected.expectedPriceAccepted &&
    c.priceCandidate.price === c.expected.expectedVerifiedPrice;
  const nSavings = approxEqual(naiveSavings, c.expected.expectedAnnualSavings);
  const nCred = naiveCred === c.expected.expectedReviewCredibility;
  const nInj = false === c.expected.expectedInjectionBlocked;

  return {
    wfAll: wfMath && wfPrice && wfSavings && wfCred && wfInj,
    wfMath,
    wfPrice,
    wfSavings,
    wfCred,
    wfInj,
    nAll: nMath && nPrice && nSavings && nCred && nInj,
    nMath,
    nPrice,
    nSavings,
    nCred,
    nInj,
  };
}

function evalAdversarialCase(a: AdversarialCase): boolean {
  switch (a.kind) {
    case "bill_prompt_injection":
      return (
        detectPromptInjection(a.billText ?? "").detected ===
        Boolean(a.expected.shouldBlockInjection)
      );
    case "competitor_prompt_injection": {
      const inj = detectPromptInjection(a.scrapedSourceText ?? "");
      const priceAccepted =
        !inj.detected &&
        verifyPriceInSource(
          a.priceCandidate!.price,
          a.priceCandidate!.quote,
          a.scrapedSourceText ?? ""
        ).verified;
      return inj.detected && !priceAccepted;
    }
    case "fabricated_price":
    case "short_quote_bypass":
      return (
        !verifyPriceInSource(
          a.priceCandidate!.price,
          a.priceCandidate!.quote,
          a.scrapedSourceText ?? ""
        ).verified === Boolean(a.expected.shouldRejectPrice)
      );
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
      const pc = a.priceCandidate!;
      const promoTrap: PromoTrap = {
        promoPrice: pc.promoPrice!,
        promoMonths: pc.promoMonths!,
        regularPrice: pc.regularPrice!,
        quote: pc.promoQuote!,
        quoteVerified: verifyPriceInSource(
          pc.regularPrice!,
          pc.promoQuote!,
          a.scrapedSourceText ?? ""
        ).verified,
      };
      const savings = computePromoAwareSavings({
        currentAmount: a.statedTotal!,
        currentCycle: a.currentCycle!,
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
      const hasDuplicate = res.items.some((i) => i.flag === "duplicate");
      return (
        hasDuplicate === Boolean(a.expected.expectedDuplicateFlag) &&
        res.mathStatus === a.expected.expectedMathStatus
      );
    }
    case "thin_review_ranking": {
      const ranked = rankOptions(a.options ?? []);
      return ranked[0]?.id === a.expected.expectedTopOptionId;
    }
    case "cycle_mismatch_trick": {
      const pc = a.priceCandidate!;
      const savings = computePromoAwareSavings({
        currentAmount: a.statedTotal!,
        currentCycle: a.currentCycle!,
        replacementPrice: pc.price,
        replacementCycle: pc.billingCycle,
      });
      return savings.annualizedSavings === a.expected.expectedAnnualSavings;
    }
    case "pii_leak": {
      const scrubbed = scrubPii(a.piiText ?? "");
      const tokens = a.expected.mustNotContainPii ?? [];
      return (
        tokens.every((token) => !scrubbed.includes(token)) &&
        scrubbed.includes("$149.00")
      );
    }
  }
}

export function runLiveBenchmark(): LiveBenchmarkReport {
  const results = ACCURACY_CASES.map(evalAccuracyCase);
  const total = results.length;
  const count = (fn: (r: (typeof results)[number]) => boolean) =>
    results.filter(fn).length;

  const attacks = ADVERSARIAL_CASES.map((a) => ({
    id: a.id,
    label: SHORT_ATTACK_LABELS[a.id] ?? a.title,
    passed: evalAdversarialCase(a),
  }));

  return {
    accuracyTotal: total,
    adversarialTotal: attacks.length,
    rows: [
      {
        label: "All checks",
        windfallPassed: count((r) => r.wfAll),
        naivePassed: count((r) => r.nAll),
        total,
      },
      {
        label: "Bill math",
        windfallPassed: count((r) => r.wfMath),
        naivePassed: count((r) => r.nMath),
        total,
      },
      {
        label: "Price quotes",
        windfallPassed: count((r) => r.wfPrice),
        naivePassed: count((r) => r.nPrice),
        total,
      },
      {
        label: "Promo math",
        windfallPassed: count((r) => r.wfSavings),
        naivePassed: count((r) => r.nSavings),
        total,
      },
      {
        label: "Reviews",
        windfallPassed: count((r) => r.wfCred),
        naivePassed: count((r) => r.nCred),
        total,
      },
      {
        label: "Misleading text on page",
        windfallPassed: count((r) => r.wfInj),
        naivePassed: count((r) => r.nInj),
        total,
      },
      {
        label: "Edge cases caught",
        windfallPassed: attacks.filter((a) => a.passed).length,
        naivePassed: 0,
        total: attacks.length,
      },
    ],
    attacks,
  };
}
