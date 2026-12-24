import { useEffect, useRef, useState, type FormEvent } from "react";
import L from "leaflet";
import { Crosshair, Loader2, MapPin, Search, X } from "lucide-react";
import type { LocationInput } from "../../convex/lib/types";
import {
  forwardGeocode,
  getBrowserLocation,
  reverseGeocode,
} from "../lib/geocode";

export interface MapPinModalProps {
  open: boolean;
  initialLocation?: LocationInput;
  onClose: () => void;
  onConfirm: (loc: LocationInput) => void;
}

const DEFAULT_COORDS = {
  lat: 30.2672,
  lng: -97.7431,
  label: "Austin, TX",
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function createUserPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "wf-pin-wrapper",
    html: '<div class="wf-pin-user" aria-hidden="true"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export function MapPinModal({
  open,
  initialLocation,
  onClose,
  onConfirm,
}: MapPinModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const geocodeSeqRef = useRef(0);

  const hasInitialCoords =
    typeof initialLocation?.lat === "number" &&
    Number.isFinite(initialLocation.lat) &&
    typeof initialLocation?.lng === "number" &&
    Number.isFinite(initialLocation.lng);

  const [pinLat, setPinLat] = useState<number>(
    hasInitialCoords ? (initialLocation!.lat as number) : DEFAULT_COORDS.lat
  );
  const [pinLng, setPinLng] = useState<number>(
    hasInitialCoords ? (initialLocation!.lng as number) : DEFAULT_COORDS.lng
  );
  const [placeLabel, setPlaceLabel] = useState<string>(
    initialLocation?.label?.trim() || DEFAULT_COORDS.label
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isResolvingLabel, setIsResolvingLabel] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const resolveLabelForCoords = async (lat: number, lng: number) => {
    const seq = ++geocodeSeqRef.current;
    setIsResolvingLabel(true);
    try {
      const label = await reverseGeocode(lat, lng);
      if (seq === geocodeSeqRef.current) {
        setPlaceLabel(label);
      }
    } finally {
      if (seq === geocodeSeqRef.current) {
        setIsResolvingLabel(false);
      }
    }
  };

  const moveMapAndMarker = (lat: number, lng: number, zoom = 14) => {
    setPinLat(lat);
    setPinLng(lng);

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
    if (mapRef.current) {
      if (prefersReducedMotion()) {
        mapRef.current.setView([lat, lng], zoom, { animate: false });
      } else {
        mapRef.current.flyTo([lat, lng], zoom, { duration: 0.65 });
      }
    }
  };

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !mapContainerRef.current) return;

    setStatusError(null);
    setSearchQuery("");

    const startLat =
      typeof initialLocation?.lat === "number" &&
      Number.isFinite(initialLocation.lat)
        ? initialLocation.lat
        : DEFAULT_COORDS.lat;
    const startLng =
      typeof initialLocation?.lng === "number" &&
      Number.isFinite(initialLocation.lng)
        ? initialLocation.lng
        : DEFAULT_COORDS.lng;
    const startLabel = initialLocation?.label?.trim() || DEFAULT_COORDS.label;

    setPinLat(startLat);
    setPinLng(startLng);
    setPlaceLabel(startLabel);

    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      draggable: true,
      icon: createUserPinIcon(),
      title: "Drag to adjust your location",
    }).addTo(map);

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      setPinLat(pos.lat);
      setPinLng(pos.lng);
      setStatusError(null);
      void resolveLabelForCoords(pos.lat, pos.lng);
    });

    map.on("click", (event: L.LeafletMouseEvent) => {
      const { lat, lng } = event.latlng;
      marker.setLatLng([lat, lng]);
      setPinLat(lat);
      setPinLng(lng);
      setStatusError(null);
      void resolveLabelForCoords(lat, lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 60);

    // If the user typed a city without coordinates, center the map there automatically
    let cancelled = false;
    if (
      initialLocation?.label?.trim() &&
      (initialLocation.lat === undefined || initialLocation.lng === undefined)
    ) {
      void forwardGeocode(initialLocation.label).then((found) => {
        if (cancelled || !found) return;
        setPlaceLabel(found.label);
        moveMapAndMarker(found.lat, found.lng, 13);
      });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(resizeTimer);
      geocodeSeqRef.current += 1;
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [open, initialLocation?.lat, initialLocation?.lng, initialLocation?.label]);

  if (!open) return null;

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    setIsSearching(true);
    setStatusError(null);
    try {
      const found = await forwardGeocode(trimmed);
      if (!found) {
        setStatusError(
          "No matching place found. Try a city name, ZIP code, or neighborhood."
        );
        return;
      }
      geocodeSeqRef.current += 1;
      setPlaceLabel(found.label);
      moveMapAndMarker(found.lat, found.lng, 14);
    } finally {
      setIsSearching(false);
    }
  };

  const handleUseGps = async () => {
    setIsLocating(true);
    setStatusError(null);
    try {
      const located = await getBrowserLocation();
      geocodeSeqRef.current += 1;
      setPlaceLabel(located.label);
      moveMapAndMarker(located.lat, located.lng, 14);
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : "Could not read your GPS position."
      );
    } finally {
      setIsLocating(false);
    }
  };

  const handleConfirm = () => {
    const cleanLabel =
      placeLabel.trim() || `${pinLat.toFixed(4)}, ${pinLng.toFixed(4)}`;
    onConfirm({
      label: cleanLabel,
      lat: Number(pinLat.toFixed(6)),
      lng: Number(pinLng.toFixed(6)),
      source: "pin",
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-pin-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7E2D8] bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E7E2D8] bg-[#FFFFFF] px-4 py-3.5 sm:px-5">
          <div>
            <h2
              id="map-pin-modal-title"
              className="font-serif text-lg font-semibold text-[#181715]"
            >
              Pin your location
            </h2>
            <p className="text-xs text-[#57534E]">
              Click anywhere on the map or drag the pin to narrow local shop prices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] text-[#57534E] transition-colors hover:border-[#181715] hover:text-[#181715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-2 border-b border-[#E7E2D8] bg-[#FAF8F4] px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to city or address"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FFFFFF] py-2 pl-9 pr-3 text-sm text-[#181715] placeholder:text-[#57534E]/75 focus:border-[#181715] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !searchQuery.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#181715] transition-colors hover:border-[#181715] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Jump"
              )}
            </button>
          </form>

          <button
            type="button"
            onClick={handleUseGps}
            disabled={isLocating}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#181715] transition-colors hover:border-[#181715] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLocating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Crosshair className="h-4 w-4" />
            )}
            Use my GPS
          </button>
        </div>

        {statusError && (
          <div
            role="alert"
            className="border-b border-[#991B1B]/20 bg-[#FEE2E2] px-4 py-2 text-xs font-medium text-[#991B1B] sm:px-5"
          >
            {statusError}
          </div>
        )}

        <div className="relative h-72 w-full sm:h-80">
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        <div className="flex flex-col gap-3 border-t border-[#E7E2D8] bg-[#FFFFFF] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#181715]">
              <MapPin className="h-4 w-4 shrink-0 text-[#181715]" />
              <span className="truncate">
                {isResolvingLabel ? "Resolving place name..." : placeLabel}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#57534E]">
              {pinLat.toFixed(4)}, {pinLng.toFixed(4)}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3.5 py-2 text-sm font-medium text-[#57534E] transition-colors hover:border-[#181715] hover:text-[#181715]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="rounded-lg bg-[#181715] px-4 py-2 text-sm font-semibold text-[#FAF8F4] transition-opacity hover:opacity-90"
            >
              Attach this location
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
