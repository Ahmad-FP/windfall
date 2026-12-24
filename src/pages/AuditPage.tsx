import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { OptionCard } from "../components/OptionCard";
import { ReceiptAuditCard } from "../components/ReceiptAuditCard";
import { ResultsMap } from "../components/ResultsMap";
import { getClientKey } from "../lib/clientKey";
import { captureWindfallError } from "../lib/sentry";

interface AuditPageProps {
  shareCode: string;
  onNavigate: (path: string) => void;
}

const STAGES = [
  { key: "reading_bill", label: "1. Read bill & math" },
  { key: "searching_local", label: "2. Local shops & reviews" },
  { key: "checking_prices", label: "3. Live price pages" },
  { key: "verifying", label: "4. Code verification" },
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
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard blocked in some headless browsers.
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
        err instanceof Error ? err.message : "Could not check that URL."
      );
      captureWindfallError(err, { area: "checkExtraProviderUrl" });
    } finally {
      setCheckingUrl(false);
    }
  };

  if (audit === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] text-[#57534E]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        <span className="text-sm">Loading live audit...</span>
      </div>
    );
  }

  if (audit === null) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] px-5 py-16 text-center text-[#181715]">
        <h1 className="font-serif text-3xl font-semibold">Audit not found</h1>
        <p className="mt-2 text-sm text-[#57534E]">
          That link may have expired or never existed.
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="mt-6 rounded-xl bg-[#181715] px-4 py-2.5 text-sm font-medium text-[#FAF8F4]"
        >
          Start a new audit
        </button>
      </div>
    );
  }

  const activeStage = stageIndex(audit.status);
  const isRunning = audit.status !== "completed" && audit.status !== "failed";
  const currentTotal = audit.billAudit
    ? (audit.billAudit.statedTotal ??
      audit.billAudit.computedSubtotal + audit.billAudit.taxOrFees)
    : undefined;
  const hasMappedOptions = audit.options.some(
    (o) => typeof o.lat === "number" && typeof o.lng === "number"
  );

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      <header className="border-b border-[#E7E2D8] bg-[#FAF8F4]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] hover:text-[#181715]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>New search</span>
            </button>
            <span className="text-[#D6D0C4]">/</span>
            <span className="font-serif text-base font-semibold">Windfall</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-white px-3 py-1.5 text-xs font-medium text-[#181715] hover:border-[#181715]"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#166534]" />
                  <span>Copied link</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Share live audit</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/verify")}
              className="hidden text-xs text-[#57534E] hover:text-[#181715] sm:inline"
            >
              How it checks itself
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-7">
        {/* Stage Progress Strip */}
        <section className="mb-6 rounded-2xl border border-[#E7E2D8] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[#181715]">
              {isRunning ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#166534]" />
              ) : audit.status === "failed" ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#991B1B]" />
              ) : (
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#166534]" />
              )}
              <span>{audit.statusMessage}</span>
            </div>

            {audit.bestSavingsLabel && (
              <span className="rounded-lg bg-[#DCFCE7] px-3 py-1 font-mono text-sm font-semibold text-[#166534]">
                {audit.bestSavingsLabel}
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STAGES.map((stage, idx) => {
              const done = activeStage > idx;
              const current = activeStage === idx && isRunning;
              return (
                <div
                  key={stage.key}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    done
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                      : current
                        ? "border-[#181715] bg-[#FAF8F4] text-[#181715]"
                        : "border-[#ECE8DF] bg-[#FAF8F4]/60 text-[#78716C]"
                  }`}
                >
                  {stage.label}
                </div>
              );
            })}
          </div>

          {audit.status === "failed" && audit.errorMessage && (
            <p className="mt-3 rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
              {audit.errorMessage}
            </p>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: Audited Bill Receipt + Custom URL Verification + Code Proof */}
          <div className="space-y-5 lg:col-span-5">
            {audit.billAudit ? (
              <ReceiptAuditCard
                billAudit={audit.billAudit}
                imageUrl={audit.imageUrl}
                location={audit.location}
                rawInput={audit.rawInput}
              />
            ) : (
              <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 text-sm text-[#57534E]">
                Extracting bill items and checking arithmetic...
              </div>
            )}

            {audit.billAudit && (
              <form
                onSubmit={(e) => void handleCheckCustomUrl(e)}
                className="rounded-2xl border border-[#E7E2D8] bg-white p-4"
              >
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  <Globe className="h-3.5 w-3.5" />
                  <span>Check another provider URL live</span>
                </label>
                <p className="mt-1 text-xs text-[#78716C]">
                  Paste any shop or service pricing page to scrape and verify against your bill.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="https://example.com/pricing"
                    className="min-w-0 flex-1 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2 text-xs text-[#181715] focus:border-[#181715] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={checkingUrl || !customUrl.trim()}
                    className="shrink-0 rounded-lg bg-[#181715] px-3.5 py-2 text-xs font-medium text-[#FAF8F4] hover:bg-[#292524] disabled:opacity-50"
                  >
                    {checkingUrl ? "Checking..." : "Verify"}
                  </button>
                </div>
                {urlError && (
                  <p className="mt-2 text-xs text-[#991B1B]">{urlError}</p>
                )}
              </form>
            )}

            {audit.verificationStats && (
              <section className="rounded-2xl border border-[#E7E2D8] bg-white p-4 text-xs text-[#57534E]">
                <h2 className="font-semibold uppercase tracking-wider text-[#181715]">
                  Code verification receipt
                </h2>
                <dl className="mt-2.5 grid grid-cols-2 gap-2 font-mono">
                  <div className="rounded-lg bg-[#FAF8F4] p-2.5">
                    <dt className="text-[10px] uppercase text-[#78716C]">Bill quotes</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#181715]">
                      {audit.verificationStats.billQuotesVerified}/
                      {audit.verificationStats.billQuotesChecked} verified
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] p-2.5">
                    <dt className="text-[10px] uppercase text-[#78716C]">Price quotes</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#181715]">
                      {audit.verificationStats.priceQuotesVerified} verified,{" "}
                      {audit.verificationStats.priceQuotesRejected} dropped
                    </dd>
                  </div>
                </dl>
                <p className="mt-2.5 text-[11px] text-[#78716C]">
                  Live tools used: {audit.verificationStats.providersUsed.join(", ")} ·{" "}
                  {(audit.verificationStats.durationMs / 1000).toFixed(1)}s
                  {audit.verificationStats.injectionAttemptsBlocked > 0
                    ? ` · ${audit.verificationStats.injectionAttemptsBlocked} prompt injection blocked`
                    : ""}
                </p>
              </section>
            )}
          </div>

          {/* Right column: Interactive Results Map + Verified Better Options */}
          <div className="space-y-5 lg:col-span-7">
            {hasMappedOptions && (
              <ResultsMap
                userLocation={audit.location}
                options={audit.options}
                selectedOptionId={selectedOptionId}
                onSelectOption={setSelectedOptionId}
              />
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-semibold text-[#181715]">
                  Nearby gems & live verified prices
                </h2>
                <span className="font-mono text-xs text-[#78716C]">
                  {audit.options.length} option{audit.options.length === 1 ? "" : "s"}
                </span>
              </div>

              {audit.options.length === 0 && isRunning && (
                <div className="rounded-2xl border border-[#E7E2D8] bg-white p-8 text-center text-sm text-[#57534E]">
                  Scouting real nearby businesses and scraping live pricing pages...
                </div>
              )}

              {audit.options.length === 0 && !isRunning && (
                <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 text-sm text-[#57534E]">
                  No providers returned verifiable results for this query. Try adding a
                  specific city or pasting a provider URL on the left.
                </div>
              )}

              {audit.options.map((option, idx) => (
                <OptionCard
                  key={option.id}
                  option={option}
                  rank={idx + 1}
                  currentTotal={currentTotal}
                  currentCycle={audit.billAudit?.billingCycle ?? "one_time"}
                  selected={selectedOptionId === option.id}
                  onSelect={() => setSelectedOptionId(option.id)}
                />
              ))}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
