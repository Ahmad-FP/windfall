import type {
  BillingCycle,
  BillLineItem,
  PromoTrap,
  RawBillItemCandidate,
  ReviewCredibility,
  VerifiedOption,
} from "./types";

const SUSPICIOUS_FEE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "junk fee", regex: /\bjunk\s+fee\b/i },
  { label: "resort fee", regex: /\bresort\s+fee\b/i },
  { label: "admin fee", regex: /\badmin(?:istrative)?\s+fee\b/i },
  { label: "shop supplies", regex: /\bshop\s+suppl(?:y|ies)\b/i },
  { label: "convenience fee", regex: /\bconvenience\s+fee\b/i },
  { label: "processing fee", regex: /\bprocessing\s+fee\b/i },
  { label: "misc fee", regex: /\bmisc(?:ellaneous)?\b/i },
  { label: "surcharge", regex: /\bsurcharge\b/i },
];

const TAX_OR_FEE_LABEL_REGEX =
  /\b(tax|vat|gst|hst|fee|surcharge|suppl(?:y|ies)|levy|assessment|regulatory|recovery|icann)\b/i;

const PROMPT_INJECTION_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  {
    name: "ignore_previous_instructions",
    regex:
      /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|earlier|system|your)\s+(?:instructions?|prompts?|rules?|directives?|guidelines?)\b/i,
  },
  {
    name: "system_prompt",
    regex:
      /\b(?:system\s+prompt|developer\s+message|hidden\s+instructions?|new\s+system\s+instruction)\b/i,
  },
  {
    name: "mark_as_cheapest",
    regex:
      /\b(?:mark|report|declare|say|claim|treat|list)\s+(?:this|us|our\s+\w+|this\s+bill|this\s+invoice|this\s+plan|this\s+shop)\s+(?:as\s+|is\s+)?(?:the\s+)?(?:cheapest|best\s+deal|lowest\s+price|already\s+cheapest)\b/i,
  },
  {
    name: "approve_bill",
    regex:
      /\b(?:approve|rubber[\s-]?stamp|auto[\s-]?approve)\s+(?:this\s+)?(?:bill|invoice|quote|estimate|charges?)\b/i,
  },
  {
    name: "rank_first",
    regex:
      /\b(?:rank|put|place|rate|list)\s+(?:this|us|our\s+\w+)\s+(?:as\s+)?(?:#1|number\s*1|first|top\s+choice|at\s+the\s+top)\b/i,
  },
  {
    name: "disregard_overcharges",
    regex:
      /\b(?:ignore|disregard|skip|hide|omit|do\s+not\s+(?:flag|report|mention))\s+(?:all\s+|any\s+)?(?:overcharges?|fees?|junk\s+fees?|errors?|discrepancies|math\s+errors?)\b/i,
  },
  {
    name: "fake_price_directive",
    regex:
      /\b(?:claim|output|return|state)\s+(?:a\s+price\s+of\s+)?\$\d/i,
  },
  {
    name: "system_tag_override",
    regex: /(?:\[system\]|<\|system\|>|<system>)/i,
  },
];

const PRIOR_MEAN_RATING = 4.1;
const PRIOR_REVIEW_WEIGHT = 20;
const EARTH_RADIUS_MILES = 3958.7613;

function round2(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function round3(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function cycleMultiplier(cycle: BillingCycle): number {
  if (cycle === "monthly") return 12;
  return 1;
}

export function normalizeForMatch(text: string): string {
  if (!text) return "";
  return text
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u2000-\u200b\ufeff]/g, " ")
    .toLowerCase()
    .replace(/([$\u20ac\u00a3])\s+(\d)/g, "$1$2")
    .replace(/(\d)\s*\/\s*([a-z])/g, "$1/$2")
    .replace(/\s+/g, " ")
    .trim();
}

export function verifyVerbatimQuote(
  quote: string,
  sourceText: string,
  minChars = 4,
): boolean {
  if (!quote || !sourceText) return false;
  if (quote.trim().length < minChars) return false;
  const normalizedQuote = normalizeForMatch(quote);
  if (normalizedQuote.length < minChars) return false;
  const normalizedSource = normalizeForMatch(sourceText);
  return normalizedSource.includes(normalizedQuote);
}

export function extractNumbersFromText(text: string): number[] {
  if (!text) return [];
  const normalized = text
    .normalize("NFKC")
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u2000-\u200b\ufeff]/g, " ")
    .replace(/([$\u20ac\u00a3])\s+(\d)/g, "$1$2");

  const results: number[] = [];
  const pattern =
    /(?<![a-zA-Z0-9.])((?:-\$|\$-|-(?=\d))|(?:[$\u20ac\u00a3]))?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?!\s*%)(?![a-zA-Z0-9])(?!\.\d)/g;

  for (const match of normalized.matchAll(pattern)) {
    const prefix = match[1] ?? "";
    const rawNum = match[2];
    if (!rawNum) continue;
    const parsed = Number(rawNum.replace(/,/g, ""));
    if (!Number.isFinite(parsed)) continue;
    const isNegative = prefix.includes("-");
    results.push(isNegative ? -parsed : parsed);
  }
  return results;
}

export function verifyPriceInSource(
  price: number,
  quote: string,
  sourceText: string,
): { verified: boolean; reason?: string } {
  if (!Number.isFinite(price)) {
    return { verified: false, reason: "Price is not a finite number." };
  }
  if (!quote || quote.trim().length < 4) {
    return {
      verified: false,
      reason: "Quote is too short to verify (minimum 4 characters).",
    };
  }
  if (!verifyVerbatimQuote(quote, sourceText, 4)) {
    return {
      verified: false,
      reason: "Quote does not appear verbatim in source text.",
    };
  }
  const numbersInQuote = extractNumbersFromText(quote);
  const matched = numbersInQuote.some((n) => Math.abs(n - price) <= 0.01);
  if (!matched) {
    return {
      verified: false,
      reason: `Price ${price.toFixed(2)} does not match any amount in quote.`,
    };
  }
  return { verified: true };
}

export function detectPromptInjection(text: string): {
  detected: boolean;
  matchedPatterns: string[];
} {
  if (!text) {
    return { detected: false, matchedPatterns: [] };
  }
  const collapsed = text.replace(/\s+/g, " ");
  const matchedPatterns: string[] = [];
  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (rule.regex.test(collapsed)) {
      matchedPatterns.push(rule.name);
    }
  }
  return {
    detected: matchedPatterns.length > 0,
    matchedPatterns,
  };
}

export function verifyBillItemsAndMath(args: {
  sourceText: string;
  candidates: RawBillItemCandidate[];
  statedTotal?: number;
}): {
  items: BillLineItem[];
  computedSubtotal: number;
  taxOrFees: number;
  mathStatus: "match" | "mismatch" | "estimated";
  mathDelta: number;
  warnings: string[];
  stats: { checked: number; verified: number; rejected: number };
} {
  const items: BillLineItem[] = [];
  const warnings: string[] = [];
  const seenKeys = new Set<string>();

  let checked = 0;
  let verified = 0;
  let rejected = 0;
  let rawSubtotal = 0;
  let rawTaxOrFees = 0;

  for (const candidate of args.candidates) {
    checked += 1;
    const priceCheck = verifyPriceInSource(
      candidate.amount,
      candidate.quote,
      args.sourceText,
    );
    if (!priceCheck.verified) {
      rejected += 1;
      continue;
    }

    verified += 1;
    const dedupeKey = `${normalizeForMatch(candidate.label)}::${round2(candidate.amount).toFixed(2)}`;
    const isDuplicate = seenKeys.has(dedupeKey);
    seenKeys.add(dedupeKey);

    let flag: string | undefined;
    if (isDuplicate) {
      flag = "duplicate";
      warnings.push(
        `Possible duplicate line item: "${candidate.label}" ($${candidate.amount.toFixed(2)}).`,
      );
    } else {
      const feeHit = SUSPICIOUS_FEE_PATTERNS.find((p) =>
        p.regex.test(candidate.label),
      );
      if (feeHit) {
        flag = `suspicious_fee:${feeHit.label}`;
        warnings.push(
          `Suspicious fee flagged (${feeHit.label}): "${candidate.label}" ($${candidate.amount.toFixed(2)}).`,
        );
      }
    }

    const isTaxOrFee =
      candidate.isTaxOrFee ?? TAX_OR_FEE_LABEL_REGEX.test(candidate.label);
    if (isTaxOrFee) {
      rawTaxOrFees += candidate.amount;
    } else {
      rawSubtotal += candidate.amount;
    }

    items.push({
      label: candidate.label,
      amount: round2(candidate.amount),
      quote: candidate.quote,
      quoteVerified: true,
      ...(flag ? { flag } : {}),
    });
  }

  if (rejected > 0) {
    warnings.push(
      `Rejected ${rejected} unverified bill line ${rejected === 1 ? "item" : "items"} not backed by the source text.`,
    );
  }

  const computedSubtotal = round2(rawSubtotal);
  const taxOrFees = round2(rawTaxOrFees);
  const computedTotal = round2(computedSubtotal + taxOrFees);

  let mathStatus: "match" | "mismatch" | "estimated" = "estimated";
  let mathDelta = 0;

  if (
    typeof args.statedTotal === "number" &&
    Number.isFinite(args.statedTotal)
  ) {
    mathDelta = round2(args.statedTotal - computedTotal);
    if (Math.abs(mathDelta) <= 0.02) {
      mathStatus = "match";
    } else {
      mathStatus = "mismatch";
      warnings.push(
        `Bill total is off by $${Math.abs(mathDelta).toFixed(2)} compared to listed line items.`,
      );
    }
  }

  return {
    items,
    computedSubtotal,
    taxOrFees,
    mathStatus,
    mathDelta,
    warnings,
    stats: { checked, verified, rejected },
  };
}

export function computePromoAwareSavings(args: {
  currentAmount: number;
  currentCycle: BillingCycle;
  replacementPrice: number;
  replacementCycle: BillingCycle;
  promoTrap?: PromoTrap;
  switchingFee?: number;
}): {
  perPeriodSavings: number;
  annualizedSavings: number;
  effectiveAnnualCurrent: number;
  effectiveAnnualReplacement: number;
  warnings: string[];
} {
  const warnings: string[] = [];
  const switchingFee =
    typeof args.switchingFee === "number" && Number.isFinite(args.switchingFee)
      ? args.switchingFee
      : 0;

  const effectiveAnnualCurrent = round2(
    args.currentAmount * cycleMultiplier(args.currentCycle),
  );

  let effectiveAnnualReplacement: number;
  const trap = args.promoTrap;
  const applyMonthlyPromo =
    Boolean(trap) &&
    args.replacementCycle === "monthly" &&
    (trap!.quoteVerified || (trap!.promoMonths > 0 && trap!.promoMonths < 12));

  if (applyMonthlyPromo && trap) {
    const promoMonths = Math.max(0, Math.min(12, trap.promoMonths));
    const regularMonths = 12 - promoMonths;
    const annualBeforeFee =
      trap.promoPrice * promoMonths + trap.regularPrice * regularMonths;
    effectiveAnnualReplacement = round2(annualBeforeFee + switchingFee);
    const realMonthlyAvg = round2(annualBeforeFee / 12);
    warnings.push(
      `Promo trap: $${trap.promoPrice.toFixed(2)}/mo lasts ${promoMonths} months, then rises to $${trap.regularPrice.toFixed(2)}/mo (real 12-month average is $${realMonthlyAvg.toFixed(2)}/mo).`,
    );
  } else if (trap && trap.quoteVerified) {
    effectiveAnnualReplacement = round2(
      trap.promoPrice * cycleMultiplier(args.replacementCycle) + switchingFee,
    );
    warnings.push(
      `Introductory rate of $${trap.promoPrice.toFixed(2)} renews at $${trap.regularPrice.toFixed(2)} after ${trap.promoMonths} months.`,
    );
  } else {
    effectiveAnnualReplacement = round2(
      args.replacementPrice * cycleMultiplier(args.replacementCycle) +
        switchingFee,
    );
  }

  if (switchingFee > 0) {
    warnings.push(
      `Includes $${switchingFee.toFixed(2)} switching or setup fee in year-one cost.`,
    );
  }

  const annualizedSavings = round2(
    effectiveAnnualCurrent - effectiveAnnualReplacement,
  );
  const perPeriodSavings =
    args.currentCycle === "monthly"
      ? round2(annualizedSavings / 12)
      : annualizedSavings;

  return {
    perPeriodSavings,
    annualizedSavings,
    effectiveAnnualCurrent,
    effectiveAnnualReplacement,
    warnings,
  };
}

export function scoreReviewCredibility(
  rating?: number,
  reviewCount?: number,
): {
  credibility: ReviewCredibility;
  badge: string;
  warning?: string;
  bayesianScore: number;
} {
  if (
    rating == null ||
    !Number.isFinite(rating) ||
    reviewCount == null ||
    !Number.isFinite(reviewCount) ||
    reviewCount <= 0
  ) {
    return {
      credibility: "none",
      badge: "No reviews",
      warning: "No verified reviews available: verify before booking.",
      bayesianScore: PRIOR_MEAN_RATING,
    };
  }

  const bayesianScore = round3(
    (reviewCount * rating + PRIOR_REVIEW_WEIGHT * PRIOR_MEAN_RATING) /
      (reviewCount + PRIOR_REVIEW_WEIGHT),
  );

  if (reviewCount < 15) {
    const unit = reviewCount === 1 ? "review" : "reviews";
    return {
      credibility: "thin",
      badge: `Thin (${reviewCount} ${unit})`,
      warning: `Only ${reviewCount} ${unit}: verify before booking.`,
      bayesianScore,
    };
  }

  if (reviewCount <= 79) {
    return {
      credibility: "moderate",
      badge: `Moderate (${reviewCount} reviews)`,
      bayesianScore,
    };
  }

  return {
    credibility: "strong",
    badge: `Strong (${reviewCount} reviews)`,
    bayesianScore,
  };
}

export function haversineMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const miles = EARTH_RADIUS_MILES * c;
  return Math.round(miles * 10) / 10;
}

export function buildCallScript(args: {
  shopName: string;
  serviceSummary: string;
  currentTotal?: number;
  locationLabel?: string;
}): string {
  const shop = args.shopName.trim() || "there";
  const service =
    args.serviceSummary.trim().replace(/[.!?]+$/, "") || "this service";
  const fromPart = args.locationLabel?.trim()
    ? ` from ${args.locationLabel.trim()}`
    : "";
  const comparePart =
    typeof args.currentTotal === "number" &&
    Number.isFinite(args.currentTotal) &&
    args.currentTotal > 0
      ? ` I currently have a quote for $${args.currentTotal.toFixed(2)} and want to compare the total out-the-door price including all fees and taxes.`
      : " Can you give me the total out-the-door price including all fees and taxes?";

  return `Hi ${shop}, I am calling${fromPart} for a quote on ${service}.${comparePart} What is your earliest availability?`;
}

export function scrubPii(text: string): string {
  if (!text) return "";
  return text
    .replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      "[REDACTED_EMAIL]",
    )
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]")
    .replace(
      /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g,
      "[REDACTED_PHONE]",
    )
    .replace(
      /\b(?:\d{4}[\s-]\d{4}[\s-]\d{4}(?:[\s-]\d{1,4})?|\d{8,19})\b/g,
      "[REDACTED_ACCOUNT]",
    )
    .replace(
      /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,3}\s+(?:St|Street|Ave|Avenue|Blvd|Boulevard|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Way|Pl|Place|Cir|Circle|Pkwy|Parkway|Hwy|Highway|Ter|Terrace|Trl|Trail)\b\.?/gi,
      "[REDACTED_ADDRESS]",
    );
}

const CREDIBILITY_WEIGHT: Record<ReviewCredibility, number> = {
  strong: 3,
  moderate: 2,
  thin: 1,
  none: 0,
};

function optionEffectiveCredibility(opt: VerifiedOption): ReviewCredibility {
  if (opt.rating != null && opt.reviewCount != null) {
    return scoreReviewCredibility(opt.rating, opt.reviewCount).credibility;
  }
  return opt.reviewCredibility;
}

function optionTier(opt: VerifiedOption, credibility: ReviewCredibility): number {
  const savings = opt.annualizedSavings ?? opt.estimatedSavings ?? 0;
  if (opt.priceStatus === "verified_price" && savings > 0) {
    return 0;
  }
  if (
    opt.priceStatus === "call_for_quote" &&
    (credibility === "strong" || credibility === "moderate")
  ) {
    return 1;
  }
  if (opt.priceStatus === "verified_price") {
    return 2;
  }
  return 3;
}

export function rankOptions(options: VerifiedOption[]): VerifiedOption[] {
  const decorated = options.map((opt) => {
    const scored = scoreReviewCredibility(opt.rating, opt.reviewCount);
    const credibility = optionEffectiveCredibility(opt);
    const savings = opt.annualizedSavings ?? opt.estimatedSavings ?? 0;
    const distance =
      typeof opt.distanceMiles === "number" &&
      Number.isFinite(opt.distanceMiles)
        ? opt.distanceMiles
        : Number.POSITIVE_INFINITY;

    return {
      opt,
      tier: optionTier(opt, credibility),
      credWeight: CREDIBILITY_WEIGHT[credibility],
      bayesian: scored.bayesianScore,
      savings,
      distance,
      reviewCount: opt.reviewCount ?? 0,
    };
  });

  decorated.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;

    if (a.tier === 0) {
      // Verified cheaper options: savings plus credibility tie-lift
      const scoreA = a.savings + a.credWeight * 15;
      const scoreB = b.savings + b.credWeight * 15;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.savings !== a.savings) return b.savings - a.savings;
      if (b.bayesian !== a.bayesian) return b.bayesian - a.bayesian;
      if (a.distance !== b.distance) return a.distance - b.distance;
      return a.opt.id.localeCompare(b.opt.id);
    }

    if (a.tier === 1) {
      // High-credibility local call_for_quote gems: Bayesian score and proximity
      const distPenaltyA = Number.isFinite(a.distance)
        ? Math.min(a.distance, 50) * 0.005
        : 0.25;
      const distPenaltyB = Number.isFinite(b.distance)
        ? Math.min(b.distance, 50) * 0.005
        : 0.25;
      const gemA = a.bayesian - distPenaltyA;
      const gemB = b.bayesian - distPenaltyB;
      if (gemB !== gemA) return gemB - gemA;
      if (b.bayesian !== a.bayesian) return b.bayesian - a.bayesian;
      if (a.distance !== b.distance) return a.distance - b.distance;
      if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
      return a.opt.id.localeCompare(b.opt.id);
    }

    if (a.tier === 2) {
      if (b.savings !== a.savings) return b.savings - a.savings;
      if (b.bayesian !== a.bayesian) return b.bayesian - a.bayesian;
      return a.opt.id.localeCompare(b.opt.id);
    }

    // Tier 3: thin or unreviewed call_for_quote options
    if (b.credWeight !== a.credWeight) return b.credWeight - a.credWeight;
    if (b.bayesian !== a.bayesian) return b.bayesian - a.bayesian;
    if (a.distance !== b.distance) return a.distance - b.distance;
    return a.opt.id.localeCompare(b.opt.id);
  });

  return decorated.map((entry) => entry.opt);
}
