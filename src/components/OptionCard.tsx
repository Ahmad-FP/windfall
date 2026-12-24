import { useState, type MouseEvent } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  Phone,
  Quote,
  Star,
} from "lucide-react";
import type {
  BillingCycle,
  ReviewCredibility,
  VerifiedOption,
} from "../../convex/lib/types";

export interface OptionCardProps {
  option: VerifiedOption;
  currentTotal?: number;
  currentCycle?: BillingCycle;
  selected?: boolean;
  onSelect?: () => void;
  rank?: number;
}

function formatMoney(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function formatCycleSuffix(cycle: BillingCycle): string {
  if (cycle === "monthly") return "/mo";
  if (cycle === "annual") return "/yr";
  return "";
}

function sanitizeHttpUrl(url?: string): string | null {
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

function getCredibilityBadge(
  credibility: ReviewCredibility,
  reviewCount?: number
): { label: string; className: string } {
  if (credibility === "strong") {
    return {
      label: "Strong reviews",
      className: "bg-[#DCFCE7] text-[#166534] border-[#166534]/20",
    };
  }
  if (credibility === "moderate") {
    return {
      label: "Moderate reviews",
      className: "bg-[#FAF8F4] text-[#57534E] border-[#E7E2D8]",
    };
  }
  if (credibility === "thin") {
    const countNote =
      typeof reviewCount === "number" ? ` (${reviewCount} total)` : " (< 15)";
    return {
      label: `Thin reviews${countNote}`,
      className: "bg-[#FEF3C7] text-[#92400E] border-[#92400E]/25",
    };
  }
  return {
    label: "No Google reviews",
    className: "bg-[#FAF8F4] text-[#57534E] border-[#E7E2D8]",
  };
}

function formatSourceType(sourceType: VerifiedOption["sourceType"]): string {
  if (sourceType === "local_maps") return "Local shop";
  if (sourceType === "browser_verified") return "Live page check";
  return "Web price";
}

function cleanHighlightText(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*$/g, "$1")
    .replace(/[#*_~`\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function OptionCard({
  option,
  currentTotal,
  currentCycle,
  selected = false,
  onSelect,
  rank,
}: OptionCardProps) {
  const [quoteExpanded, setQuoteExpanded] = useState(false);
  const [scriptExpanded, setScriptExpanded] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const isVerifiedPrice =
    option.priceStatus === "verified_price" &&
    typeof option.verifiedPrice === "number";

  const derivedSavings =
    typeof option.estimatedSavings === "number"
      ? option.estimatedSavings
      : isVerifiedPrice &&
          typeof currentTotal === "number" &&
          (!currentCycle || currentCycle === option.billingCycle)
        ? currentTotal - (option.verifiedPrice as number)
        : undefined;

  const hasPositiveSavings =
    typeof derivedSavings === "number" && derivedSavings > 0.01;

  const credibility = getCredibilityBadge(
    option.reviewCredibility,
    option.reviewCount
  );

  const showCredibility =
    option.sourceType === "local_maps" ||
    (typeof option.rating === "number" && Number.isFinite(option.rating));

  const cleanHighlights = option.reviewHighlights
    .map(cleanHighlightText)
    .filter((line) => line.length >= 4);

  const safeWebsite = sanitizeHttpUrl(option.website);
  const safeMapsUrl = sanitizeHttpUrl(option.mapsUrl);
  const safeSourceUrl = sanitizeHttpUrl(option.priceQuoteSourceUrl);

  const stopBubble = (event: MouseEvent) => {
    event.stopPropagation();
  };

  const handleCopyScript = async (event: MouseEvent) => {
    event.stopPropagation();
    if (!option.callScript) return;
    try {
      await navigator.clipboard.writeText(option.callScript);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const promoYearAvg = option.promoTrap
    ? (option.promoTrap.promoPrice * Math.min(12, option.promoTrap.promoMonths) +
        option.promoTrap.regularPrice *
          Math.max(0, 12 - option.promoTrap.promoMonths)) /
      12
    : null;

  return (
    <article
      onClick={onSelect}
      className={`rounded-2xl border bg-[#FFFFFF] p-4 transition-colors sm:p-5 ${
        onSelect ? "cursor-pointer" : ""
      } ${
        selected
          ? "border-[#181715] ring-2 ring-[#181715]/15"
          : "border-[#E7E2D8] hover:border-[#57534E]/60"
      }`}
    >
      {/* Top badges row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {typeof rank === "number" && (
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-[#E7E2D8] bg-[#FAF8F4] px-1.5 font-mono text-xs font-semibold text-[#181715]">
              #{rank}
            </span>
          )}

          {isVerifiedPrice ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#166534]/25 bg-[#DCFCE7] px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide text-[#166534]">
              <CheckCircle2 className="h-3 w-3" />
              VERIFIED PRICE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#92400E]/25 bg-[#FEF3C7] px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide text-[#92400E]">
              <Phone className="h-3 w-3" />
              CALL TO CONFIRM
            </span>
          )}

          <span className="text-xs font-medium text-[#57534E]">
            {formatSourceType(option.sourceType)}
          </span>
        </div>

        {typeof option.distanceMiles === "number" &&
          Number.isFinite(option.distanceMiles) && (
            <span className="inline-flex items-center gap-1 font-mono text-xs text-[#57534E]">
              <MapPin className="h-3.5 w-3.5" />
              {option.distanceMiles.toFixed(1)} mi
            </span>
          )}
      </div>

      {/* Main content row: Provider info + Price column */}
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-lg font-semibold leading-snug text-[#181715]">
            {option.name}
          </h3>

          {option.address && (
            <p className="mt-0.5 text-xs text-[#57534E]">{option.address}</p>
          )}

          {/* Rating & credibility */}
          {showCredibility && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {typeof option.rating === "number" &&
                Number.isFinite(option.rating) && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#181715]">
                    <Star className="h-3.5 w-3.5 fill-[#92400E] text-[#92400E]" />
                    {option.rating.toFixed(1)}
                    {typeof option.reviewCount === "number" && (
                      <span className="font-sans font-normal text-[#57534E]">
                        ({option.reviewCount}{" "}
                        {option.reviewCount === 1 ? "review" : "reviews"})
                      </span>
                    )}
                  </span>
                )}

              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${credibility.className}`}
              >
                {option.reviewCredibility === "thin" && (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {credibility.label}
              </span>
            </div>
          )}
        </div>

        {/* Price and savings callout */}
        <div className="shrink-0 sm:text-right">
          {isVerifiedPrice ? (
            <>
              <div className="font-mono text-2xl font-bold text-[#181715]">
                {formatMoney(option.verifiedPrice as number)}
                <span className="text-sm font-medium text-[#57534E]">
                  {formatCycleSuffix(option.billingCycle)}
                </span>
              </div>

              {hasPositiveSavings && (
                <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 font-mono text-xs font-semibold text-[#166534]">
                  Save {formatMoney(derivedSavings as number)}
                  {formatCycleSuffix(option.billingCycle)}
                  {typeof option.annualizedSavings === "number" &&
                    option.annualizedSavings > 0 &&
                    option.billingCycle === "monthly" && (
                      <span>
                        ({formatMoney(option.annualizedSavings)}/yr)
                      </span>
                    )}
                </div>
              )}
            </>
          ) : (
            <div className="font-mono text-sm font-semibold text-[#92400E]">
              Unpublished rate
            </div>
          )}
        </div>
      </div>

      {/* Promo trap warning */}
      {option.promoTrap && (
        <div className="mt-3.5 rounded-xl border border-[#991B1B]/30 bg-[#FEE2E2] p-3 text-[#991B1B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wide">
              <AlertTriangle className="h-3.5 w-3.5" />
              PROMO TRAP
            </span>
            {promoYearAvg !== null && (
              <span className="font-mono text-xs font-semibold">
                12-mo avg: {formatMoney(promoYearAvg)}/mo
              </span>
            )}
          </div>

          <p className="mt-1.5 text-xs leading-relaxed">
            Introductory rate of{" "}
            <span className="font-mono font-semibold">
              {formatMoney(option.promoTrap.promoPrice)}/mo
            </span>{" "}
            lasts {option.promoTrap.promoMonths}{" "}
            {option.promoTrap.promoMonths === 1 ? "month" : "months"}, then
            jumps to{" "}
            <span className="font-mono font-semibold">
              {formatMoney(option.promoTrap.regularPrice)}/mo
            </span>
            .
          </p>

          {option.promoTrap.quote && (
            <p className="mt-1.5 rounded border border-[#991B1B]/20 bg-[#FFFFFF]/70 px-2.5 py-1.5 font-mono text-[11px] text-[#991B1B]">
              &ldquo;{option.promoTrap.quote}&rdquo;
            </p>
          )}
        </div>
      )}

      {/* Review highlights and caveats */}
      {(cleanHighlights.length > 0 || option.caveats.length > 0) && (
        <div className="mt-3.5 space-y-2 border-t border-[#E7E2D8] pt-3">
          {cleanHighlights.length > 0 && (
            <ul className="space-y-1 text-xs text-[#181715]">
              {cleanHighlights.map((highlight, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#166534]" />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          )}

          {option.caveats.length > 0 && (
            <ul className="space-y-1 text-xs text-[#92400E]">
              {option.caveats.map((caveat, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#92400E]" />
                  <span>{caveat}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Expandable verbatim proof quote */}
      {option.priceQuote && (
        <div className="mt-3 border-t border-[#E7E2D8] pt-3" onClick={stopBubble}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setQuoteExpanded((prev) => !prev)}
              aria-expanded={quoteExpanded}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#181715] transition-colors hover:text-[#57534E]"
            >
              <Quote className="h-3.5 w-3.5" />
              {quoteExpanded ? "Hide verbatim proof" : "Verbatim price proof"}
              {quoteExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {safeSourceUrl && (
              <a
                href={safeSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#166534] underline underline-offset-2 hover:opacity-80"
              >
                Source page
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {quoteExpanded && (
            <div className="mt-2 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2 font-mono text-xs leading-relaxed text-[#181715]">
              &ldquo;{option.priceQuote}&rdquo;
            </div>
          )}
        </div>
      )}

      {/* Contact links & call script drawer */}
      <div
        className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E2D8] pt-3"
        onClick={stopBubble}
      >
        <div className="flex flex-wrap items-center gap-2">
          {option.phone && (
            <a
              href={`tel:${option.phone.replace(/[^\d+]/g, "")}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-2.5 py-1.5 font-mono text-xs font-medium text-[#181715] transition-colors hover:border-[#181715]"
            >
              <Phone className="h-3.5 w-3.5" />
              {option.phone}
            </a>
          )}

          {safeMapsUrl && (
            <a
              href={safeMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-medium text-[#181715] transition-colors hover:border-[#181715]"
            >
              <MapPin className="h-3.5 w-3.5" />
              Maps
            </a>
          )}

          {safeWebsite && (
            <a
              href={safeWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-medium text-[#181715] transition-colors hover:border-[#181715]"
            >
              <Globe className="h-3.5 w-3.5" />
              Website
            </a>
          )}
        </div>

        {option.callScript && (
          <button
            type="button"
            onClick={() => setScriptExpanded((prev) => !prev)}
            aria-expanded={scriptExpanded}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              option.priceStatus === "call_for_quote"
                ? "border-[#92400E]/35 bg-[#FEF3C7] text-[#92400E] hover:border-[#92400E]"
                : "border-[#E7E2D8] bg-[#FAF8F4] text-[#181715] hover:border-[#181715]"
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            Call script
            {scriptExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {scriptExpanded && option.callScript && (
        <div
          className="mt-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-3"
          onClick={stopBubble}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              What to ask on the phone
            </span>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1 rounded-md border border-[#E7E2D8] bg-[#FFFFFF] px-2 py-1 text-xs font-semibold text-[#181715] transition-colors hover:border-[#181715]"
            >
              {copiedScript ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#166534]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy script
                </>
              )}
            </button>
          </div>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[#181715]">
            {option.callScript}
          </p>
        </div>
      )}
    </article>
  );
}
