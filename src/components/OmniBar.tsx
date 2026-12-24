import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowUp,
  ImagePlus,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Mic,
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
      setLocalError("Please use a PNG, JPG, or WEBP image.");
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
    if (dropped) handleFileSelection(dropped);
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
        setLocalError(
          /permission|denied/i.test(msg)
            ? "Microphone access was blocked. Type your bill instead."
            : "Voice input could not start. Type your bill instead."
        );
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
      const raw = err instanceof Error ? err.message : "";
      setLocalError(
        /denied|permission/i.test(raw)
          ? "Location access was blocked. Type a city instead."
          : "Could not detect your location. Type a city instead."
      );
    } finally {
      setIsLocating(false);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!value.trim() && !attachedFile) {
      setLocalError("Add a bill or describe what you paid first.");
      return;
    }
    setLocalError(null);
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

  const combinedError = error || localError;
  const isRecording = voiceState === "recording";
  const isConnectingVoice = voiceState === "connecting";

  return (
    <div className="w-full">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`overflow-hidden rounded-[10px] border bg-[#FFFFFF] transition-colors ${
          isDragging
            ? "border-[#0E6245] ring-2 ring-[#0E6245]/20"
            : "border-[#D1D1CA] focus-within:border-[#171715]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileInputChange}
          className="hidden"
        />

        {/* Bill input */}
        <div className="p-3.5 pb-2.5">
          <label htmlFor="windfall-bill-input" className="sr-only">
            Bill details
          </label>
          <textarea
            id="windfall-bill-input"
            rows={3}
            value={value}
            onChange={(e) => {
              setLocalError(null);
              onChange(e.target.value);
            }}
            onKeyDown={handleTextareaKeyDown}
            disabled={isSubmitting}
            placeholder="Front brakes, pads & rotors, $680"
            className="w-full resize-none border-0 bg-transparent text-[15px] leading-[1.45] text-[#171715] placeholder:text-[#8F8F88] focus:outline-none disabled:opacity-60"
          />

          {isDragging && (
            <div className="mt-2 rounded-[6px] border border-dashed border-[#0E6245] bg-[#ECF6F1] px-3 py-2 text-[13px] text-[#0E6245]">
              Drop image here
            </div>
          )}

          {attachedFile && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-[6px] bg-[#F7F7F5] px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                {attachedPreviewUrl && (
                  <img
                    src={attachedPreviewUrl}
                    alt="Attached bill"
                    className="h-8 w-8 shrink-0 rounded-[4px] border border-[#E6E6E1] object-cover"
                  />
                )}
                <span className="truncate text-[13px] text-[#171715]">
                  {attachedFile.name}{" "}
                  <span className="text-[12px] text-[#5F5F5A]">
                    {formatFileSize(attachedFile.size)}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleFileSelection(null)}
                aria-label="Remove attached bill"
                title="Remove"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] border-0 bg-transparent text-[#5F5F5A] hover:bg-[#E6E6E1] hover:text-[#C8232C]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSubmitting}
                aria-label={attachedFile ? "Replace bill image" : "Attach bill photo"}
                title={attachedFile ? "Replace photo" : "Attach photo"}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[7px] border border-transparent bg-transparent text-[#5F5F5A] transition-colors hover:bg-[#F7F7F5] hover:text-[#171715] disabled:opacity-50"
              >
                <ImagePlus className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => void handleToggleVoice()}
                disabled={isSubmitting}
                aria-pressed={isRecording}
                aria-label={isRecording ? "Stop voice input" : "Speak bill"}
                title={isRecording ? "Stop" : "Speak"}
                className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[7px] border transition-colors disabled:opacity-50 ${
                  isRecording
                    ? "border-[#C8232C]/25 bg-[#FDF2F2] px-2.5 text-[13px] font-medium text-[#C8232C]"
                    : "w-9 border-transparent bg-transparent text-[#5F5F5A] hover:bg-[#F7F7F5] hover:text-[#171715]"
                }`}
              >
                {isConnectingVoice ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin text-[#0E6245]" />
                ) : isRecording ? (
                  <>
                    <span className="wf-recording-dot inline-block h-2 w-2 rounded-full bg-[#C8232C]" />
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </>
                ) : (
                  <Mic className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting || (!value.trim() && !attachedFile)}
              aria-label="Find better prices"
              title="Search"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#0E6245] text-[#FFFFFF] transition-colors hover:bg-[#0A4D36] disabled:cursor-not-allowed disabled:bg-[#E6E6E1] disabled:text-[#8F8F88]"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-[18px] w-[18px] stroke-[2.25]" />
              )}
            </button>
          </div>
        </div>

        {/* Location strip */}
        <div className="flex items-center gap-1.5 border-t border-[#E6E6E1] bg-[#F7F7F5] px-3 py-1.5">
          <MapPin className="h-4 w-4 shrink-0 text-[#8F8F88]" aria-hidden="true" />
          <label htmlFor="windfall-location-input" className="sr-only">
            Location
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
            placeholder="City or ZIP"
            className="min-h-[34px] min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[#171715] placeholder:text-[#8F8F88] focus:outline-none disabled:opacity-60"
          />

          <button
            type="button"
            onClick={() => void handleGpsClick()}
            disabled={isSubmitting || isLocating}
            aria-label="Use current location"
            title="Auto"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent text-[#5F5F5A] transition-colors hover:bg-[#E6E6E1]/70 hover:text-[#171715] disabled:opacity-50"
          >
            {isLocating ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#0E6245]" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMapModalOpen(true)}
            disabled={isSubmitting}
            aria-label="Pick location on map"
            title="Pick on map"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent text-[#5F5F5A] transition-colors hover:bg-[#E6E6E1]/70 hover:text-[#171715] disabled:opacity-50 lg:hidden"
          >
            <MapIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {combinedError && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-[#C8232C]">
          {combinedError}
        </p>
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
