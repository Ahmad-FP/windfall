import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { SAMPLE_BILLS, type SampleBill } from "../../convex/lib/samples";
import type { LocationInput } from "../../convex/lib/types";
import { HomeBlueprintMap } from "../components/HomeBlueprintMap";
import { OmniBar } from "../components/OmniBar";
import { getClientKey } from "../lib/clientKey";
import { cleanText } from "../lib/format";
import { captureWindfallError } from "../lib/sentry";

interface HomeProps {
  onNavigate: (path: string) => void;
}

const SHORT_SAMPLE_NAMES: Record<string, string> = {
  "austin-brakes": "Brakes, Austin",
  "sf-wireless": "Wireless, San Francisco",
  "seattle-dental": "Dental, Seattle",
};

export function Home({ onNavigate }: HomeProps) {
  const [inputText, setInputText] = useState("");
  const [inputMode, setInputMode] = useState<
    "text" | "voice" | "image" | "sample"
  >("text");
  const [location, setLocation] = useState<LocationInput>({
    label: "",
    source: "typed",
  });
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createAudit = useMutation(api.audits.createAudit);
  const generateUploadUrl = useMutation(api.audits.generateUploadUrl);
  const mintStreamingToken = useAction(api.voice.mintStreamingToken);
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
      setError("Add a bill or describe what you paid first.");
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
          throw new Error("Could not upload that image. Please try again.");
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
        err instanceof Error
          ? err.message
          : "Something went wrong starting your search. Please try again.";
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
    <div className="relative flex min-h-screen flex-col bg-[#FFFFFF] lg:h-screen lg:flex-row lg:overflow-hidden">
      {/* Left utility workbench */}
      <div className="relative z-10 flex w-full flex-col bg-[#FFFFFF] px-5 py-5 lg:w-[468px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-[#E6E6E1] lg:px-7 lg:py-6">
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left"
          >
            <img src="/windfall.svg" alt="" className="h-6 w-6" />
            <span className="text-[16px] font-semibold tracking-[-0.015em] text-[#171715]">
              Windfall
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("/verify")}
            className="cursor-pointer border-0 bg-transparent text-[14px] text-[#5F5F5A] hover:text-[#171715]"
          >
            How it works
          </button>
        </header>

        <main className="mt-9 lg:mt-11">
          <h1 className="text-[30px] font-semibold leading-[1.12] tracking-[-0.02em] text-[#171715] sm:text-[34px]">
            Find hidden gems,
            <br />
            better prices
          </h1>

          <div className="mt-5">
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
          </div>

          {/* Sample bills */}
          <section className="mt-8">
            <h2 className="text-[12px] font-medium text-[#5F5F5A]">
              Examples
            </h2>
            <div className="mt-1.5 divide-y divide-[#E6E6E1] border-y border-[#E6E6E1]">
              {SAMPLE_BILLS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSampleClick(sample)}
                  className="flex w-full cursor-pointer items-baseline justify-between gap-4 border-0 bg-transparent py-2.5 text-left transition-colors hover:bg-[#F7F7F5] disabled:opacity-50"
                >
                  <span className="text-[14px] font-medium text-[#0E6245]">
                    {SHORT_SAMPLE_NAMES[sample.id] ?? sample.shortLabel}
                  </span>
                  <span className="text-[14px] font-medium text-[#171715]">
                    {sample.priceTag}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Recent live checks */}
          {recentAudits && recentAudits.length > 0 && (
            <section className="mt-7">
              <h2 className="text-[12px] font-medium text-[#5F5F5A]">Recent</h2>
              <div className="mt-1.5 divide-y divide-[#E6E6E1] border-y border-[#E6E6E1]">
                {recentAudits.slice(0, 3).map((item) => (
                  <button
                    key={item.shareCode}
                    type="button"
                    onClick={() => onNavigate(`/audit/${item.shareCode}`)}
                    className="flex w-full cursor-pointer items-baseline justify-between gap-3 border-0 bg-transparent py-2.5 text-left transition-colors hover:bg-[#F7F7F5]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[14px] text-[#171715]">
                        {cleanText(item.serviceSummary)}
                      </div>
                      <div className="truncate text-[12px] text-[#5F5F5A]">
                        {item.locationLabel} · {item.optionCount} options
                      </div>
                    </div>
                    {item.bestSavingsLabel && (
                      <span className="shrink-0 text-[13px] font-semibold text-[#0E6245]">
                        {item.bestSavingsLabel.replace(/^Save\s+/i, "-")}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Right full-bleed interactive map (click anywhere to set pin) */}
      <div className="relative h-[220px] w-full border-t border-[#E6E6E1] lg:h-full lg:flex-1 lg:border-t-0">
        <HomeBlueprintMap
          location={location}
          onPinSelect={(pinned) => setLocation(pinned)}
        />
      </div>
    </div>
  );
}
