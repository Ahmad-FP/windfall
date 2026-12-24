export type BillingCycle = "one_time" | "monthly" | "annual";
export type InputMode = "text" | "voice" | "image" | "sample";
export type LocationSource = "typed" | "pin" | "gps" | "sample";
export type AuditStatus =
  | "queued"
  | "reading_bill"
  | "searching_local"
  | "checking_prices"
  | "verifying"
  | "completed"
  | "failed";

export interface LocationInput {
  label: string;
  lat?: number;
  lng?: number;
  source: LocationSource;
}

export interface BillLineItem {
  label: string;
  amount: number;
  quote: string;
  quoteVerified: boolean;
  flag?: string;
}

export interface OcrMetadata {
  provider: "daytona_ppocr" | "gemini_vision";
  engine?: string;
  ocrVersion?: string;
  avgConfidence?: number;
  elapsedMs?: number;
  lineCount?: number;
}

export interface BillAudit {
  merchant?: string;
  serviceSummary: string;
  category: string;
  billingCycle: BillingCycle;
  currency: string;
  statedTotal?: number;
  computedSubtotal: number;
  taxOrFees: number;
  mathStatus: "match" | "mismatch" | "estimated";
  mathDelta: number;
  items: BillLineItem[];
  warnings: string[];
  searchQueryLocal: string;
  searchQueryWeb: string;
  ocrMeta?: OcrMetadata;
}

export interface PromoTrap {
  promoPrice: number;
  promoMonths: number;
  regularPrice: number;
  quote: string;
  quoteVerified: boolean;
}

export type ReviewCredibility = "strong" | "moderate" | "thin" | "none";

export interface VerifiedOption {
  id: string;
  name: string;
  sourceType: "local_maps" | "web_price" | "browser_verified";
  address?: string;
  phone?: string;
  website?: string;
  mapsUrl?: string;
  lat?: number;
  lng?: number;
  distanceMiles?: number;
  rating?: number;
  reviewCount?: number;
  reviewCredibility: ReviewCredibility;
  priceStatus: "verified_price" | "call_for_quote";
  verifiedPrice?: number;
  billingCycle: BillingCycle;
  promoTrap?: PromoTrap;
  terms?: string;
  estimatedSavings?: number;
  annualizedSavings?: number;
  priceQuote?: string;
  priceQuoteSourceUrl?: string;
  reviewHighlights: string[];
  caveats: string[];
  callScript: string;
  scrapedAt: number;
}

export interface VerificationStats {
  billQuotesChecked: number;
  billQuotesVerified: number;
  billQuotesRejected: number;
  priceQuotesChecked: number;
  priceQuotesVerified: number;
  priceQuotesRejected: number;
  injectionAttemptsBlocked: number;
  providersUsed: string[];
  durationMs: number;
}

export interface RawBillItemCandidate {
  label: string;
  amount: number;
  quote: string;
  isTaxOrFee?: boolean;
}

export interface RawPriceClaimCandidate {
  price: number;
  billingCycle: BillingCycle;
  quote: string;
  promoPrice?: number;
  promoMonths?: number;
  regularPrice?: number;
  promoQuote?: string;
  terms?: string;
  caveats?: string[];
}
