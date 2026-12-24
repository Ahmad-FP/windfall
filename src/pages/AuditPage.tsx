import { useMutation, useQuery } from "convex/react";
import { ArrowRight, Check, Link2, Loader2 } from "lucide-react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { OptionCard, OptionsSectionHeader } from "../components/OptionCard";
import { PriceAxis } from "../components/PriceAxis";
import { ReceiptAuditCard } from "../components/ReceiptAuditCard";
import { ResultsMap } from "../components/ResultsMap";
import { getClientKey } from "../lib/clientKey";
import {
  formatCycleUnit,
  formatMoney,
  formatWholeMoney,
  getEffectivePrice,
} from "../lib/format";
import { captureWindfallError } from "../lib/sentry";

interface AuditPageProps {
  shareCode: string;
  onNavigate: (path: string) => void;
}

const STAGES = [
  { key: "reading_bill", label: "Bill" },
  { key: "searching_local", label: "Nearby" },
  { key: "checking_prices", label: "Prices" },
  { key: "verifying", label: "Confirm" },
] as const;

function stageIndex(status: string): number {
  if (status === "queued" || status === "reading_bill") return 0;
  if (status === "searching_local") return 1;
  if (status === "checking_prices") return 2;
  if (status === "verifying") return 3;
  if (status === "completed") return 4;
  return -1;
}

export function AuditPage({ shareCode, onNavigate }: AuditPageProps) {
  const audit = useQuery(api.audits.getAuditByShareCode, { shareCode });
  const checkExtraProviderUrl = useMutation(api.audits.checkExtraProviderUrl);

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [customUrl, setCustomUrl] = useState("");
  const [checkingUrl, setCheckingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  const handleCheckCustomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customUrl.trim();
    if (!cleaned) return;
    setUrlError(null);
    setCheckingUrl(true);
    try {
      const normalized = /^https?:\/\//i.test(cleaned)
        ? cleaned
        : `https://${cleaned}`;
      await checkExtraProviderUrl({
        shareCode,
        url: normalized,
        clientKey: getClientKey(),
      });
      setCustomUrl("");
    } catch (err) {
      setUrlError(
        err instanceof Error
          ? err.message
          : "Could not read a price from that page."
      );
      captureWindfallError(err, { area: "checkExtraProviderUrl" });
    } finally {
      setCheckingUrl(false);
    }
  };

  if (audit === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFFFF] text-[14px] text-[#5F5F5A]">
        Loading...
      </div>
    );
  }

  if (audit === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFFFFF] px-5 text-center">
        <p className="text-[18px] font-semibold text-[#171715]">
          This audit could not be found.
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="mt-4 cursor-pointer rounded-[8px] bg-[#0E6245] px-4 py-2 text-[14px] font-medium text-[#FFFFFF] hover:bg-[#0A4D36]"
        >
          Start a new search
        </button>
      </div>
    );
  }

  const activeStage = stageIndex(audit.status);
  const isRunning = audit.status !== "completed" && audit.status !== "failed";
  const billAudit = audit.billAudit;
  const currentTotal = billAudit
    ? (billAudit.statedTotal ??
      billAudit.computedSubtotal + billAudit.taxOrFees)
    : undefined;
  const currentCycle = billAudit?.billingCycle ?? "one_time";

  const hasMappedOptions = audit.options.some(
    (o) => typeof o.lat === "number" && typeof o.lng === "number"
  );

  const pricedOptions = audit.options.filter(
    (o) => o.priceStatus === "verified_price"
  );
  const localOnlyOptions = audit.options.filter(
    (o) => o.priceStatus !== "verified_price" && o.sourceType === "local_maps"
  );
  const webUnpricedOptions = audit.options.filter(
    (o) => o.priceStatus !== "verified_price" && o.sourceType !== "local_maps"
  );

  const hasMathMismatch =
    billAudit?.mathStatus === "mismatch" &&
    Math.abs(billAudit.mathDelta) >= 0.05;
  const mathDelta = billAudit ? billAudit.mathDelta : 0;

  const bestPriced = pricedOptions
    .map((o) => ({
      opt: o,
      savings:
        o.billingCycle === "monthly"
          ? (o.annualizedSavings ?? 0)
          : (o.estimatedSavings ?? 0),
      eff: getEffectivePrice(o).headlinePrice,
    }))
    .filter((x) => x.savings > 0.5)
    .sort((a, b) => b.savings - a.savings)[0];

  const subjectLine = [
    billAudit?.merchant || billAudit?.serviceSummary,
    audit.location.label,
  ]
    .filter(Boolean)
    .join(" · ");

  const customUrlForm = (inputId: string) => (
    <form
      onSubmit={(e) => void handleCheckCustomUrl(e)}
      className="space-y-1.5"
    >
      <label
        htmlFor={inputId}
        className="block text-[12px] font-medium text-[#5F5F5A]"
      >
        Compare another provider
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          value={customUrl}
          onChange={(e) => setCustomUrl(e.target.value)}
          placeholder="Paste a pricing page URL"
          className="min-h-[38px] min-w-0 flex-1 rounded-[7px] border border-[#D1D1CA] bg-[#FFFFFF] px-3 text-[14px] text-[#171715] placeholder:text-[#8F8F88] focus:border-[#171715] focus:outline-none"
        />
        <button
          type="submit"
          disabled={checkingUrl || !customUrl.trim()}
          aria-label="Compare pricing URL"
          title="Compare link"
          className="inline-flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-[7px] bg-[#0E6245] text-[#FFFFFF] hover:bg-[#0A4D36] disabled:cursor-not-allowed disabled:bg-[#E6E6E1] disabled:text-[#8F8F88]"
        >
          {checkingUrl ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowRight className="h-4 w-4" />
          )}
        </button>
      </div>
      {urlError && <p className="text-[12px] text-[#C8232C]">{urlError}</p>}
    </form>
  );

  const bodyContent = (
    <div className="space-y-8">
      {/* Running status strip (disappears once audit finishes) */}
      {isRunning && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#ECF6F1] px-3.5 py-2.5 text-[13px] text-[#0E6245]">
          <span className="font-medium">{audit.statusMessage}</span>
          <div className="flex items-center gap-2.5 text-[12px]">
            {STAGES.map((s, idx) => (
              <span
                key={s.key}
                className={
                  activeStage === idx
                    ? "font-semibold text-[#0E6245]"
                    : activeStage > idx
                      ? "text-[#0E6245]/60"
                      : "text-[#8F8F88]"
                }
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {audit.status === "failed" && audit.errorMessage && (
        <div className="rounded-[8px] bg-[#FDF2F2] px-3.5 py-2.5 text-[14px] text-[#C8232C]">
          {audit.errorMessage}
        </div>
      )}

      {/* Summary header */}
      {!isRunning && audit.status !== "failed" && (
        <section className="grid items-end gap-6 lg:grid-cols-12">
          <div
            className={
              pricedOptions.length > 0 ? "lg:col-span-6" : "lg:col-span-12"
            }
          >
            {subjectLine && (
              <div className="text-[13px] text-[#5F5F5A]">{subjectLine}</div>
            )}

            {hasMathMismatch && billAudit ? (
              <div className="mt-1">
                <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.02em] text-[#C8232C] sm:text-[36px]">
                  {mathDelta > 0
                    ? `${formatMoney(Math.abs(mathDelta))} overcharged`
                    : `${formatMoney(Math.abs(mathDelta))} bill discrepancy`}
                </h1>
                <p className="mt-1.5 text-[14px] text-[#171715]">
                  The bill total is {formatMoney(billAudit.statedTotal ?? 0)},
                  while the listed items add up to{" "}
                  {formatMoney(
                    billAudit.computedSubtotal + billAudit.taxOrFees
                  )}
                  .
                </p>
                {bestPriced && (
                  <p className="mt-1 text-[14px] font-medium text-[#0E6245]">
                    You can also save {formatWholeMoney(bestPriced.savings)}
                    {bestPriced.opt.billingCycle === "monthly" ? "/yr" : ""}{" "}
                    with {bestPriced.opt.name}.
                  </p>
                )}
              </div>
            ) : bestPriced ? (
              <div className="mt-1">
                <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.02em] text-[#0E6245] sm:text-[36px]">
                  Save {formatWholeMoney(bestPriced.savings)}
                  {bestPriced.opt.billingCycle === "monthly" ? "/yr" : ""}
                </h1>
                <p className="mt-1.5 text-[14px] text-[#171715]">
                  <span className="font-medium">{bestPriced.opt.name}</span>{" "}
                  {typeof bestPriced.eff === "number" &&
                  typeof currentTotal === "number"
                    ? `is ${formatMoney(bestPriced.eff)}${formatCycleUnit(
                        bestPriced.opt.billingCycle
                      )} compared to your ${formatMoney(
                        currentTotal
                      )}${formatCycleUnit(currentCycle)} bill.`
                    : "offers a lower published rate."}
                </p>
              </div>
            ) : (
              <div className="mt-1">
                <h1 className="text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#171715]">
                  {localOnlyOptions.length > 0
                    ? `${localOnlyOptions.length} nearby shops to call`
                    : "No lower published price found"}
                </h1>
                {localOnlyOptions.length > 0 && (
                  <p className="mt-1 text-[14px] text-[#5F5F5A]">
                    These shops do not list fixed prices online, so each row
                    includes a quote script.
                  </p>
                )}
              </div>
            )}
          </div>

          {pricedOptions.length > 0 && currentTotal && currentTotal > 0 && (
            <div className="lg:col-span-6">
              <PriceAxis
                currentTotal={currentTotal}
                currentCycle={currentCycle}
                options={pricedOptions}
                selectedOptionId={selectedOptionId}
                onSelectOption={setSelectedOptionId}
              />
            </div>
          )}
        </section>
      )}

      {/* Main data workspace */}
      <div
        className={
          hasMappedOptions
            ? "flex flex-col gap-8"
            : "grid gap-10 lg:grid-cols-12"
        }
      >
        {/* Bill column */}
        <div
          className={
            hasMappedOptions
              ? hasMathMismatch
                ? "order-1 space-y-5"
                : "order-2 space-y-5"
              : "space-y-6 lg:col-span-5"
          }
        >
          {billAudit ? (
            <ReceiptAuditCard
              billAudit={billAudit}
              imageUrl={audit.imageUrl}
              location={audit.location}
              rawInput={audit.rawInput}
            />
          ) : (
            <p className="text-[14px] text-[#5F5F5A]">Reading your bill...</p>
          )}

          {!hasMappedOptions && billAudit && customUrlForm("windfall-custom-url")}
        </div>

        {/* Options column */}
        <div
          className={
            hasMappedOptions
              ? hasMathMismatch
                ? "order-2 space-y-6"
                : "order-1 space-y-6"
              : "space-y-6 lg:col-span-7"
          }
        >
          {audit.options.length === 0 && isRunning && (
            <p className="text-[14px] text-[#5F5F5A]">
              Finding nearby shops and checking current prices...
            </p>
          )}

          {audit.options.length === 0 && !isRunning && (
            <p className="text-[14px] text-[#5F5F5A]">
              No alternatives found yet. Try adding a city or pasting a
              provider&apos;s pricing link below.
            </p>
          )}

          {pricedOptions.length > 0 && (
            <section>
              <OptionsSectionHeader
                mode="priced"
                cycle={currentCycle}
                count={pricedOptions.length}
              />
              <div>
                {pricedOptions.map((option) => (
                  <OptionCard
                    key={option.id}
                    option={option}
                    mode="priced"
                    isBestDeal={bestPriced?.opt.id === option.id}
                    currentTotal={currentTotal}
                    currentCycle={currentCycle}
                    selected={selectedOptionId === option.id}
                    onSelect={() => setSelectedOptionId(option.id)}
                  />
                ))}
              </div>
            </section>
          )}

          {localOnlyOptions.length > 0 && (
            <section>
              <OptionsSectionHeader
                mode="local"
                cycle={currentCycle}
                count={localOnlyOptions.length}
              />
              <div>
                {localOnlyOptions.map((option) => {
                  const globalRank =
                    audit.options.findIndex((o) => o.id === option.id) + 1;
                  return (
                    <OptionCard
                      key={option.id}
                      option={option}
                      mode="local"
                      rank={globalRank}
                      currentTotal={currentTotal}
                      currentCycle={currentCycle}
                      selected={selectedOptionId === option.id}
                      onSelect={() => setSelectedOptionId(option.id)}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {webUnpricedOptions.length > 0 && (
            <section>
              <h2 className="border-b border-[#E6E6E1] pb-2 text-[14px] font-semibold text-[#171715]">
                Other sites checked
              </h2>
              <div className="divide-y divide-[#E6E6E1]">
                {webUnpricedOptions.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[#171715]">
                        {opt.name}
                      </span>
                      <p className="text-[12px] text-[#5F5F5A]">
                        No fixed price listed on this page
                      </p>
                    </div>
                    {opt.website && (
                      <a
                        href={opt.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 text-[13px] font-medium text-[#0E6245] hover:underline"
                      >
                        Visit site
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {hasMappedOptions && billAudit && (
            <div className="border-t border-[#E6E6E1] pt-5">
              {customUrlForm("windfall-custom-url-map")}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171715]">
      <header className="sticky top-0 z-30 border-b border-[#E6E6E1] bg-[#FFFFFF]">
        <div
          className={`mx-auto flex h-[52px] items-center justify-between px-5 ${
            hasMappedOptions ? "max-w-none lg:px-6" : "max-w-5xl"
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0"
          >
            <img src="/windfall.svg" alt="" className="h-6 w-6" />
            <span className="text-[16px] font-semibold tracking-[-0.015em] text-[#171715]">
              Windfall
            </span>
          </button>

          <div className="flex items-center gap-5 text-[14px]">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              aria-label="Copy link"
              title={copiedLink ? "Copied" : "Copy link"}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent text-[#5F5F5A] hover:bg-[#F7F7F5] hover:text-[#171715]"
            >
              {copiedLink ? (
                <Check className="h-4 w-4 text-[#0E6245]" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/verify")}
              className="cursor-pointer border-0 bg-transparent text-[#5F5F5A] hover:text-[#171715]"
            >
              How it works
            </button>
          </div>
        </div>
      </header>

      {hasMappedOptions ? (
        <div className="flex flex-col lg:h-[calc(100vh-52px)] lg:flex-row">
          <div className="h-[240px] w-full border-b border-[#E6E6E1] lg:order-2 lg:h-full lg:w-[44%] lg:shrink-0 lg:border-b-0 lg:border-l">
            <ResultsMap
              userLocation={audit.location}
              options={audit.options}
              selectedOptionId={selectedOptionId}
              onSelectOption={setSelectedOptionId}
              className="h-full w-full"
            />
          </div>

          <main className="w-full px-5 py-6 lg:order-1 lg:flex-1 lg:overflow-y-auto lg:px-8 lg:py-7">
            {bodyContent}
          </main>
        </div>
      ) : (
        <main className="mx-auto max-w-5xl px-5 py-8">{bodyContent}</main>
      )}
    </div>
  );
}
