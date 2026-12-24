import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  MapPin,
  Receipt,
  ShieldAlert,
} from "lucide-react";
import type {
  BillAudit,
  BillingCycle,
  LocationInput,
} from "../../convex/lib/types";

export interface ReceiptAuditCardProps {
  billAudit: BillAudit;
  imageUrl?: string | null;
  location: LocationInput;
  rawInput: string;
}

function formatMoney(amount: number, currency = "USD"): string {
  const safeCurrency = currency && currency.length === 3 ? currency : "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

function formatCycle(cycle: BillingCycle): string {
  if (cycle === "monthly") return "Monthly";
  if (cycle === "annual") return "Annual";
  return "One-time";
}

function formatFlagLabel(flag: string): string {
  if (flag.startsWith("suspicious_fee:")) {
    return `Flagged fee: ${flag.slice("suspicious_fee:".length)}`;
  }
  if (flag === "duplicate_line") return "Possible duplicate";
  return flag.replace(/_/g, " ");
}

export function ReceiptAuditCard({
  billAudit,
  imageUrl,
  location,
  rawInput,
}: ReceiptAuditCardProps) {
  const [expandedQuotes, setExpandedQuotes] = useState<Record<number, boolean>>(
    {}
  );
  const [showOriginal, setShowOriginal] = useState(false);

  const toggleQuote = (index: number) => {
    setExpandedQuotes((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const computedTotal = billAudit.computedSubtotal + billAudit.taxOrFees;
  const currency = billAudit.currency || "USD";
  const hasCoords =
    typeof location.lat === "number" &&
    Number.isFinite(location.lat) &&
    typeof location.lng === "number" &&
    Number.isFinite(location.lng);

  return (
    <article className="receipt-edge rounded-t-2xl border border-[#E7E2D8] bg-[#FFFFFF] shadow-[0_6px_24px_-16px_rgba(24,23,21,0.2)]">
      {/* Header & ink stamp */}
      <div className="border-b border-dashed border-[#E7E2D8] p-5">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              <Receipt className="h-3.5 w-3.5 shrink-0" />
              <span>Audited bill</span>
              <span>/</span>
              <span>{billAudit.category}</span>
              <span>/</span>
              <span>{formatCycle(billAudit.billingCycle)}</span>
            </div>

            <h2 className="mt-1.5 font-serif text-xl font-semibold leading-snug text-[#181715]">
              {billAudit.merchant || billAudit.serviceSummary}
            </h2>

            {billAudit.merchant && billAudit.serviceSummary && (
              <p className="mt-0.5 text-sm text-[#57534E]">
                {billAudit.serviceSummary}
              </p>
            )}
          </div>

          {/* Math verification ink stamp */}
          {billAudit.mathStatus === "match" && (
            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 border-[#166534] bg-[#DCFCE7] px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#166534]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              MATH VERIFIED
            </div>
          )}

          {billAudit.mathStatus === "mismatch" && (
            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 border-[#991B1B] bg-[#FEE2E2] px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#991B1B]">
              <AlertTriangle className="h-3.5 w-3.5" />
              OFF BY {formatMoney(Math.abs(billAudit.mathDelta), currency)}
            </div>
          )}

          {billAudit.mathStatus === "estimated" && (
            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 border-[#92400E] bg-[#FEF3C7] px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#92400E]">
              <AlertTriangle className="h-3.5 w-3.5" />
              ESTIMATED TOTAL
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#57534E]">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {location.label || "Location not set"}
          </span>
          {hasCoords && (
            <span className="font-mono text-[11px]">
              ({location.lat!.toFixed(4)}, {location.lng!.toFixed(4)})
            </span>
          )}
          {billAudit.ocrMeta?.provider === "daytona_ppocr" && (
            <span className="inline-flex items-center gap-1 rounded bg-[#DCFCE7] px-2 py-0.5 font-mono text-[11px] font-medium text-[#166534]">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              Daytona {billAudit.ocrMeta.ocrVersion || "PP-OCR"}
              {typeof billAudit.ocrMeta.avgConfidence === "number"
                ? ` (${Math.round(billAudit.ocrMeta.avgConfidence * 100)}% conf)`
                : ""}
            </span>
          )}
        </div>
      </div>

      {/* Warnings (surcharges, math discrepancies, blocked prompt injections) */}
      {billAudit.warnings.length > 0 && (
        <div className="border-b border-[#E7E2D8] bg-[#FEF3C7]/65 px-5 py-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#92400E]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Audit flags ({billAudit.warnings.length})
          </div>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#92400E]">
            {billAudit.warnings.map((warning, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#92400E]" />
                <span>{warning}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Line items */}
      <div className="p-5">
        <div className="flex items-center justify-between border-b border-[#E7E2D8] pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
          <span>Line item</span>
          <span>Amount</span>
        </div>

        {billAudit.items.length === 0 ? (
          <p className="py-4 text-sm text-[#57534E]">
            No itemized charges were listed on this bill.
          </p>
        ) : (
          <ul className="divide-y divide-[#E7E2D8]/70">
            {billAudit.items.map((item, idx) => {
              const isOpen = Boolean(expandedQuotes[idx]);
              return (
                <li key={`${item.label}-${idx}`} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[#181715]">
                          {item.label}
                        </span>
                        {item.flag && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            {formatFlagLabel(item.flag)}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        {item.quoteVerified ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[11px] font-medium text-[#166534]">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified quote
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                            <AlertTriangle className="h-3 w-3" />
                            Unverified quote
                          </span>
                        )}

                        {item.quote && (
                          <button
                            type="button"
                            onClick={() => toggleQuote(idx)}
                            aria-expanded={isOpen}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] underline decoration-[#E7E2D8] underline-offset-2 transition-colors hover:text-[#181715]"
                          >
                            Source quote
                            {isOpen ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 font-mono text-sm font-semibold text-[#181715]">
                      {formatMoney(item.amount, currency)}
                    </div>
                  </div>

                  {isOpen && item.quote && (
                    <div className="mt-2.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2 font-mono text-xs leading-relaxed text-[#57534E]">
                      &ldquo;{item.quote}&rdquo;
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Totals math table */}
        <div className="mt-3 space-y-1.5 border-t border-dashed border-[#E7E2D8] pt-3.5 text-sm">
          <div className="flex items-center justify-between text-[#57534E]">
            <span>Computed subtotal</span>
            <span className="font-mono">
              {formatMoney(billAudit.computedSubtotal, currency)}
            </span>
          </div>

          {billAudit.taxOrFees > 0 && (
            <div className="flex items-center justify-between text-[#57534E]">
              <span>Tax and fees</span>
              <span className="font-mono">
                {formatMoney(billAudit.taxOrFees, currency)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 text-base font-semibold text-[#181715]">
            <span>Computed total</span>
            <span className="font-mono">
              {formatMoney(computedTotal, currency)}
            </span>
          </div>

          {typeof billAudit.statedTotal === "number" && (
            <div
              className={`flex items-center justify-between text-sm ${
                billAudit.mathStatus === "mismatch"
                  ? "font-semibold text-[#991B1B]"
                  : "text-[#57534E]"
              }`}
            >
              <span>Bill stated total</span>
              <span className="font-mono">
                {formatMoney(billAudit.statedTotal, currency)}
              </span>
            </div>
          )}
        </div>

        {/* Original bill input / uploaded image drawer */}
        {(imageUrl || rawInput.trim()) && (
          <div className="mt-4 border-t border-[#E7E2D8] pt-3.5">
            <button
              type="button"
              onClick={() => setShowOriginal((prev) => !prev)}
              aria-expanded={showOriginal}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57534E] transition-colors hover:text-[#181715]"
            >
              {imageUrl ? (
                <ImageIcon className="h-3.5 w-3.5" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              {showOriginal ? "Hide original submission" : "View original submission"}
              {showOriginal ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {showOriginal && (
              <div className="mt-3 space-y-3">
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt="Uploaded bill"
                    className="max-h-72 w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] object-contain"
                  />
                )}
                {rawInput.trim() && (
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-3 font-mono text-xs leading-relaxed text-[#57534E]">
                    {rawInput}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
