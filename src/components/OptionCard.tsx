import { useState, type MouseEvent } from "react";
import { Check, Copy, MessageSquareText } from "lucide-react";
import type { BillingCycle, VerifiedOption } from "../../convex/lib/types";
import {
  cleanText,
  formatCycleColumn,
  formatMoney,
  getEffectivePrice,
  getOptionTerms,
  sanitizeHttpUrl,
} from "../lib/format";

export interface OptionCardProps {
  option: VerifiedOption;
  currentTotal?: number;
  currentCycle?: BillingCycle;
  selected?: boolean;
  onSelect?: () => void;
  rank?: number;
  isBestDeal?: boolean;
  mode: "priced" | "local";
}

export function OptionCard({
  option,
  currentTotal,
  currentCycle,
  selected = false,
  onSelect,
  rank,
  isBestDeal = false,
  mode,
}: OptionCardProps) {
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const { headlinePrice, teaserPrice } = getEffectivePrice(option);
  const terms = getOptionTerms(option);
  const safeWebsite = sanitizeHttpUrl(option.website);
  const safeMapsUrl = sanitizeHttpUrl(option.mapsUrl);
  const safeSourceUrl = sanitizeHttpUrl(option.priceQuoteSourceUrl);

  const annualSavings =
    typeof option.annualizedSavings === "number"
      ? option.annualizedSavings
      : typeof option.estimatedSavings === "number" &&
          option.billingCycle === "monthly"
        ? option.estimatedSavings * 12
        : typeof option.estimatedSavings === "number"
          ? option.estimatedSavings
          : typeof headlinePrice === "number" &&
              typeof currentTotal === "number" &&
              (!currentCycle || currentCycle === option.billingCycle)
            ? (currentTotal - headlinePrice) *
              (option.billingCycle === "monthly" ? 12 : 1)
            : undefined;

  const stop = (e: MouseEvent) => e.stopPropagation();

  const handleCopy = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!option.callScript) return;
    try {
      await navigator.clipboard.writeText(option.callScript);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in headless environments.
    }
  };

  const showThinWarning =
    option.reviewCredibility === "thin" && typeof option.reviewCount === "number";

  if (mode === "priced") {
    return (
      <div
        onClick={onSelect}
        className={`border-b border-[#E6E6E1] py-3.5 transition-colors ${
          onSelect ? "cursor-pointer" : ""
        } ${selected ? "bg-[#ECF6F1]/70" : "hover:bg-[#F7F7F5]"}`}
      >
        <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_auto_auto]">
          {/* Provider name + inline actions */}
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-[#171715]">
                {option.name}
              </span>
              {typeof option.distanceMiles === "number" && (
                <span className="text-[12px] text-[#5F5F5A]">
                  {option.distanceMiles.toFixed(1)} mi
                </span>
              )}
            </div>

            {terms.text && (
              <div
                className={`mt-0.5 text-[13px] sm:hidden ${
                  terms.isTrap ? "font-medium text-[#C8232C]" : "text-[#5F5F5A]"
                }`}
              >
                {terms.text}
              </div>
            )}

            <div
              className="mt-1 flex flex-wrap items-center gap-3 text-[13px]"
              onClick={stop}
            >
              {option.priceQuote && (
                <button
                  type="button"
                  onClick={() => setQuoteOpen((v) => !v)}
                  aria-expanded={quoteOpen}
                  className="cursor-pointer border-0 bg-transparent p-0 font-medium text-[#0E6245] hover:underline"
                >
                  {quoteOpen ? "Hide source" : "Source"}
                </button>
              )}
              {(safeSourceUrl || safeWebsite) && (
                <a
                  href={(safeSourceUrl || safeWebsite) as string}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#5F5F5A] hover:text-[#171715] hover:underline"
                >
                  Visit site
                </a>
              )}
              {option.phone && (
                <a
                  href={`tel:${option.phone.replace(/[^\d+]/g, "")}`}
                  className="text-[12px] text-[#5F5F5A] hover:text-[#0E6245]"
                >
                  {option.phone}
                </a>
              )}
            </div>
          </div>

          {/* Terms column (desktop) */}
          <div
            className={`hidden text-[13px] sm:block ${
              terms.isTrap ? "font-medium text-[#C8232C]" : "text-[#5F5F5A]"
            }`}
          >
            {terms.text ||
              (option.rating
                ? `${option.rating.toFixed(1)} (${option.reviewCount ?? 0})`
                : "")}
          </div>

          {/* Price column */}
          <div className="text-right">
            {typeof headlinePrice === "number" ? (
              <div>
                <span
                  className={`inline-block text-[18px] font-semibold leading-none ${
                    isBestDeal
                      ? "rounded-[5px] bg-[#0E6245] px-2 py-1 text-[#FFFFFF]"
                      : "text-[#171715]"
                  }`}
                >
                  {formatMoney(headlinePrice)}
                </span>
                {typeof teaserPrice === "number" && (
                  <div className="mt-1 text-[12px] font-medium text-[#C8232C] line-through">
                    {formatMoney(teaserPrice)}
                  </div>
                )}
              </div>
            ) : (
              <span className="text-[13px] text-[#5F5F5A]">Call</span>
            )}
          </div>

          {/* Savings column */}
          <div className="hidden min-w-[82px] text-right text-[14px] font-semibold sm:block">
            {typeof annualSavings === "number" && annualSavings > 0.5 ? (
              <span className="text-[#0E6245]">
                {formatMoney(annualSavings)}
              </span>
            ) : (
              <span className="text-[#8F8F88]">-</span>
            )}
          </div>
        </div>

        {/* Mobile savings line */}
        {typeof annualSavings === "number" && annualSavings > 0.5 && (
          <div className="mt-1 text-[12px] font-medium text-[#0E6245] sm:hidden">
            Save {formatMoney(annualSavings)}
            {option.billingCycle === "monthly" ? "/yr" : ""}
          </div>
        )}

        {/* Inline source quote drawer */}
        {quoteOpen && option.priceQuote && (
          <div
            className="mt-2.5 rounded-[8px] border border-[#E6E6E1] bg-[#F7F7F5] px-3 py-2.5 text-[13px] text-[#171715]"
            onClick={stop}
          >
            <p className="leading-[1.5]">
              &ldquo;{cleanText(option.priceQuote)}&rdquo;
            </p>
            {safeSourceUrl && (
              <a
                href={safeSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-block text-[12px] font-medium text-[#0E6245] hover:underline"
              >
                Open source page
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  // Local / unpriced shop row
  return (
    <div
      onClick={onSelect}
      className={`border-b border-[#E6E6E1] py-3 transition-colors ${
        onSelect ? "cursor-pointer" : ""
      } ${selected ? "bg-[#ECF6F1]/75" : "hover:bg-[#F7F7F5]"}`}
    >
      <div className="grid grid-cols-[28px_1fr_auto] items-baseline gap-x-3 gap-y-1 sm:grid-cols-[28px_1fr_auto_auto]">
        <span
          className={`inline-flex h-6 w-6 items-center justify-center rounded-[5px] text-[12px] font-semibold ${
            selected
              ? "bg-[#171715] text-[#FFFFFF]"
              : "bg-[#ECF6F1] text-[#0E6245]"
          }`}
        >
          {rank ?? "-"}
        </span>

        <div className="min-w-0">
          <div className="truncate font-semibold text-[#171715]">
            {option.name}
          </div>
          {option.address && (
            <div className="truncate text-[12px] text-[#5F5F5A]">
              {option.address}
            </div>
          )}
          <div
            className="mt-1 flex flex-wrap items-center gap-3 text-[12px]"
            onClick={stop}
          >
            {option.phone && (
              <a
                href={`tel:${option.phone.replace(/[^\d+]/g, "")}`}
                className="font-medium text-[#0E6245] hover:underline"
              >
                {option.phone}
              </a>
            )}
            {safeWebsite && (
              <a
                href={safeWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#5F5F5A] hover:text-[#171715] hover:underline"
              >
                Site
              </a>
            )}
            {safeMapsUrl && (
              <a
                href={safeMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#5F5F5A] hover:text-[#171715] hover:underline"
              >
                Map
              </a>
            )}
            {option.callScript && (
              <button
                type="button"
                onClick={() => setScriptOpen((v) => !v)}
                aria-expanded={scriptOpen}
                aria-label={scriptOpen ? "Hide quote message" : "Quote message"}
                title="Quote message"
                className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[5px] border-0 transition-colors ${
                  scriptOpen
                    ? "bg-[#ECF6F1] text-[#0E6245]"
                    : "bg-transparent text-[#5F5F5A] hover:bg-[#E6E6E1]/70 hover:text-[#171715]"
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" />
              </button>
            )}
            {showThinWarning && (
              <span className="font-medium text-[#C8232C]">
                Only {option.reviewCount} reviews
              </span>
            )}
          </div>
        </div>

        {/* Rating + review count (desktop) */}
        <div className="hidden text-right text-[13px] whitespace-nowrap sm:block">
          {typeof option.rating === "number" ? (
            <>
              <span className="font-medium text-[#171715]">
                {option.rating.toFixed(1)}
              </span>
              {typeof option.reviewCount === "number" && (
                <span className="ml-1.5 text-[#5F5F5A]">
                  ({option.reviewCount.toLocaleString("en-US")})
                </span>
              )}
            </>
          ) : (
            <span className="text-[#8F8F88]">-</span>
          )}
        </div>

        {/* Distance (desktop) */}
        <div className="hidden min-w-[54px] text-right text-[13px] whitespace-nowrap text-[#5F5F5A] sm:block">
          {typeof option.distanceMiles === "number"
            ? `${option.distanceMiles.toFixed(1)} mi`
            : "-"}
        </div>

        {/* Rating + distance stacked (mobile) */}
        <div className="text-right text-[12px] whitespace-nowrap sm:hidden">
          {typeof option.rating === "number" && (
            <div className="font-medium text-[#171715]">
              {option.rating.toFixed(1)}
              {typeof option.reviewCount === "number" && (
                <span className="ml-1 font-normal text-[#5F5F5A]">
                  ({option.reviewCount.toLocaleString("en-US")})
                </span>
              )}
            </div>
          )}
          {typeof option.distanceMiles === "number" && (
            <div className="text-[#5F5F5A]">
              {option.distanceMiles.toFixed(1)} mi
            </div>
          )}
        </div>
      </div>

      {/* Inline quote message drawer */}
      {scriptOpen && option.callScript && (
        <div
          className="ml-9 mt-2.5 flex items-start justify-between gap-3 rounded-[8px] border border-[#E6E6E1] bg-[#F7F7F5] p-3"
          onClick={stop}
        >
          <p className="text-[13px] leading-[1.5] text-[#171715]">
            {option.callScript}
          </p>
          <button
            type="button"
            onClick={handleCopy}
            aria-label={copied ? "Copied" : "Copy message"}
            title={copied ? "Copied" : "Copy"}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-[#D1D1CA] bg-[#FFFFFF] text-[#5F5F5A] hover:border-[#0E6245] hover:text-[#0E6245]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#0E6245]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export function OptionsSectionHeader({
  mode,
  cycle,
  count,
}: {
  mode: "priced" | "local";
  cycle: BillingCycle;
  count: number;
}) {
  if (mode === "priced") {
    return (
      <div>
        <div className="flex items-baseline justify-between pb-2">
          <h2 className="text-[14px] font-semibold text-[#171715]">
            Published prices
          </h2>
          <span className="text-[12px] text-[#5F5F5A]">{count}</span>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-x-4 border-y border-[#E6E6E1] py-1.5 text-[12px] font-medium text-[#5F5F5A] sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_auto_auto]">
          <span>Provider</span>
          <span className="hidden sm:block">Terms</span>
          <span className="text-right">{formatCycleColumn(cycle)}</span>
          <span className="hidden min-w-[82px] text-right sm:block">
            {cycle === "monthly" ? "Save/yr" : "Save"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between pb-2">
        <h2 className="text-[14px] font-semibold text-[#171715]">
          Nearby shops
        </h2>
        <span className="text-[12px] text-[#5F5F5A]">{count}</span>
      </div>
      <div className="grid grid-cols-[28px_1fr_auto] gap-x-3 border-y border-[#E6E6E1] py-1.5 text-[12px] font-medium text-[#5F5F5A] sm:grid-cols-[28px_1fr_auto_auto]">
        <span>#</span>
        <span>Shop</span>
        <span className="text-right">Rating</span>
        <span className="hidden min-w-[54px] text-right sm:block">Distance</span>
      </div>
    </div>
  );
}
