import { useState } from "react";
import type { BillAudit, LocationInput } from "../../convex/lib/types";
import { formatMoney } from "../lib/format";

export interface ReceiptAuditCardProps {
  billAudit: BillAudit;
  imageUrl?: string | null;
  location: LocationInput;
  rawInput: string;
}

function formatLineFlag(flag?: string): string | null {
  if (!flag) return null;
  if (flag.startsWith("suspicious_fee:")) return "Check this fee";
  if (flag === "duplicate" || flag === "duplicate_line") {
    return "Possible duplicate";
  }
  return flag.replace(/_/g, " ");
}

export function ReceiptAuditCard({
  billAudit,
  imageUrl,
  rawInput,
}: ReceiptAuditCardProps) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  const computedTotal = billAudit.computedSubtotal + billAudit.taxOrFees;
  const hasMismatch = billAudit.mathStatus === "mismatch";
  const hasEstimated = billAudit.mathStatus === "estimated";

  const rejectedWarning = billAudit.warnings.find((w) =>
    /rejected\s+\d+\s+unverified/i.test(w)
  );
  const rejectedCountMatch = rejectedWarning?.match(/(\d+)/);

  return (
    <section>
      <div className="flex items-baseline justify-between border-b border-[#E6E6E1] pb-2">
        <h2 className="text-[14px] font-semibold text-[#171715]">Your bill</h2>
        {(imageUrl || rawInput.trim()) && (
          <button
            type="button"
            onClick={() => setShowOriginal((prev) => !prev)}
            aria-expanded={showOriginal}
            className="cursor-pointer border-0 bg-transparent p-0 text-[13px] font-medium text-[#0E6245] hover:underline"
          >
            {showOriginal ? "Hide original" : "View original"}
          </button>
        )}
      </div>

      {showOriginal && (imageUrl || rawInput.trim()) && (
        <div className="my-3 space-y-2.5 rounded-[8px] border border-[#E6E6E1] bg-[#F7F7F5] p-3">
          {imageUrl && (
            <img
              src={imageUrl}
              alt="Original bill"
              className="max-h-72 w-full rounded-[6px] border border-[#E6E6E1] bg-[#FFFFFF] object-contain"
            />
          )}
          {rawInput.trim() && (
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-sans text-[13px] leading-[1.5] text-[#171715]">
              {rawInput}
            </pre>
          )}
        </div>
      )}

      {billAudit.items.length === 0 ? (
        <p className="py-3 text-[14px] text-[#5F5F5A]">No itemized lines listed.</p>
      ) : (
        <table className="w-full border-collapse">
          <tbody>
            {billAudit.items.map((item, idx) => {
              const flagLabel = formatLineFlag(item.flag);
              const isFlagged = Boolean(flagLabel) || !item.quoteVerified;
              const isExpanded = openRow === idx;
              const hasQuote = Boolean(item.quote);

              return (
                <tr
                  key={`${item.label}-${idx}`}
                  onClick={() =>
                    hasQuote && setOpenRow(isExpanded ? null : idx)
                  }
                  className={`border-b border-[#E6E6E1] ${
                    hasQuote ? "cursor-pointer hover:bg-[#F7F7F5]" : ""
                  }`}
                >
                  <td className="py-2.5 pr-4 align-baseline text-[14px] text-[#171715]">
                    <div>{item.label}</div>
                    {flagLabel && (
                      <div className="text-[12px] font-medium text-[#C8232C]">
                        {flagLabel}
                      </div>
                    )}
                    {!item.quoteVerified && (
                      <div className="text-[12px] font-medium text-[#C8232C]">
                        Not matched on bill
                      </div>
                    )}
                    {isExpanded && item.quote && (
                      <div className="mt-1.5 rounded-[6px] border border-[#E6E6E1] bg-[#F7F7F5] px-2.5 py-1.5 text-[12px] text-[#5F5F5A]">
                        &ldquo;{item.quote}&rdquo;
                      </div>
                    )}
                  </td>
                  <td
                    className={`py-2.5 text-right align-baseline text-[14px] font-medium whitespace-nowrap ${
                      isFlagged ? "text-[#C8232C]" : "text-[#171715]"
                    }`}
                  >
                    {formatMoney(item.amount)}
                  </td>
                </tr>
              );
            })}

            {!hasMismatch && !hasEstimated && (
              <tr className="border-b border-[#171715]/15 font-semibold">
                <td className="py-2.5 pr-4 text-[14px] text-[#171715]">
                  Total
                </td>
                <td className="py-2.5 text-right text-[14px] whitespace-nowrap text-[#171715]">
                  {formatMoney(billAudit.statedTotal ?? computedTotal)}
                </td>
              </tr>
            )}

            {hasEstimated && (
              <tr className="border-b border-[#171715]/15 font-semibold">
                <td className="py-2.5 pr-4 text-[14px] text-[#171715]">
                  Estimated total
                </td>
                <td className="py-2.5 text-right text-[14px] whitespace-nowrap text-[#171715]">
                  {formatMoney(computedTotal)}
                </td>
              </tr>
            )}

            {hasMismatch && (
              <>
                <tr className="border-b border-[#E6E6E1] font-semibold">
                  <td className="py-2.5 pr-4 text-[14px] text-[#171715]">
                    Items total
                  </td>
                  <td className="py-2.5 text-right text-[14px] whitespace-nowrap text-[#171715]">
                    {formatMoney(computedTotal)}
                  </td>
                </tr>
                <tr className="border-b border-[#C8232C]/25 bg-[#FDF2F2] font-semibold text-[#C8232C]">
                  <td className="py-2.5 pl-2 pr-4 text-[14px]">Bill total</td>
                  <td className="py-2.5 pr-2 text-right text-[14px] whitespace-nowrap">
                    {formatMoney(billAudit.statedTotal ?? computedTotal)}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      )}

      {rejectedCountMatch && (
        <p className="mt-2 text-[12px] text-[#5F5F5A]">
          {rejectedCountMatch[1]}{" "}
          {Number(rejectedCountMatch[1]) === 1 ? "line" : "lines"} could not be
          read clearly.
        </p>
      )}
    </section>
  );
}
