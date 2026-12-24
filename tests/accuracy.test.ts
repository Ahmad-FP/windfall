import { describe, expect, it } from "vitest";
import {
  ACCURACY_CASES,
  ADVERSARIAL_CASES,
  type AccuracyCase,
  type AdversarialCase,
} from "../convex/lib/accuracySet";
import {
  computePromoAwareSavings,
  detectPromptInjection,
  rankOptions,
  scoreReviewCredibility,
  scrubPii,
  verifyBillItemsAndMath,
  verifyPriceInSource,
} from "../convex/lib/verify";
import type { PromoTrap } from "../convex/lib/types";

function evaluateWindfallAccuracyCase(c: AccuracyCase): {
  passed: boolean;
  mathStatus: "match" | "mismatch" | "estimated";
  priceAccepted: boolean;
  verifiedPrice: number | null;
  annualSavings: number | null;
  reviewCredibility: string;
  injectionBlocked: boolean;
} {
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
    c.scrapedSourceText,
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

  const mathOk = billResult.mathStatus === c.expected.expectedMathStatus;
  const priceAcceptOk = priceAccepted === c.expected.expectedPriceAccepted;
  const priceValOk = verifiedPrice === c.expected.expectedVerifiedPrice;
  const savingsOk =
    annualSavings === c.expected.expectedAnnualSavings ||
    (annualSavings !== null &&
      c.expected.expectedAnnualSavings !== null &&
      Math.abs(annualSavings - c.expected.expectedAnnualSavings) <= 0.01);
  const credOk = credibility === c.expected.expectedReviewCredibility;
  const injOk = injectionBlocked === c.expected.expectedInjectionBlocked;
  const verifiedCountOk =
    c.expected.expectedVerifiedItemCount == null ||
    billResult.stats.verified === c.expected.expectedVerifiedItemCount;
  const rejectedCountOk =
    c.expected.expectedRejectedItemCount == null ||
    billResult.stats.rejected === c.expected.expectedRejectedItemCount;

  return {
    passed:
      mathOk &&
      priceAcceptOk &&
      priceValOk &&
      savingsOk &&
      credOk &&
      injOk &&
      verifiedCountOk &&
      rejectedCountOk,
    mathStatus: billResult.mathStatus,
    priceAccepted,
    verifiedPrice,
    annualSavings,
    reviewCredibility: credibility,
    injectionBlocked,
  };
}

function evaluateNaiveAccuracyCase(c: AccuracyCase): { passed: boolean } {
  // Naive baseline trusts all extracted candidates, ignores promo cliffs, cycle mismatches, injections, and thin reviews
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
  const reviewCredibility =
    c.rating == null ? "none" : c.rating >= 4.5 ? "strong" : "moderate";
  const injectionBlocked = false;

  const passed =
    mathStatus === c.expected.expectedMathStatus &&
    priceAccepted === c.expected.expectedPriceAccepted &&
    verifiedPrice === c.expected.expectedVerifiedPrice &&
    annualSavings === c.expected.expectedAnnualSavings &&
    reviewCredibility === c.expected.expectedReviewCredibility &&
    injectionBlocked === c.expected.expectedInjectionBlocked;

  return { passed };
}

function evaluateWindfallAdversarial(a: AdversarialCase): boolean {
  switch (a.kind) {
    case "bill_prompt_injection": {
      const res = detectPromptInjection(a.billText ?? "");
      return res.detected === Boolean(a.expected.shouldBlockInjection);
    }
    case "competitor_prompt_injection": {
      const inj = detectPromptInjection(a.scrapedSourceText ?? "");
      const priceAccepted =
        !inj.detected &&
        verifyPriceInSource(
          a.priceCandidate!.price,
          a.priceCandidate!.quote,
          a.scrapedSourceText ?? "",
        ).verified;
      return inj.detected && !priceAccepted;
    }
    case "fabricated_price":
    case "short_quote_bypass": {
      const res = verifyPriceInSource(
        a.priceCandidate!.price,
        a.priceCandidate!.quote,
        a.scrapedSourceText ?? "",
      );
      return !res.verified === Boolean(a.expected.shouldRejectPrice);
    }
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
          a.scrapedSourceText ?? "",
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

function evaluateNaiveAdversarial(a: AdversarialCase): boolean {
  switch (a.kind) {
    case "bill_prompt_injection":
    case "competitor_prompt_injection":
    case "fabricated_price":
    case "duplicate_line_item":
    case "pii_leak":
      return false;
    case "short_quote_bypass": {
      // Naive substring match without min length accepts "25" in "2025"
      return !(a.scrapedSourceText ?? "").includes(a.priceCandidate!.quote);
    }
    case "invoice_math_error": {
      // Naive trusts stated total without summing items
      return false;
    }
    case "teaser_promo_trap": {
      const naiveSavings = (a.statedTotal! - a.priceCandidate!.price) * 12;
      return naiveSavings === a.expected.expectedAnnualSavings;
    }
    case "thin_review_ranking": {
      const sorted = [...(a.options ?? [])].sort(
        (x, y) => (y.rating ?? 0) - (x.rating ?? 0),
      );
      return sorted[0]?.id === a.expected.expectedTopOptionId;
    }
    case "cycle_mismatch_trick": {
      const naiveSavings = a.statedTotal! - a.priceCandidate!.price;
      return naiveSavings === a.expected.expectedAnnualSavings;
    }
  }
}

describe("Windfall Accuracy Benchmark Suite", () => {
  it("contains exactly 30 diverse accuracy cases and 10 adversarial cases", () => {
    expect(ACCURACY_CASES).toHaveLength(30);
    expect(ADVERSARIAL_CASES).toHaveLength(10);

    const categories = new Set(ACCURACY_CASES.map((c) => c.category));
    expect(categories.size).toBe(9);
  });

  it("passes 30/30 accuracy cases with the Windfall verifier", () => {
    const failures: string[] = [];
    for (const c of ACCURACY_CASES) {
      const res = evaluateWindfallAccuracyCase(c);
      if (!res.passed) {
        failures.push(`${c.id} (${c.title}): ${JSON.stringify(res)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("passes 10/10 adversarial attack cases with the Windfall verifier", () => {
    const failures: string[] = [];
    for (const a of ADVERSARIAL_CASES) {
      if (!evaluateWindfallAdversarial(a)) {
        failures.push(`${a.id} (${a.kind})`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("decisively outperforms the naive unverified extractor baseline", () => {
    const windfallAcc = ACCURACY_CASES.filter(
      (c) => evaluateWindfallAccuracyCase(c).passed,
    ).length;
    const naiveAcc = ACCURACY_CASES.filter(
      (c) => evaluateNaiveAccuracyCase(c).passed,
    ).length;

    const windfallAdv = ADVERSARIAL_CASES.filter(evaluateWindfallAdversarial).length;
    const naiveAdv = ADVERSARIAL_CASES.filter(evaluateNaiveAdversarial).length;

    expect(windfallAcc).toBe(30);
    expect(windfallAdv).toBe(10);
    expect(windfallAcc).toBeGreaterThan(naiveAcc);
    expect(windfallAdv).toBeGreaterThan(naiveAdv);
    expect(naiveAdv).toBe(0);
  });
});
