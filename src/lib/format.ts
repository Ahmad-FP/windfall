import type { BillingCycle, VerifiedOption } from "../../convex/lib/types";

export function cleanText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*$/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/[#*_~`\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatMoney(amount: number): string {
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatWholeMoney(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatCycleUnit(cycle: BillingCycle): string {
  if (cycle === "monthly") return "/mo";
  if (cycle === "annual") return "/yr";
  return "";
}

export function formatCycleColumn(cycle: BillingCycle): string {
  if (cycle === "monthly") return "Monthly";
  if (cycle === "annual") return "Yearly";
  return "Price";
}

export function sanitizeHttpUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getEffectivePrice(option: VerifiedOption): {
  headlinePrice?: number;
  teaserPrice?: number;
} {
  if (
    option.priceStatus !== "verified_price" ||
    typeof option.verifiedPrice !== "number"
  ) {
    return {};
  }
  if (option.promoTrap) {
    const months = Math.min(12, Math.max(1, option.promoTrap.promoMonths));
    const avg =
      (option.promoTrap.promoPrice * months +
        option.promoTrap.regularPrice * (12 - months)) /
      12;
    return {
      headlinePrice: Math.round(avg * 100) / 100,
      teaserPrice: option.promoTrap.promoPrice,
    };
  }
  return { headlinePrice: option.verifiedPrice };
}

function compactDollars(n: number): string {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export function getOptionTerms(option: VerifiedOption): {
  text: string;
  isTrap: boolean;
} {
  if (option.promoTrap) {
    const p = compactDollars(option.promoTrap.promoPrice);
    const r = compactDollars(option.promoTrap.regularPrice);
    const m = option.promoTrap.promoMonths;
    return {
      text: `${p} for ${m} mo, then ${r}`,
      isTrap: true,
    };
  }

  if (option.terms && option.terms.trim()) {
    return { text: option.terms.trim(), isTrap: false };
  }

  const quote = cleanText(option.priceQuote || "");
  if (!quote) return { text: "", isTrap: false };

  const upfrontMatch = quote.match(
    /(\d+)\s+months?\s+(?:are\s+)?(?:paid\s+)?(?:upfront|prepaid|in\s+advance)/i
  );
  if (upfrontMatch) {
    return { text: `${upfrontMatch[1]} mo prepaid`, isTrap: false };
  }

  if (/\b(?:paid|billed)\s+annually\b/i.test(quote)) {
    return { text: "Paid yearly", isTrap: false };
  }

  const yearMatch = quote.match(/\bfor\s+(\d+)\s*(?:yr|year)s?\b/i);
  if (yearMatch) {
    const n = Number(yearMatch[1]);
    return { text: `${n} yr rate`, isTrap: false };
  }

  if (/taxes\s+and\s+fees\s+included/i.test(quote)) {
    return { text: "Taxes included", isTrap: false };
  }

  return { text: "", isTrap: false };
}
