import { useEffect, useRef, useState, type FormEvent } from "react";
import L from "leaflet";
import { Loader2, LocateFixed, Search, X } from "lucide-react";
import type { LocationInput } from "../../convex/lib/types";
import {
  forwardGeocode,
  getBrowserLocation,
  reverseGeocode,
} from "../lib/geocode";

export interface MapPinModalProps {
  open: boolean;
  initialLocation: LocationInput;
  onClose: () => void;
  onConfirm: (loc: LocationInput) => void;
}

const DEFAULT_COORDS = {
  lat: 30.2672,
  lng: -97.7431,
  label: "Austin, TX",
};

const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";
const TILE_ATTRIBUTION = "Tiles &copy; Esri";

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

  const [lat, setLat] = useState<number>(DEFAULT_COORDS.lat);
  const [lng, setLng] = useState<number>(DEFAULT_COORDS.lng);
  const [label, setLabel] = useState<string>(DEFAULT_COORDS.label);
  const [source, setSource] = useState<"pin" | "gps">("pin");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolveCoords = (nextLat: number, nextLng: number) => {
    const seq = ++geocodeSeqRef.current;
    setIsResolving(true);
    void reverseGeocode(nextLat, nextLng)
      .then((resolved) => {
        if (seq === geocodeSeqRef.current) setLabel(resolved);
      })
      .finally(() => {
        if (seq === geocodeSeqRef.current) setIsResolving(false);
      });
  };

  useEffect(() => {
    if (!open) return;

    const hasInitialCoords =
      typeof initialLocation.lat === "number" &&
      Number.isFinite(initialLocation.lat) &&
      typeof initialLocation.lng === "number" &&
      Number.isFinite(initialLocation.lng);

    const startLat = hasInitialCoords
      ? (initialLocation.lat as number)
      : DEFAULT_COORDS.lat;
    const startLng = hasInitialCoords
      ? (initialLocation.lng as number)
      : DEFAULT_COORDS.lng;

    setLat(startLat);
    setLng(startLng);
    setLabel(
      initialLocation.label.trim() ||
        (hasInitialCoords ? "Finding place..." : DEFAULT_COORDS.label)
    );
    setSource(initialLocation.source === "gps" ? "gps" : "pin");
    setSearchQuery("");
    setError(null);

    if (hasInitialCoords && !initialLocation.label.trim()) {
      resolveCoords(startLat, startLng);
    }
  }, [open, initialLocation]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !mapContainerRef.current) return;

    const hasInitialCoords =
      typeof initialLocation.lat === "number" &&
      Number.isFinite(initialLocation.lat) &&
      typeof initialLocation.lng === "number" &&
      Number.isFinite(initialLocation.lng);

    const startLat = hasInitialCoords
      ? (initialLocation.lat as number)
      : DEFAULT_COORDS.lat;
    const startLng = hasInitialCoords
      ? (initialLocation.lng as number)
      : DEFAULT_COORDS.lng;

    const map = L.map(mapContainerRef.current, {
      center: [startLat, startLng],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 18,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      draggable: true,
      icon: createUserPinIcon(),
    }).addTo(map);

    const handleMove = (nextLat: number, nextLng: number) => {
      setLat(nextLat);
      setLng(nextLng);
      setSource("pin");
      setError(null);
      resolveCoords(nextLat, nextLng);
    };

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      handleMove(pos.lat, pos.lng);
    });

    map.on("click", (event: L.LeafletMouseEvent) => {
      marker.setLatLng(event.latlng);
      handleMove(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => map.invalidateSize(), 60);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const moveMapTo = (nextLat: number, nextLng: number, zoom = 13) => {
    if (markerRef.current) markerRef.current.setLatLng([nextLat, nextLng]);
    if (mapRef.current) mapRef.current.setView([nextLat, nextLng], zoom);
  };

  const handleSearchSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    setIsSearching(true);
    setError(null);
    try {
      const found = await forwardGeocode(trimmed);
      if (!found) {
        setError("No matching place found.");
        return;
      }
      setLat(found.lat);
      setLng(found.lng);
      setLabel(found.label);
      setSource("pin");
      moveMapTo(found.lat, found.lng, 13);
    } catch {
      setError("No matching place found.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleUseGps = async () => {
    setIsLocating(true);
    setError(null);
    try {
      const gps = await getBrowserLocation();
      setLat(gps.lat);
      setLng(gps.lng);
      setLabel(gps.label);
      setSource("gps");
      moveMapTo(gps.lat, gps.lng, 14);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      setError(
        /denied|permission/i.test(raw)
          ? "Location permission was blocked. Type a city instead."
          : "Could not detect your location. Type a city instead."
      );
    } finally {
      setIsLocating(false);
    }
  };

  const handleConfirm = () => {
    onConfirm({
      label: label.trim() || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      source,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171715]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-pin-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-[10px] border border-[#D1D1CA] bg-[#FFFFFF] shadow-[0_20px_50px_rgba(23,23,21,0.22)]">
        <div className="flex items-center justify-between border-b border-[#E6E6E1] px-4 py-2.5">
          <h2
            id="map-pin-modal-title"
            className="text-[16px] font-semibold text-[#171715]"
          >
            Choose location
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border-0 bg-transparent text-[#5F5F5A] hover:bg-[#F7F7F5] hover:text-[#171715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex items-center gap-2 border-b border-[#E6E6E1] bg-[#F7F7F5] px-4 py-2"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search city or address"
            className="min-h-[36px] min-w-0 flex-1 rounded-[6px] border border-[#D1D1CA] bg-[#FFFFFF] px-3 text-[14px] text-[#171715] placeholder:text-[#8F8F88] focus:border-[#0E6245] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSearching || !searchQuery.trim()}
            aria-label="Search place"
            title="Search"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-[#D1D1CA] bg-[#FFFFFF] text-[#171715] hover:border-[#0E6245] hover:text-[#0E6245] disabled:opacity-40"
          >
            {isSearching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleUseGps()}
            disabled={isLocating}
            aria-label="Use current location"
            title="Auto"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] text-[#0E6245] hover:bg-[#ECF6F1] disabled:opacity-40"
          >
            {isLocating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
          </button>
        </form>

        {error && (
          <p className="border-b border-[#E6E6E1] bg-[#FDF2F2] px-4 py-2 text-[13px] text-[#C8232C]">
            {error}
          </p>
        )}

        <div className="h-72 w-full sm:h-80">
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E6E6E1] bg-[#FFFFFF] px-4 py-3">
          <div className="min-w-0 truncate text-[14px] font-medium text-[#171715]">
            {isResolving ? "Finding place..." : label}
          </div>
          <button
            type="button"
            onClick={handleConfirm}
            className="min-h-[36px] shrink-0 cursor-pointer rounded-[6px] bg-[#0E6245] px-4 text-[14px] font-medium text-[#FFFFFF] hover:bg-[#0A4D36]"
          >
            Use location
          </button>
        </div>
      </div>
    </div>
  );
}
