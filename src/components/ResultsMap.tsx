import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { MapPin } from "lucide-react";
import type {
  BillingCycle,
  LocationInput,
  VerifiedOption,
} from "../../convex/lib/types";

export interface ResultsMapProps {
  userLocation: LocationInput;
  options: VerifiedOption[];
  selectedOptionId?: string | null;
  onSelectOption?: (id: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCycleSuffix(cycle: BillingCycle): string {
  if (cycle === "monthly") return "/mo";
  if (cycle === "annual") return "/yr";
  return "";
}

function formatOptionPinLabel(option: VerifiedOption): string {
  if (typeof option.rating === "number" && Number.isFinite(option.rating)) {
    return `${option.rating.toFixed(1)}*`;
  }
  return option.priceStatus === "verified_price" ? "Price" : "Call";
}

function createShopPinIcon(option: VerifiedOption, selected: boolean): L.DivIcon {
  const variant =
    option.priceStatus === "verified_price"
      ? "wf-pin-shop--verified"
      : "wf-pin-shop--call";
  const selectedClass = selected ? " wf-pin-shop--selected" : "";
  const label = escapeHtml(formatOptionPinLabel(option));

  return L.divIcon({
    className: "wf-pin-wrapper",
    html: `<div class="wf-pin-shop ${variant}${selectedClass}">${label}</div>`,
    iconSize: [52, 28],
    iconAnchor: [26, 28],
    popupAnchor: [0, -28],
  });
}

function createUserPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "wf-pin-wrapper",
    html: '<div class="wf-pin-user" aria-hidden="true"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -14],
  });
}

function buildOptionPopupHtml(option: VerifiedOption): string {
  const name = escapeHtml(option.name);
  const priceLine =
    option.priceStatus === "verified_price" &&
    typeof option.verifiedPrice === "number"
      ? `<span style="color:#166534;font-weight:700;font-family:var(--font-mono);">$${option.verifiedPrice.toFixed(2)}${formatCycleSuffix(option.billingCycle)} verified</span>`
      : `<span style="color:#92400E;font-weight:600;">Call to confirm</span>`;

  const metaParts: string[] = [];
  if (typeof option.rating === "number" && Number.isFinite(option.rating)) {
    const reviews =
      typeof option.reviewCount === "number"
        ? ` (${option.reviewCount})`
        : "";
    metaParts.push(`${option.rating.toFixed(1)} stars${reviews}`);
  }
  if (
    typeof option.distanceMiles === "number" &&
    Number.isFinite(option.distanceMiles)
  ) {
    metaParts.push(`${option.distanceMiles.toFixed(1)} mi`);
  }

  const metaHtml =
    metaParts.length > 0
      ? `<div style="margin-top:3px;font-size:11px;color:#57534E;font-family:var(--font-mono);">${escapeHtml(metaParts.join(" | "))}</div>`
      : "";

  return `
    <div style="min-width:170px;max-width:230px;">
      <div style="font-weight:600;font-size:13px;color:#181715;">${name}</div>
      <div style="margin-top:4px;font-size:12px;">${priceLine}</div>
      ${metaHtml}
    </div>
  `;
}

export function ResultsMap({
  userLocation,
  options,
  selectedOptionId,
  onSelectOption,
}: ResultsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectOption);
  onSelectRef.current = onSelectOption;

  const hasUserCoords =
    typeof userLocation.lat === "number" &&
    Number.isFinite(userLocation.lat) &&
    typeof userLocation.lng === "number" &&
    Number.isFinite(userLocation.lng);

  const mappableOptions = useMemo(
    () =>
      options.filter(
        (opt): opt is VerifiedOption & { lat: number; lng: number } =>
          typeof opt.lat === "number" &&
          Number.isFinite(opt.lat) &&
          typeof opt.lng === "number" &&
          Number.isFinite(opt.lng)
      ),
    [options]
  );

  const hasAnyPins = hasUserCoords || mappableOptions.length > 0;

  useEffect(() => {
    if (!hasAnyPins || !containerRef.current) return;

    const initialCenter: [number, number] = hasUserCoords
      ? [userLocation.lat as number, userLocation.lng as number]
      : [mappableOptions[0].lat, mappableOptions[0].lng];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markerLayerRef.current = layerGroup;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 60);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      markersByIdRef.current.clear();
    };
  }, [hasAnyPins]);

  // Plot pins and auto-fit bounds whenever location or options change
  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer || !hasAnyPins) return;

    layer.clearLayers();
    markersByIdRef.current.clear();

    const points: L.LatLngTuple[] = [];

    if (hasUserCoords) {
      const userPos: L.LatLngTuple = [
        userLocation.lat as number,
        userLocation.lng as number,
      ];
      points.push(userPos);

      const userMarker = L.marker(userPos, {
        icon: createUserPinIcon(),
        zIndexOffset: 200,
      }).addTo(layer);

      const label = escapeHtml(userLocation.label || "Your location");
      userMarker.bindPopup(
        `<div style="font-size:12px;"><div style="font-weight:600;color:#181715;">Your location</div><div style="color:#57534E;margin-top:2px;">${label}</div></div>`
      );
    }

    for (const option of mappableOptions) {
      const pos: L.LatLngTuple = [option.lat, option.lng];
      points.push(pos);

      const isSelected = option.id === selectedOptionId;
      const marker = L.marker(pos, {
        icon: createShopPinIcon(option, isSelected),
        zIndexOffset: isSelected ? 500 : 100,
      }).addTo(layer);

      marker.bindPopup(buildOptionPopupHtml(option));
      marker.on("click", () => {
        onSelectRef.current?.(option.id);
      });

      markersByIdRef.current.set(option.id, marker);
    }

    if (points.length === 1) {
      map.setView(points[0], 13, { animate: false });
    } else if (points.length > 1) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 14, animate: false });
    }
  }, [
    hasAnyPins,
    hasUserCoords,
    userLocation.lat,
    userLocation.lng,
    userLocation.label,
    mappableOptions,
  ]);

  // Update active pin highlight and open popup when selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const option of mappableOptions) {
      const marker = markersByIdRef.current.get(option.id);
      if (!marker) continue;
      const isSelected = option.id === selectedOptionId;
      marker.setIcon(createShopPinIcon(option, isSelected));
      marker.setZIndexOffset(isSelected ? 500 : 100);

      if (isSelected) {
        marker.openPopup();
        map.panTo(marker.getLatLng(), { animate: true });
      }
    }
  }, [selectedOptionId, mappableOptions]);

  if (!hasAnyPins) {
    return (
      <div className="rounded-xl border border-[#E7E2D8] bg-[#FFFFFF] p-4 text-sm text-[#57534E]">
        <div className="flex items-center gap-2 font-medium text-[#181715]">
          <MapPin className="h-4 w-4" />
          Map coordinates unavailable for these results
        </div>
        <p className="mt-1 text-xs text-[#57534E]">
          Online providers and unpinned locations appear in the verified list below.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E7E2D8] bg-[#FFFFFF]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E2D8] bg-[#FAF8F4] px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#181715]">
          <MapPin className="h-3.5 w-3.5" />
          Nearby field map
          <span className="font-mono font-normal text-[#57534E]">
            ({mappableOptions.length}{" "}
            {mappableOptions.length === 1 ? "shop" : "shops"} plotted)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-[#181715] bg-[#FAF8F4]" />
            Your location
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#166534]" />
            Verified price
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#92400E]" />
            Call to confirm
          </span>
        </div>
      </div>

      <div ref={containerRef} className="h-64 w-full sm:h-80" />
    </div>
  );
}
