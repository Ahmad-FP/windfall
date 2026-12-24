import { RateLimiter } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { rankOptions, scrubPii } from "./lib/verify";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const rateLimiter = new RateLimiter(components.rateLimiter, {
  globalLiveAudits: { kind: "fixed window", rate: 60, period: DAY },
  clientLiveAudits: { kind: "token bucket", rate: 8, period: HOUR, capacity: 4 },
  globalImageOcr: { kind: "fixed window", rate: 40, period: DAY },
  voiceTokens: { kind: "fixed window", rate: 120, period: DAY },
  globalUrlChecks: { kind: "fixed window", rate: 60, period: DAY },
  urlChecks: { kind: "token bucket", rate: 10, period: HOUR, capacity: 4 },
});

function makeShareCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

const locationValidator = v.object({
  label: v.string(),
  lat: v.optional(v.number()),
  lng: v.optional(v.number()),
  source: v.union(v.literal("typed"), v.literal("pin"), v.literal("gps"), v.literal("sample")),
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const createAudit = mutation({
  args: {
    rawInput: v.string(),
    inputMode: v.union(v.literal("text"), v.literal("voice"), v.literal("image"), v.literal("sample")),
    location: locationValidator,
    imageStorageId: v.optional(v.id("_storage")),
    clientKey: v.string(),
  },
  handler: async (ctx, args) => {
    const trimmedInput = args.rawInput.trim();
    if (!trimmedInput && !args.imageStorageId) {
      throw new Error("Describe your bill, speak it, or attach a bill image first.");
    }

    const locationLabel = args.location.label.trim() || "United States";
    const safeClientKey = args.clientKey.slice(0, 64) || "anonymous";

    const globalStatus = await rateLimiter.limit(ctx, "globalLiveAudits");
    if (!globalStatus.ok) {
      throw new Error("Daily public demo budget reached. Try again tomorrow or explore a saved sample audit.");
    }

    if (args.imageStorageId) {
      const ocrStatus = await rateLimiter.limit(ctx, "globalImageOcr");
      if (!ocrStatus.ok) {
        throw new Error("Daily image OCR budget reached. You can still type or speak your bill.");
      }
    }

    const clientStatus = await rateLimiter.limit(ctx, "clientLiveAudits", {
      key: safeClientKey,
    });
    if (!clientStatus.ok) {
      throw new Error("Too many searches in a short window. Wait a few minutes before running another live audit.");
    }

    const now = Date.now();
    const shareCode = makeShareCode();
    const auditId = await ctx.db.insert("audits", {
      shareCode,
      status: "queued",
      statusMessage: "Starting live audit...",
      inputMode: args.inputMode,
      rawInput: trimmedInput.slice(0, 4000),
      imageStorageId: args.imageStorageId,
      location: {
        label: locationLabel.slice(0, 120),
        lat: args.location.lat,
        lng: args.location.lng,
        source: args.location.source,
      },
      options: [],
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.pipeline.runAuditPipeline, {
      auditId,
    });

    return { auditId, shareCode };
  },
});

export const checkExtraProviderUrl = mutation({
  args: {
    shareCode: v.string(),
    url: v.string(),
    clientKey: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanedUrl = args.url.trim();
    if (!/^https?:\/\//i.test(cleanedUrl)) {
      throw new Error("Enter a full URL starting with http:// or https://");
    }

    const audit = await ctx.db
      .query("audits")
      .withIndex("by_share_code", (q) => q.eq("shareCode", args.shareCode))
      .unique();
    if (!audit) {
      throw new Error("Audit not found.");
    }

    const globalUrlStatus = await rateLimiter.limit(ctx, "globalUrlChecks");
    if (!globalUrlStatus.ok) {
      throw new Error("Daily custom URL verification budget reached. Try again tomorrow.");
    }

    const status = await rateLimiter.limit(ctx, "urlChecks", {
      key: args.clientKey.slice(0, 64) || "anonymous",
    });
    if (!status.ok) {
      throw new Error("Rate limit reached for custom URL checks. Wait a few minutes.");
    }

    await ctx.db.patch(audit._id, {
      statusMessage: `Checking live prices on ${cleanedUrl}...`,
      updatedAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.pipeline.checkSingleProviderUrl, {
      auditId: audit._id,
      url: cleanedUrl,
    });

    return { scheduled: true };
  },
});

export const getAuditByShareCode = query({
  args: { shareCode: v.string() },
  handler: async (ctx, args) => {
    const audit = await ctx.db
      .query("audits")
      .withIndex("by_share_code", (q) => q.eq("shareCode", args.shareCode))
      .unique();
    if (!audit) return null;
    const imageUrl = audit.imageStorageId
      ? await ctx.storage.getUrl(audit.imageStorageId)
      : null;
    return { ...audit, imageUrl };
  },
});

export const getLatestShowcase = query({
  args: {},
  handler: async (ctx) => {
    const flagged = await ctx.db
      .query("audits")
      .withIndex("by_sample", (q) => q.eq("isSampleShowcase", true))
      .order("desc")
      .first();
    if (flagged && flagged.status === "completed") {
      return flagged;
    }
    const recent = await ctx.db
      .query("audits")
      .withIndex("by_created_at")
      .order("desc")
      .take(10);
    return recent.find((a) => a.status === "completed") ?? null;
  },
});

export const listRecentAudits = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("audits")
      .withIndex("by_created_at")
      .order("desc")
      .take(Math.min(12, args.limit ?? 6));
    return items
      .filter((a) => a.status === "completed")
      .map((a) => ({
        shareCode: a.shareCode,
        serviceSummary: a.billAudit?.serviceSummary ?? a.rawInput.slice(0, 80),
        locationLabel: a.location.label,
        bestSavingsLabel: a.bestSavingsLabel ?? null,
        optionCount: a.options.length,
        createdAt: a.createdAt,
      }));
  },
});

export const getUsageBudget = query({
  args: {},
  handler: async () => {
    return {
      dailyAuditLimit: 60,
      hourlyClientLimit: 8,
      dailyVoiceTokenLimit: 120,
      tregMaxCostUsdPerCall: 0.01,
    };
  },
});

export const getAuditInternal = internalQuery({
  args: { auditId: v.id("audits") },
  handler: async (ctx, args) => {
    const audit = await ctx.db.get(args.auditId);
    if (!audit) return null;
    const imageUrl = audit.imageStorageId
      ? await ctx.storage.getUrl(audit.imageStorageId)
      : null;
    return { ...audit, imageUrl };
  },
});

export const consumeVoiceTokenLimit = internalMutation({
  args: { clientKey: v.string() },
  handler: async (ctx) => {
    const status = await rateLimiter.limit(ctx, "voiceTokens");
    if (!status.ok) {
      throw new Error("Daily voice transcription budget reached. You can still type or attach a bill.");
    }
    return { ok: true };
  },
});

export const updateStage = internalMutation({
  args: {
    auditId: v.id("audits"),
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
    extractedSourceText: v.optional(v.string()),
    billAudit: v.optional(v.any()),
    options: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const patch: Record<string, unknown> = {
      status: args.status,
      statusMessage: args.statusMessage,
      updatedAt: Date.now(),
    };
    if (args.extractedSourceText !== undefined) {
      patch.extractedSourceText = args.extractedSourceText;
    }
    if (args.billAudit !== undefined) {
      patch.billAudit = args.billAudit;
    }
    if (args.options !== undefined) {
      patch.options = args.options;
    }
    await ctx.db.patch(args.auditId, patch);
  },
});

export const completeAudit = internalMutation({
  args: {
    auditId: v.id("audits"),
    statusMessage: v.string(),
    billAudit: v.any(),
    options: v.any(),
    verificationStats: v.any(),
    bestSavings: v.optional(v.number()),
    bestSavingsLabel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.auditId, {
      status: "completed",
      statusMessage: args.statusMessage,
      billAudit: args.billAudit,
      options: args.options,
      verificationStats: args.verificationStats,
      bestSavings: args.bestSavings,
      bestSavingsLabel: args.bestSavingsLabel,
      updatedAt: Date.now(),
    });
  },
});

export const appendVerifiedOption = internalMutation({
  args: {
    auditId: v.id("audits"),
    option: v.any(),
    priceCheckedDelta: v.number(),
    priceVerifiedDelta: v.number(),
    priceRejectedDelta: v.number(),
    injectionBlockedDelta: v.number(),
    providerUsed: v.string(),
  },
  handler: async (ctx, args) => {
    const audit = await ctx.db.get(args.auditId);
    if (!audit) return;

    const existing = audit.options.filter((o) => o.id !== args.option.id);
    const merged = rankOptions([...existing, args.option]);

    let bestSavings = audit.bestSavings;
    let bestSavingsLabel = audit.bestSavingsLabel;
    for (const opt of merged) {
      const sav = opt.annualizedSavings ?? opt.estimatedSavings ?? 0;
      if (sav > (bestSavings ?? 0)) {
        bestSavings = sav;
        bestSavingsLabel =
          opt.billingCycle === "monthly"
            ? `Save $${Math.round(sav)}/yr`
            : `Save $${Math.round(sav)}`;
      }
    }

    const prevStats = audit.verificationStats ?? {
      billQuotesChecked: 0,
      billQuotesVerified: 0,
      billQuotesRejected: 0,
      priceQuotesChecked: 0,
      priceQuotesVerified: 0,
      priceQuotesRejected: 0,
      injectionAttemptsBlocked: 0,
      providersUsed: [],
      durationMs: 0,
    };

    const providersUsed = prevStats.providersUsed.includes(args.providerUsed)
      ? prevStats.providersUsed
      : [...prevStats.providersUsed, args.providerUsed];

    await ctx.db.patch(args.auditId, {
      options: merged,
      bestSavings,
      bestSavingsLabel,
      statusMessage: `Checked ${args.option.name}.`,
      verificationStats: {
        ...prevStats,
        priceQuotesChecked: prevStats.priceQuotesChecked + args.priceCheckedDelta,
        priceQuotesVerified: prevStats.priceQuotesVerified + args.priceVerifiedDelta,
        priceQuotesRejected: prevStats.priceQuotesRejected + args.priceRejectedDelta,
        injectionAttemptsBlocked:
          prevStats.injectionAttemptsBlocked + args.injectionBlockedDelta,
        providersUsed,
      },
      updatedAt: Date.now(),
    });
  },
});

export const failAudit = internalMutation({
  args: {
    auditId: v.id("audits"),
    errorMessage: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.auditId, {
      status: "failed",
      statusMessage: "Audit stopped with an error.",
      errorMessage: scrubPii(args.errorMessage).slice(0, 400),
      updatedAt: Date.now(),
    });
  },
});

export const markShowcase = internalMutation({
  args: { shareCode: v.string(), enabled: v.boolean() },
  handler: async (ctx, args) => {
    const audit = await ctx.db
      .query("audits")
      .withIndex("by_share_code", (q) => q.eq("shareCode", args.shareCode))
      .unique();
    if (!audit) throw new Error("Audit not found");
    await ctx.db.patch(audit._id, { isSampleShowcase: args.enabled });
    return { shareCode: audit.shareCode, isSampleShowcase: args.enabled };
  },
});
