import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const billLineItem = v.object({
  label: v.string(),
  amount: v.number(),
  quote: v.string(),
  quoteVerified: v.boolean(),
  flag: v.optional(v.string()),
});

const billAuditValidator = v.object({
  merchant: v.optional(v.string()),
  serviceSummary: v.string(),
  category: v.string(),
  billingCycle: v.union(v.literal("one_time"), v.literal("monthly"), v.literal("annual")),
  currency: v.string(),
  statedTotal: v.optional(v.number()),
  computedSubtotal: v.number(),
  taxOrFees: v.number(),
  mathStatus: v.union(v.literal("match"), v.literal("mismatch"), v.literal("estimated")),
  mathDelta: v.number(),
  items: v.array(billLineItem),
  warnings: v.array(v.string()),
  searchQueryLocal: v.string(),
  searchQueryWeb: v.string(),
  ocrMeta: v.optional(
    v.object({
      provider: v.union(v.literal("daytona_ppocr"), v.literal("gemini_vision")),
      engine: v.optional(v.string()),
      ocrVersion: v.optional(v.string()),
      avgConfidence: v.optional(v.number()),
      elapsedMs: v.optional(v.number()),
      lineCount: v.optional(v.number()),
    })
  ),
});

const optionValidator = v.object({
  id: v.string(),
  name: v.string(),
  sourceType: v.union(v.literal("local_maps"), v.literal("web_price"), v.literal("browser_verified")),
  address: v.optional(v.string()),
  phone: v.optional(v.string()),
  website: v.optional(v.string()),
  mapsUrl: v.optional(v.string()),
  lat: v.optional(v.number()),
  lng: v.optional(v.number()),
  distanceMiles: v.optional(v.number()),
  rating: v.optional(v.number()),
  reviewCount: v.optional(v.number()),
  reviewCredibility: v.union(v.literal("strong"), v.literal("moderate"), v.literal("thin"), v.literal("none")),
  priceStatus: v.union(v.literal("verified_price"), v.literal("call_for_quote")),
  verifiedPrice: v.optional(v.number()),
  billingCycle: v.union(v.literal("one_time"), v.literal("monthly"), v.literal("annual")),
  promoTrap: v.optional(
    v.object({
      promoPrice: v.number(),
      promoMonths: v.number(),
      regularPrice: v.number(),
      quote: v.string(),
      quoteVerified: v.boolean(),
    })
  ),
  terms: v.optional(v.string()),
  estimatedSavings: v.optional(v.number()),
  annualizedSavings: v.optional(v.number()),
  priceQuote: v.optional(v.string()),
  priceQuoteSourceUrl: v.optional(v.string()),
  reviewHighlights: v.array(v.string()),
  caveats: v.array(v.string()),
  callScript: v.string(),
  scrapedAt: v.number(),
});

export default defineSchema({
  audits: defineTable({
    shareCode: v.string(),
    status: v.union(
      v.literal("queued"),
      v.literal("reading_bill"),
      v.literal("searching_local"),
      v.literal("checking_prices"),
      v.literal("verifying"),
      v.literal("completed"),
      v.literal("failed")
    ),
    statusMessage: v.string(),
    inputMode: v.union(v.literal("text"), v.literal("voice"), v.literal("image"), v.literal("sample")),
    rawInput: v.string(),
    extractedSourceText: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    location: v.object({
      label: v.string(),
      lat: v.optional(v.number()),
      lng: v.optional(v.number()),
      source: v.union(v.literal("typed"), v.literal("pin"), v.literal("gps"), v.literal("sample")),
    }),
    billAudit: v.optional(billAuditValidator),
    options: v.array(optionValidator),
    verificationStats: v.optional(
      v.object({
        billQuotesChecked: v.number(),
        billQuotesVerified: v.number(),
        billQuotesRejected: v.number(),
        priceQuotesChecked: v.number(),
        priceQuotesVerified: v.number(),
        priceQuotesRejected: v.number(),
        injectionAttemptsBlocked: v.number(),
        providersUsed: v.array(v.string()),
        durationMs: v.number(),
      })
    ),
    bestSavings: v.optional(v.number()),
    bestSavingsLabel: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    isSampleShowcase: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_share_code", ["shareCode"])
    .index("by_created_at", ["createdAt"])
    .index("by_sample", ["isSampleShowcase"]),
});
