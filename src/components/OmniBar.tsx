import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowRight,
  Crosshair,
  Loader2,
  MapPin,
  Mic,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import type { LocationInput } from "../../convex/lib/types";
import { getBrowserLocation } from "../lib/geocode";
import { VoiceTranscriber, type VoiceSessionState } from "../lib/voice";
import { MapPinModal } from "./MapPinModal";

export interface OmniBarProps {
  value: string;
  onChange: (v: string) => void;
  location: LocationInput;
  onLocationChange: (loc: LocationInput) => void;
  attachedFile: File | null;
  attachedPreviewUrl: string | null;
  onAttachFile: (f: File | null) => void;
  getVoiceToken: () => Promise<{ token: string }>;
  isSubmitting: boolean;
  onSubmit: () => void;
  error?: string | null;
}

const ACCEPTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function OmniBar({
  value,
  onChange,
  location,
  onLocationChange,
  attachedFile,
  attachedPreviewUrl,
  onAttachFile,
  getVoiceToken,
  isSubmitting,
  onSubmit,
  error,
}: OmniBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transcriberRef = useRef<VoiceTranscriber | null>(null);
  const voiceBaseTextRef = useRef<string>("");

  const [isDragging, setIsDragging] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceSessionState>("idle");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (transcriberRef.current) {
        void transcriberRef.current.stop();
        transcriberRef.current = null;
      }
    };
  }, []);

  const combineWithBase = (transcript: string): string => {
    const base = voiceBaseTextRef.current.trim();
    const spoken = transcript.trim();
    if (!base) return spoken;
    if (!spoken) return base;
    return `${base} ${spoken}`;
  };

  const handleFileSelection = (file: File | null) => {
    setLocalError(null);
    if (!file) {
      onAttachFile(null);
      return;
    }

    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setLocalError("Please attach a PNG, JPG, or WEBP photo or screenshot.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setLocalError("Image must be under 10 MB.");
      return;
    }

    onAttachFile(file);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    handleFileSelection(selected);
    event.target.value = "";
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0] ?? null;
    if (dropped) {
      handleFileSelection(dropped);
    }
  };

  const handleToggleVoice = async () => {
    setLocalError(null);

    if (voiceState === "recording" || voiceState === "connecting") {
      if (transcriberRef.current) {
        await transcriberRef.current.stop();
        transcriberRef.current = null;
      }
      return;
    }

    voiceBaseTextRef.current = value;

    const transcriber = new VoiceTranscriber({
      getToken: getVoiceToken,
      onStateChange: (next) => setVoiceState(next),
      onPartial: (fullTranscript) => {
        onChange(combineWithBase(fullTranscript));
      },
      onFinal: (fullTranscript) => {
        onChange(combineWithBase(fullTranscript));
      },
      onError: (msg) => {
        setLocalError(msg);
      },
    });

    transcriberRef.current = transcriber;
    try {
      await transcriber.start();
    } catch {
      transcriberRef.current = null;
    }
  };

  const handleGpsClick = async () => {
    setLocalError(null);
    setIsLocating(true);
    try {
      const located = await getBrowserLocation();
      onLocationChange({
        label: located.label,
        lat: Number(located.lat.toFixed(6)),
        lng: Number(located.lng.toFixed(6)),
        source: "gps",
      });
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : "Could not read your GPS location."
      );
    } finally {
      setIsLocating(false);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!value.trim() && !attachedFile) return;

    if (transcriberRef.current && voiceState === "recording") {
      await transcriberRef.current.stop();
      transcriberRef.current = null;
    }
    onSubmit();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void handleSubmit();
    }
  };

  const hasPinnedCoords =
    typeof location.lat === "number" &&
    Number.isFinite(location.lat) &&
    typeof location.lng === "number" &&
    Number.isFinite(location.lng);

  const canSubmit =
    !isSubmitting && (Boolean(value.trim()) || Boolean(attachedFile));
  const combinedError = error || localError;
  const isRecording = voiceState === "recording";
  const isConnectingVoice = voiceState === "connecting";

  return (
    <div className="w-full">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`overflow-hidden rounded-2xl border bg-[#FFFFFF] shadow-[0_8px_30px_-18px_rgba(24,23,21,0.22)] transition-colors ${
          isDragging
            ? "border-[#181715] ring-2 ring-[#181715]/15"
            : "border-[#E7E2D8] focus-within:border-[#181715]"
        }`}
      >
        <div className="p-4 sm:p-5">
          <label htmlFor="windfall-bill-input" className="sr-only">
            Speak your bill or paste line items
          </label>
          <textarea
            id="windfall-bill-input"
            rows={3}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            disabled={isSubmitting}
            placeholder="Speak your bill, paste line items, or drop a photo of a quote or receipt..."
            className="w-full resize-none bg-transparent text-base leading-relaxed text-[#181715] placeholder:text-[#57534E]/75 focus:outline-none disabled:opacity-60"
          />

          {attachedFile && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2">
              <div className="flex min-w-0 items-center gap-3">
                {attachedPreviewUrl ? (
                  <img
                    src={attachedPreviewUrl}
                    alt="Attached bill preview"
                    className="h-10 w-10 shrink-0 rounded-md border border-[#E7E2D8] object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#E7E2D8] bg-[#FFFFFF] text-[#57534E]">
                    <Paperclip className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[#181715]">
                    {attachedFile.name}
                  </div>
                  <div className="font-mono text-[11px] text-[#57534E]">
                    {formatFileSize(attachedFile.size)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleFileSelection(null)}
                aria-label="Remove attached bill"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#57534E] transition-colors hover:bg-[#E7E2D8]/60 hover:text-[#181715]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {isDragging && (
            <div className="mt-3 rounded-xl border border-dashed border-[#181715] bg-[#FAF8F4] px-3 py-2.5 text-center text-xs font-medium text-[#181715]">
              Drop your PNG, JPG, or WEBP bill image to attach it
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-[#181715] transition-colors hover:border-[#181715] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Paperclip className="h-3.5 w-3.5" />
                {attachedFile ? "Replace image" : "Attach bill"}
              </button>

              <button
                type="button"
                onClick={handleToggleVoice}
                disabled={isSubmitting}
                aria-pressed={isRecording}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  isRecording
                    ? "border-[#991B1B] bg-[#FEE2E2] text-[#991B1B]"
                    : "border-[#E7E2D8] bg-[#FAF8F4] text-[#181715] hover:border-[#181715]"
                }`}
              >
                {isConnectingVoice ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Connecting...
                  </>
                ) : isRecording ? (
                  <>
                    <span className="wf-recording-dot h-2 w-2 rounded-full bg-[#991B1B]" />
                    <Square className="h-3 w-3 fill-current" />
                    Listening (stop)
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Speak
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#181715] px-4 py-2 text-sm font-semibold text-[#FAF8F4] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Auditing...
                </>
              ) : (
                <>
                  Find better prices
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline location strip */}
        <div className="flex flex-col gap-2 border-t border-[#E7E2D8] bg-[#FAF8F4] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-[#57534E]" />
            <label htmlFor="windfall-location-input" className="sr-only">
              City, ZIP code, or neighborhood
            </label>
            <input
              id="windfall-location-input"
              type="text"
              value={location.label}
              onChange={(e) =>
                onLocationChange({
                  label: e.target.value,
                  source: "typed",
                })
              }
              disabled={isSubmitting}
              placeholder="City, ZIP, or neighborhood (e.g. Austin, TX)"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#181715] placeholder:text-[#57534E]/75 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasPinnedCoords && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#166534]/25 bg-[#DCFCE7] px-2 py-1 font-mono text-[11px] font-medium text-[#166534]">
                <span>{location.source === "gps" ? "GPS" : "Pinned"}</span>
                <span>
                  {location.lat!.toFixed(4)}, {location.lng!.toFixed(4)}
                </span>
              </span>
            )}

            <button
              type="button"
              onClick={() => void handleGpsClick()}
              disabled={isSubmitting || isLocating}
              className="inline-flex items-center gap-1 rounded-md border border-[#E7E2D8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#181715] transition-colors hover:border-[#181715] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLocating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Crosshair className="h-3.5 w-3.5" />
              )}
              GPS
            </button>

            <button
              type="button"
              onClick={() => setMapModalOpen(true)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1 rounded-md border border-[#E7E2D8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#181715] transition-colors hover:border-[#181715] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MapPin className="h-3.5 w-3.5" />
              Pin on map
            </button>
          </div>
        </div>
      </div>

      {combinedError && (
        <div
          role="alert"
          className="mt-2.5 rounded-xl border border-[#991B1B]/25 bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
        >
          {combinedError}
        </div>
      )}

      <MapPinModal
        open={mapModalOpen}
        initialLocation={location}
        onClose={() => setMapModalOpen(false)}
        onConfirm={(pinned) => {
          onLocationChange(pinned);
          setMapModalOpen(false);
        }}
      />
    </div>
  );
}
