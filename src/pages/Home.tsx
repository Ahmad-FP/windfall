import { useAction, useMutation, useQuery } from "convex/react";
import { ArrowRight, CheckCircle2, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { SAMPLE_BILLS, type SampleBill } from "../../convex/lib/samples";
import type { LocationInput } from "../../convex/lib/types";
import { OmniBar } from "../components/OmniBar";
import { getClientKey } from "../lib/clientKey";
import { captureWindfallError } from "../lib/sentry";

interface HomeProps {
  onNavigate: (path: string) => void;
}

export function Home({ onNavigate }: HomeProps) {
  const [inputText, setInputText] = useState("");
  const [inputMode, setInputMode] = useState<"text" | "voice" | "image" | "sample">("text");
  const [location, setLocation] = useState<LocationInput>({
    label: "",
    source: "typed",
  });
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createAudit = useMutation(api.audits.createAudit);
  const generateUploadUrl = useMutation(api.audits.generateUploadUrl);
  const mintStreamingToken = useAction(api.voice.mintStreamingToken);
  const showcase = useQuery(api.audits.getLatestShowcase);
  const recentAudits = useQuery(api.audits.listRecentAudits, { limit: 4 });

  useEffect(() => {
    if (!attachedFile) {
      setAttachedPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(attachedFile);
    setAttachedPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachedFile]);

  const handleAttachFile = (file: File | null) => {
    setAttachedFile(file);
    if (file) {
      setInputMode("image");
      setError(null);
    }
  };

  const handleGetVoiceToken = async () => {
    setInputMode("voice");
    return await mintStreamingToken({ clientKey: getClientKey() });
  };

  const submitAudit = async (override?: {
    rawInput: string;
    location: LocationInput;
    mode: "text" | "voice" | "image" | "sample";
  }) => {
    const raw = (override?.rawInput ?? inputText).trim();
    const loc = override?.location ?? location;
    const mode = override?.mode ?? (attachedFile ? "image" : inputMode);

    if (!raw && !attachedFile) {
      setError("Speak your bill, type a quick summary, or attach a screenshot first.");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      let imageStorageId = undefined;
      if (!override && attachedFile) {
        const uploadUrl = await generateUploadUrl();
        const uploadRes = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": attachedFile.type || "image/png" },
          body: attachedFile,
        });
        if (!uploadRes.ok) {
          throw new Error("Could not upload the attached bill image.");
        }
        const uploaded = (await uploadRes.json()) as { storageId: string };
        imageStorageId = uploaded.storageId as never;
      }

      const finalLocation: LocationInput = {
        label: loc.label.trim() || "United States",
        lat: loc.lat,
        lng: loc.lng,
        source: loc.label.trim() ? loc.source : "typed",
      };

      const res = await createAudit({
        rawInput: raw,
        inputMode: mode,
        location: finalLocation,
        imageStorageId,
        clientKey: getClientKey(),
      });

      onNavigate(`/audit/${res.shareCode}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not start the audit. Try again.";
      setError(message);
      captureWindfallError(err, { area: "createAudit", mode });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSampleClick = (sample: SampleBill) => {
    setInputText(sample.rawInput);
    setLocation(sample.location);
    setAttachedFile(null);
    setInputMode("sample");
    void submitAudit({
      rawInput: sample.rawInput,
      location: sample.location,
      mode: "sample",
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-6">
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="flex items-center gap-2.5 text-left"
        >
          <img src="/windfall.svg" alt="" className="h-7 w-7" />
          <span className="font-serif text-xl font-semibold tracking-tight text-[#181715]">
            Windfall
          </span>
        </button>

        <nav className="flex items-center gap-5 text-sm">
          <button
            type="button"
            onClick={() => onNavigate("/verify")}
            className="text-[#57534E] underline-offset-4 transition-colors hover:text-[#181715] hover:underline"
          >
            How it checks itself
          </button>
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-20 pt-8 sm:pt-14">
        <section className="text-center">
          <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#181715] sm:text-5xl">
            Find hidden gems, better prices.
          </h1>
          <p className="mx-auto mt-3.5 max-w-xl text-base leading-relaxed text-[#57534E] sm:text-lg">
            Speak your truth or attach a bill. Windfall checks the math, scouts real
            nearby spots and live price pages, and throws out any quote it cannot prove.
          </p>
        </section>

        <section className="mt-8">
          <OmniBar
            value={inputText}
            onChange={(val) => {
              setInputText(val);
              if (inputMode === "sample") setInputMode("text");
            }}
            location={location}
            onLocationChange={setLocation}
            attachedFile={attachedFile}
            attachedPreviewUrl={attachedPreviewUrl}
            onAttachFile={handleAttachFile}
            getVoiceToken={handleGetVoiceToken}
            isSubmitting={isSubmitting}
            onSubmit={() => void submitAudit()}
            error={error}
          />
        </section>

        <section className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-[#78716C]">
            Try a real bill
          </span>
          {SAMPLE_BILLS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSampleClick(sample)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E2D8] bg-white px-3 py-1.5 text-xs font-medium text-[#292524] transition-colors hover:border-[#181715] hover:bg-[#F5F2EB] disabled:opacity-50"
            >
              <span>{sample.shortLabel}</span>
              <span className="font-mono text-[#166534]">{sample.priceTag}</span>
            </button>
          ))}
        </section>

        {showcase && showcase.billAudit && (
          <section className="mt-14 border-t border-[#E7E2D8] pt-10">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#57534E]">
                <Sparkles className="h-3.5 w-3.5 text-[#166534]" />
                <span>Real recorded audit</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(`/audit/${showcase.shareCode}`)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#181715] underline-offset-4 hover:underline"
              >
                <span>Open full receipt</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              onClick={() => onNavigate(`/audit/${showcase.shareCode}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  onNavigate(`/audit/${showcase.shareCode}`);
                }
              }}
              className="cursor-pointer rounded-2xl border border-[#E7E2D8] bg-white p-5 transition-colors hover:border-[#181715]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#181715]">
                    {showcase.billAudit.serviceSummary}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#57534E]">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{showcase.location.label}</span>
                    <span>·</span>
                    <span className="font-mono">
                      ${(
                        showcase.billAudit.statedTotal ??
                        showcase.billAudit.computedSubtotal + showcase.billAudit.taxOrFees
                      ).toFixed(2)}
                    </span>
                  </p>
                </div>

                {showcase.bestSavingsLabel ? (
                  <span className="rounded-md bg-[#DCFCE7] px-2.5 py-1 font-mono text-xs font-semibold text-[#166534]">
                    {showcase.bestSavingsLabel}
                  </span>
                ) : (
                  <span className="rounded-md bg-[#FEF3C7] px-2.5 py-1 font-mono text-xs font-semibold text-[#92400E]">
                    {showcase.options.length} nearby spots found
                  </span>
                )}
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {showcase.options.slice(0, 2).map((opt) => (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-[#ECE8DF] bg-[#FAF8F4] px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#181715]">
                        {opt.name}
                      </span>
                      {opt.priceStatus === "verified_price" && opt.verifiedPrice !== undefined ? (
                        <span className="font-mono text-xs font-semibold text-[#166534]">
                          ${opt.verifiedPrice}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-[#92400E]">
                          Call to confirm
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#57534E]">
                      {opt.rating
                        ? `${opt.rating.toFixed(1)} stars (${opt.reviewCount ?? 0} Google reviews)`
                        : opt.priceQuote
                          ? `"${opt.priceQuote.slice(0, 72)}..."`
                          : "Live web source verified"}
                    </p>
                  </div>
                ))}
              </div>

              {showcase.verificationStats && (
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#ECE8DF] pt-3 text-[11px] text-[#57534E]">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" />
                    {showcase.verificationStats.billQuotesVerified} bill lines verified
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#166534]" />
                    {showcase.verificationStats.priceQuotesRejected} unverified AI guesses dropped
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        {recentAudits && recentAudits.length > 1 && (
          <section className="mt-8">
            <p className="mb-2.5 text-xs font-medium uppercase tracking-wider text-[#78716C]">
              Recent live checks
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {recentAudits.slice(0, 4).map((item) => (
                <button
                  key={item.shareCode}
                  type="button"
                  onClick={() => onNavigate(`/audit/${item.shareCode}`)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E2D8] bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#181715]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#181715]">
                      {item.serviceSummary}
                    </p>
                    <p className="truncate text-[11px] text-[#78716C]">
                      {item.locationLabel} · {item.optionCount} options
                    </p>
                  </div>
                  {item.bestSavingsLabel && (
                    <span className="shrink-0 font-mono text-xs font-semibold text-[#166534]">
                      {item.bestSavingsLabel}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
