import type { BillingCycle, VerifiedOption } from "../../convex/lib/types";
import { formatMoney, getEffectivePrice } from "../lib/format";

export interface PriceAxisProps {
  currentTotal: number;
  currentCycle: BillingCycle;
  options: VerifiedOption[];
  selectedOptionId?: string | null;
  onSelectOption?: (id: string) => void;
}

export function PriceAxis({
  currentTotal,
  currentCycle,
  options,
  selectedOptionId,
  onSelectOption,
}: PriceAxisProps) {
  if (!Number.isFinite(currentTotal) || currentTotal <= 0) return null;

  const points = options
    .filter(
      (o) =>
        o.priceStatus === "verified_price" && o.billingCycle === currentCycle
    )
    .map((o) => {
      const { headlinePrice } = getEffectivePrice(o);
      return headlinePrice !== undefined
        ? { option: o, price: headlinePrice }
        : null;
    })
    .filter(
      (p): p is { option: VerifiedOption; price: number } => p !== null
    );

  if (points.length === 0) return null;

  const sorted = [...points].sort((a, b) => a.price - b.price);
  const cheapest = sorted[0];
  const maxVal = Math.max(currentTotal, ...sorted.map((p) => p.price)) * 1.08;
  const pct = (val: number) => Math.max(2, Math.min(97, (val / maxVal) * 100));

  const youPct = pct(currentTotal);
  const cheapestPct = pct(cheapest.price);
  const cheapestAlignRight = cheapestPct > 70;

  return (
    <div
      className="relative h-[78px] w-full select-none"
      aria-label={`Price scale from $0 to ${formatMoney(currentTotal)}`}
    >
      {/* Neutral baseline */}
      <div className="absolute left-0 right-0 top-[42px] h-[2px] bg-[#E6E6E1]" />

      {/* Pine savings bar between lowest price and current bill */}
      {cheapest.price < currentTotal && (
        <div
          className="absolute top-[40px] h-[6px] rounded-[2px] bg-[#0E6245]/22"
          style={{
            left: `${cheapestPct}%`,
            width: `${Math.max(0, youPct - cheapestPct)}%`,
          }}
        />
      )}

      {/* Option ticks */}
      {sorted.map(({ option, price }, idx) => {
        const left = pct(price);
        const isCheapest = idx === 0;
        const isSelected = option.id === selectedOptionId;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onSelectOption?.(option.id)}
            title={`${option.name}: ${formatMoney(price)}`}
            style={{ left: `${left}%` }}
            className="absolute top-0 h-[78px] -translate-x-1/2 cursor-pointer border-0 bg-transparent p-0 text-left"
          >
            <span
              className={`absolute left-0 rounded-[1px] ${
                isCheapest || isSelected
                  ? "top-[32px] h-[22px] w-[3px] bg-[#0E6245]"
                  : "top-[35px] h-[16px] w-[2px] bg-[#5F5F5A]"
              }`}
            />
            {isCheapest && (
              <>
                <span
                  className={`absolute top-[6px] whitespace-nowrap text-[13px] font-semibold text-[#0E6245] ${
                    cheapestAlignRight ? "right-0" : "left-0"
                  }`}
                >
                  {formatMoney(price)}
                </span>
                <span
                  className={`absolute top-[58px] max-w-[140px] truncate whitespace-nowrap text-[12px] font-medium text-[#171715] ${
                    cheapestAlignRight ? "right-0" : "left-0"
                  }`}
                >
                  {option.name}
                </span>
              </>
            )}
          </button>
        );
      })}

      {/* Current bill tick */}
      <div
        className="pointer-events-none absolute top-0 h-[78px]"
        style={{ left: `${youPct}%` }}
      >
        <div className="absolute left-0 top-[33px] h-[20px] w-[2px] bg-[#171715]" />
        <span className="absolute right-0 top-[6px] whitespace-nowrap text-[13px] text-[#5F5F5A]">
          {formatMoney(currentTotal)}
        </span>
        <span className="absolute right-0 top-[58px] whitespace-nowrap text-[12px] text-[#5F5F5A]">
          Your bill
        </span>
      </div>
    </div>
  );
}
